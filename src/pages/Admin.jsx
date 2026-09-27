import { useCallback, useState } from 'react';
import AdminLogin from '../components/admin/AdminLogin';
import AdminDashboard from '../components/admin/AdminDashboard';
import { clearAdminKey, loadAdminKey, saveAdminKey } from '../lib/adminApi';
import { usePageMeta } from '../lib/seo';

/**
 * /admin: staff-only menu management. English only, outside the public layout
 * (no navbar, cart or intro curtain), and never indexed.
 */
export default function Admin() {
  usePageMeta('admin', { noindex: true });
  const [adminKey, setAdminKey] = useState(loadAdminKey);
  const [notice, setNotice] = useState('');

  const signIn = useCallback((/** @type {string} */ key) => {
    saveAdminKey(key);
    setAdminKey(key);
    setNotice('');
  }, []);

  const signOut = useCallback((message = '') => {
    clearAdminKey();
    setAdminKey('');
    setNotice(message);
  }, []);

  return (
    <div lang="en">
      {adminKey ? (
        <AdminDashboard adminKey={adminKey} onSignOut={signOut} />
      ) : (
        <AdminLogin onSignIn={signIn} notice={notice} />
      )}
    </div>
  );
}
