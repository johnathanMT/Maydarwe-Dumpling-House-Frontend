import { useEffect, useState } from 'react';
import { listMenuItems } from '../lib/adminApi';
import { BUILTIN_MENU, menuFromApi, readCachedMenu, writeCachedMenu } from '../lib/liveMenu';
import { MenuContext } from './useMenu';

/**
 * Provides the public menu. Starts with the last live menu this browser saw
 * (or the built-in one), then asks the backend once per visit and switches to
 * its answer. If the backend is asleep or down, the starting menu just stays.
 * @param {{ children: import('react').ReactNode }} props
 */
export function MenuProvider({ children }) {
  const [menu, setMenu] = useState(() => readCachedMenu() ?? BUILTIN_MENU);

  useEffect(() => {
    const controller = new AbortController();
    listMenuItems(controller.signal)
      .then((list) => {
        writeCachedMenu(list);
        setMenu(menuFromApi(list, 'live'));
      })
      .catch(() => {
        // Keep the cached or built-in menu; the next visit tries again.
      });
    return () => controller.abort();
  }, []);

  return <MenuContext.Provider value={menu}>{children}</MenuContext.Provider>;
}
