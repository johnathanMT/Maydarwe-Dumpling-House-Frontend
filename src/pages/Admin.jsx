import { useCallback, useEffect, useState } from 'react';
import AdminLogin from '../components/admin/AdminLogin';
import AdminDashboard from '../components/admin/AdminDashboard';
import Spinner from '../components/admin/Spinner';
import { fetchSession, signOut as endSession } from '../lib/adminApi';
import { useSlowHint } from '../hooks/useSlowHint';
import { usePageMeta } from '../lib/seo';

/** @import { AdminSession } from '../lib/adminApi' */

/**
 * Staff-only menu management, at the secret path from MAYDARWE_ADMIN_PATH (see
 * src/lib/adminPath.js). English only, outside the public layout (no navbar,
 * cart or intro curtain), and never indexed.
 *
 * The session lives in an HttpOnly cookie the page cannot read; on load it asks
 * the server whether one is active.
 */
export default function Admin() {
  usePageMeta('admin', { noindex: true });
  /** @type {[AdminSession | null | undefined, (session: AdminSession | null) => void]} undefined = still checking */
  const [session, setSession] = useState(/** @type {AdminSession | null | undefined} */ (undefined));
  const [notice, setNotice] = useState('');
  const slow = useSlowHint(session === undefined);

  useEffect(() => {
    const controller = new AbortController();
    fetchSession(controller.signal)
      .then(setSession)
      .catch(() => {
        if (!controller.signal.aborted) setSession(null);
      });
    return () => controller.abort();
  }, []);

  const signIn = useCallback((/** @type {AdminSession} */ next) => {
    setNotice('');
    setSession(next);
  }, []);

  const signOut = useCallback((message = '') => {
    // Ends the server session too (unless it has already ended, which is what a notice means).
    if (!message) endSession();
    setNotice(message);
    setSession(null);
  }, []);

  return (
    <div lang="en">
      {session === undefined ? (
        <main className="grid min-h-dvh place-items-center bg-ivory px-4 text-center">
          <div role="status" className="flex flex-col items-center gap-3 text-ink-600">
            <Spinner className="h-7 w-7 text-primary-600" />
            <p>Checking your session…</p>
            {slow ? (
              <p className="text-sm text-ink-500">The server is waking up. This can take up to a minute.</p>
            ) : null}
          </div>
        </main>
      ) : session ? (
        <AdminDashboard session={session} onSignOut={signOut} />
      ) : (
        <AdminLogin onSignIn={signIn} notice={notice} />
      )}
    </div>
  );
}
