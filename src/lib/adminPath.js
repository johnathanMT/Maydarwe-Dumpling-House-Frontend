/**
 * Is this the admin page's secret address? The build only knows a salted SHA-256 hash
 * of the path (MAYDARWE_ADMIN_PATH, see vite.config.js), so the path itself never
 * appears in the public JavaScript.
 *
 * This keeps the admin page out of sight of scanners and casual visitors. It is not
 * what protects the admin: the backend's sign-in, sessions and lockout do that.
 */
const SALT = 'maydarwe-admin-path:'; // keep in sync with vite.config.js

/** @param {string} pathname */
const normalize = (pathname) => pathname.replace(/\/+$/, '') || '/';

/**
 * @param {string} pathname e.g. window.location.pathname
 * @returns {Promise<string | null>} The admin path when `pathname` is it, else null.
 */
export async function matchAdminPath(pathname) {
  const expected = import.meta.env.MAYDARWE_ADMIN_PATH_SHA256;
  if (!expected || !globalThis.crypto?.subtle) return null;
  const path = normalize(pathname);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${SALT}${path}`));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex === expected ? path : null;
}
