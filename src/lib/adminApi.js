/**
 * Client for the menu API on the backend (Render).
 *
 * Reads are public. Writes (POST, PUT, DELETE) send the admin key in the
 * X-Admin-Key header. The key lives in sessionStorage: it stays in this one
 * browser tab and is forgotten when the tab closes. It is never put in the
 * build, a cookie or localStorage.
 *
 * Every failure is thrown as an ApiError whose message can be shown to a
 * non-technical admin as-is.
 */

/** Backend origin. Must also be in connect-src (src/lib/securityHeaders.js). */
export const API_URL = (import.meta.env.MAYDARWE_PUBLIC_API_URL || 'https://maydarwe3dbackend.onrender.com').replace(
  /\/+$/,
  ''
);

// Render's free tier sleeps when idle; the first request can take close to a minute.
const TIMEOUT_MS = 90_000;
const KEY_STORAGE = 'maydarwe-admin-key';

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

/** Field name (as used by the form) → the server's messages for it. */
/** @typedef {Record<string, string[]>} FieldErrors */

export class ApiError extends Error {
  /**
   * @param {string} message Friendly text, safe to show.
   * @param {{ status?: number, fieldErrors?: FieldErrors }} [info]
   */
  constructor(message, { status = 0, fieldErrors = {} } = {}) {
    super(message);
    this.name = 'ApiError';
    /** HTTP status, or 0 when the server was never reached. */
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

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
 * @param {Response} response
 * @returns {Promise<ApiError>}
 */
async function toApiError(response) {
  const { status } = response;
  /** @type {{ errors?: Record<string, string[]> }} */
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
  if (status === 401) return new ApiError('That admin key was not accepted.', { status });
  if (status === 404)
    return new ApiError('This menu item no longer exists. It may have been deleted already.', { status });
  if (status === 503) {
    return new ApiError(
      'The server is not fully set up yet (admin access or database). Please contact your developer.',
      {
        status,
      }
    );
  }
  return new ApiError('Something went wrong on the server. Please try again in a moment.', { status });
}

/**
 * @param {string} path
 * @param {{ method?: string, body?: unknown, adminKey?: string, signal?: AbortSignal }} [options]
 * @returns {Promise<any>}
 */
async function request(path, { method = 'GET', body, adminKey, signal } = {}) {
  /** @type {Record<string, string>} */
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (adminKey) headers['X-Admin-Key'] = adminKey;

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  /** @type {Response} */
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? null : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch (error) {
    // The caller cancelled (e.g. the page unmounted): pass that through untouched.
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new ApiError('The server took too long to answer. Please try again.');
    throw new ApiError("Couldn't reach the server. Check your internet connection and try again.");
  }

  if (!response.ok) throw await toApiError(response);
  return response.status === 204 ? null : response.json();
}

/**
 * Every menu item, sorted by category then name.
 * @param {AbortSignal} [signal]
 * @returns {Promise<AdminMenuItem[]>}
 */
export const listMenuItems = (signal) => request('/api/menu-items', { signal });

/**
 * @param {string} adminKey
 * @param {MenuItemInput} input
 * @returns {Promise<AdminMenuItem>}
 */
export const createMenuItem = (adminKey, input) =>
  request('/api/menu-items', { method: 'POST', body: input, adminKey });

/**
 * @param {string} adminKey
 * @param {number} id
 * @param {MenuItemInput} input
 * @returns {Promise<AdminMenuItem>}
 */
export const updateMenuItem = (adminKey, id, input) =>
  request(`/api/menu-items/${id}`, { method: 'PUT', body: input, adminKey });

/**
 * @param {string} adminKey
 * @param {number} id
 * @returns {Promise<void>}
 */
export const deleteMenuItem = (adminKey, id) => request(`/api/menu-items/${id}`, { method: 'DELETE', adminKey });

/**
 * Checks a key without changing anything. The backend has no "who am I"
 * endpoint, so this deletes item 0, which never exists (ids start at 1):
 * a wrong key gets 401, a right key gets 404.
 * @param {string} adminKey
 * @returns {Promise<void>}
 */
export async function verifyAdminKey(adminKey) {
  try {
    await deleteMenuItem(adminKey, 0);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return;
    throw error;
  }
}

// sessionStorage can throw (blocked site data, some private modes): then the key simply isn't kept.

/** @returns {string} The saved key, or '' when signed out. */
export function loadAdminKey() {
  try {
    return sessionStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

/** @param {string} adminKey */
export function saveAdminKey(adminKey) {
  try {
    sessionStorage.setItem(KEY_STORAGE, adminKey);
  } catch {
    // Kept in memory only for this page view.
  }
}

export function clearAdminKey() {
  try {
    sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    // Nothing was stored.
  }
}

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
