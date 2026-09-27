/**
 * Client for the backend API (menu + admin sign-in).
 *
 * Requests go to this site's own /api, which Vercel forwards to the backend on
 * Render (vercel.json; `vite dev` proxies it too). Being same-origin is what lets
 * the admin session live in a first-party cookie that is:
 *   - HttpOnly: no JavaScript (and so no XSS) can read it;
 *   - Secure + __Host- prefix: HTTPS only, this exact host only;
 *   - SameSite=Strict: never sent by other sites (CSRF).
 * Nothing secret is kept in this file, the bundle or browser storage. The only
 * session value JavaScript holds is the CSRF token, in memory, which the server
 * requires in X-CSRF-Token on every change.
 *
 * Every failure is thrown as an ApiError whose message can be shown to a
 * non-technical admin as-is.
 */

/** API base URL: '' = this site (the default). Anything else must also be allowed in connect-src. */
export const API_URL = (import.meta.env.MAYDARWE_PUBLIC_API_URL || '').replace(/\/+$/, '');

// Render's free tier sleeps when idle; the first request can take close to a minute.
const TIMEOUT_MS = 90_000;

/** @typedef {{ sweet: number, sour: number, salty: number, spicy: number }} TasteProfile */
/** @typedef {{ name: string, price: number }} SizeOption */

/**
 * What the admin form sends (POST / PUT body).
 * @typedef {object} MenuItemInput
 * @property {string} name
 * @property {string | null} [nameMy] Burmese name; the site falls back to `name`.
 * @property {string} category
 * @property {number} price Base price in kyat.
 * @property {string | null} description
 * @property {string | null} [descriptionMy] Burmese description; falls back to `description`.
 * @property {TasteProfile} taste Each level 0 (none) to 5 (very strong).
 * @property {SizeOption[]} sizes
 * @property {string | null} imageUrl https URL of the dish photo.
 */

/** @typedef {MenuItemInput & { id: number, createdAt: string, updatedAt: string }} AdminMenuItem */

/**
 * @typedef {object} AdminSession
 * @property {string} username
 * @property {string} expiresAt ISO time the session ends without activity.
 * @property {string} absoluteExpiresAt ISO time it ends regardless.
 */

/** Field name (as used by the form) → the server's messages for it. */
/** @typedef {Record<string, string[]>} FieldErrors */

export class ApiError extends Error {
  /**
   * @param {string} message Friendly text, safe to show.
   * @param {{ status?: number, fieldErrors?: FieldErrors, retryAfterSeconds?: number }} [info]
   */
  constructor(message, { status = 0, fieldErrors = {}, retryAfterSeconds = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    /** HTTP status, or 0 when the server was never reached. */
    this.status = status;
    this.fieldErrors = fieldErrors;
    /** From Retry-After on 429 (sign-in locked / rate limited). */
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** The session's CSRF token, in memory only (lost on reload; fetchSession() gets it back). */
let csrfToken = '';

/**
 * ASP.NET validation keys → form field names:
 * "Name" → "name", "Taste.Sweet" → "taste", "Sizes[0].Name" → "sizes", "$.price" → "price".
 * @param {string} key
 */
function fieldName(key) {
  const first = key.replace(/^\$\.?/, '').split(/[.[]/)[0] ?? '';
  return first.charAt(0).toLowerCase() + first.slice(1);
}

/**
 * "5 minutes", "1 minute", "30 seconds".
 * @param {number} seconds
 */
export function formatWait(seconds) {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

/**
 * @param {Response} response
 * @returns {Promise<ApiError>}
 */
async function toApiError(response) {
  const { status } = response;
  /** @type {{ errors?: Record<string, string[]>, title?: string }} */
  let problem = {};
  try {
    problem = await response.json();
  } catch {
    // Not JSON (e.g. a proxy error page): the status alone decides the message.
  }

  if (status === 400) {
    /** @type {FieldErrors} */
    const fieldErrors = {};
    for (const [key, messages] of Object.entries(problem.errors ?? {})) {
      const field = fieldName(key) || 'form';
      fieldErrors[field] = [...(fieldErrors[field] ?? []), ...messages];
    }
    return new ApiError('Some details need fixing. Check the highlighted fields.', { status, fieldErrors });
  }
  if (status === 401) return new ApiError('Your session has ended. Please sign in again.', { status });
  if (status === 403) {
    return new ApiError('This request was blocked for security reasons. Reload the page and sign in again.', {
      status,
    });
  }
  if (status === 404)
    return new ApiError('This menu item no longer exists. It may have been deleted already.', { status });
  if (status === 429) {
    const retryAfterSeconds = Number.parseInt(response.headers.get('Retry-After') ?? '', 10) || 60;
    return new ApiError(`Too many attempts. Please wait ${formatWait(retryAfterSeconds)} and try again.`, {
      status,
      retryAfterSeconds,
    });
  }
  if (status === 503) {
    return new ApiError(`${problem.title ?? 'The server is not ready'}. Please try again later.`, { status });
  }
  return new ApiError('Something went wrong on the server. Please try again in a moment.', { status });
}

/**
 * @param {string} path
 * @param {{ method?: string, body?: unknown, signal?: AbortSignal }} [options]
 * @returns {Promise<any>}
 */
async function request(path, { method = 'GET', body, signal } = {}) {
  /** @type {Record<string, string>} */
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  /** @type {Response} */
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? null : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      // The session cookie goes to this site only; never to another origin.
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
    });
  } catch (error) {
    // The caller cancelled (e.g. the page unmounted): pass that through untouched.
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new ApiError('The server took too long to answer. Please try again.');
    throw new ApiError("Couldn't reach the server. Check your internet connection and try again.");
  }

  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return null;
  if (!response.headers.get('Content-Type')?.includes('json')) {
    throw new ApiError("The server's answer could not be read. Please try again.", { status: response.status });
  }
  return response.json();
}

/**
 * Keeps the CSRF token in memory and returns the rest of the session.
 * @param {{ username: string, csrfToken: string, expiresAt: string, absoluteExpiresAt: string }} raw
 * @returns {AdminSession}
 */
function acceptSession(raw) {
  csrfToken = raw.csrfToken;
  return { username: raw.username, expiresAt: raw.expiresAt, absoluteExpiresAt: raw.absoluteExpiresAt };
}

// ---------------------------------------------------------------- sign-in

/** @returns {Promise<{ codeRequired: boolean }>} Whether sign-in asks for an authenticator code. */
export const fetchSignInOptions = () => request('/api/admin/auth/options');

/**
 * @param {{ username: string, password: string, code?: string }} credentials
 * @returns {Promise<AdminSession>}
 */
export async function signIn(credentials) {
  return acceptSession(await request('/api/admin/auth/login', { method: 'POST', body: credentials }));
}

/**
 * The current session (from the HttpOnly cookie), or null when signed out.
 * @param {AbortSignal} [signal]
 * @returns {Promise<AdminSession | null>}
 */
export async function fetchSession(signal) {
  try {
    return acceptSession(await request('/api/admin/auth/session', { signal }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      csrfToken = '';
      return null;
    }
    throw error;
  }
}

/** Ends the session on the server (the cookie is revoked and cleared). Never throws. */
export async function signOut() {
  try {
    await request('/api/admin/auth/logout', { method: 'POST' });
  } catch {
    // Already signed out or unreachable: the cookie expires on its own.
  } finally {
    csrfToken = '';
  }
}

// ---------------------------------------------------------------- menu

/**
 * Every menu item, sorted by category then name. Public.
 * @param {AbortSignal} [signal]
 * @returns {Promise<AdminMenuItem[]>}
 */
export const listMenuItems = (signal) => request('/api/menu-items', { signal });

/**
 * @param {MenuItemInput} input
 * @returns {Promise<AdminMenuItem>}
 */
export const createMenuItem = (input) => request('/api/menu-items', { method: 'POST', body: input });

/**
 * @param {number} id
 * @param {MenuItemInput} input
 * @returns {Promise<AdminMenuItem>}
 */
export const updateMenuItem = (id, input) => request(`/api/menu-items/${id}`, { method: 'PUT', body: input });

/**
 * @param {number} id
 * @returns {Promise<void>}
 */
export const deleteMenuItem = (id) => request(`/api/menu-items/${id}`, { method: 'DELETE' });

/**
 * Only Cloudinary images may load under the site's CSP (img-src), so only those get a preview.
 * @param {string | null | undefined} url
 */
export function canPreviewImage(url) {
  if (!url) return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && hostname === 'res.cloudinary.com';
  } catch {
    return false;
  }
}
