import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CART_STORAGE_KEY,
  addOne,
  buildCatalog,
  carryOverEntries,
  readStoredCart,
  removeEntry,
  resolveOrderable,
  setQuantity,
  toCartState,
  writeStoredCart,
} from '../lib/cart';
import { useUiActions } from './useUi';
import { useMenu } from './useMenu';
import { CartActionsContext, CartStateContext } from './useCart';

/** @import { CartActions, CartEntry } from '../types' */

/**
 * Provides the cart (see ./useCart.js for the hooks that read it).
 * The rules (validation, storage, quantities) live in src/lib/cart.js; this
 * file only connects them to React.
 * @param {{ children: import('react').ReactNode }} props
 */
export function CartProvider({ children }) {
  const { showToast } = useUiActions();
  const { items } = useMenu();
  const catalog = useMemo(() => buildCatalog(items), [items]);
  const [entries, setEntries] = useState(/** @type {() => CartEntry[]} */ (() => readStoredCart(catalog)));

  // The menu changed (usually: the live menu replaced the built-in one): carry the cart over.
  const [cartCatalog, setCartCatalog] = useState(catalog);
  if (cartCatalog !== catalog) {
    setCartCatalog(catalog);
    setEntries((prev) => carryOverEntries(prev, cartCatalog, catalog));
  }

  useEffect(() => {
    writeStoredCart(entries);
  }, [entries]);

  // Keep several open tabs in sync. The listener is removed on unmount.
  useEffect(() => {
    /** @param {StorageEvent} event */
    const onStorage = (event) => {
      if (event.key === CART_STORAGE_KEY) setEntries(readStoredCart(catalog));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [catalog]);

  const addItem = useCallback(
    /** @type {CartActions['addItem']} */ (item, size) => {
      const found = resolveOrderable(item?.id, size, catalog);
      if (!found) return;
      const { item: dish, size: option } = found;
      setEntries((prev) => addOne(prev, dish.id, option?.name));
      showToast({ id: dish.id, name: dish.name, ...(option ? { size: option.name } : {}) });
    },
    [catalog, showToast]
  );

  const updateQuantity = useCallback(
    /** @type {CartActions['updateQuantity']} */ (key, quantity) =>
      setEntries((prev) => setQuantity(prev, key, quantity)),
    []
  );
  const removeItem = useCallback(
    /** @type {CartActions['removeItem']} */ (key) => setEntries((prev) => removeEntry(prev, key)),
    []
  );
  const clearCart = useCallback(() => setEntries([]), []);

  const state = useMemo(() => toCartState(entries, catalog), [entries, catalog]);
  /** @type {CartActions} */
  const actions = useMemo(
    () => ({ addItem, updateQuantity, removeItem, clearCart }),
    [addItem, updateQuantity, removeItem, clearCart]
  );

  return (
    <CartActionsContext.Provider value={actions}>
      <CartStateContext.Provider value={state}>{children}</CartStateContext.Provider>
    </CartActionsContext.Provider>
  );
}
