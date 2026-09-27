import { createContext, useContext } from 'react';

/** @import { Menu } from '../lib/liveMenu' */

/** The current public menu (see src/lib/liveMenu.js for where it comes from). */
export const MenuContext = createContext(/** @type {Menu | null} */ (null));

/**
 * { items, categories, source }: re-renders when the live menu arrives.
 * @returns {Menu}
 */
export function useMenu() {
  const context = useContext(MenuContext);
  if (!context) throw new Error('useMenu must be used within MenuProvider');
  return context;
}
