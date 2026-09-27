// Type declarations for imports that TypeScript cannot see on its own.
// Used only by `npm run typecheck`; Vite ignores this file.

/// <reference types="vite/client" />

/** vite-imagetools: `import photo from './x.jpg?w=…&format=…&as=picture'` */
declare module '*&as=picture' {
  const picture: import('./types').Picture;
  export default picture;
}

/** Build-time settings (only MAYDARWE_PUBLIC_* reach the browser; see vite.config.js). */
interface ImportMetaEnv {
  /** API base URL; defaults to '' (same origin: /api is proxied to the backend). See src/lib/adminApi.js. */
  readonly MAYDARWE_PUBLIC_API_URL?: string;
  /** Salted SHA-256 of MAYDARWE_ADMIN_PATH, set by vite.config.js ('' = no admin page). */
  readonly MAYDARWE_ADMIN_PATH_SHA256: string;
}
