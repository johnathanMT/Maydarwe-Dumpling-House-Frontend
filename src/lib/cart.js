/**
 * Cart rules, free of React so they can be read (and tested) on their own.
 *
 * The cart stores only { id, quantity }. Names, prices and photos are looked
 * up in the current menu (a Catalog) every time, so a saved cart can never show
 * a stale or tampered price, and a dish that leaves the menu drops out.
 */
import { sameDish } from './liveMenu.js';
import { sanitizeId, sanitizeInteger } from './sanitize.js';

/** @import { CartEntry, CartLine, CartState, MenuItem } from '../types' */

/** The current menu's dishes by id. @typedef {Map<string, MenuItem>} Catalog */

export const CART_STORAGE_KEY = 'maydarwe-cart-v1';
export const MAX_QUANTITY = 20;
/** At most this many rows are read back from storage (guards against a huge tampered value). */
const MAX_ENTRIES = 50;

/**
 * @param {MenuItem[]} items
 * @returns {Catalog}
 */
export const buildCatalog = (items) => new Map(items.map((item) => [item.id, item]));

/**
 * The in-stock menu item with this id, or undefined.
 * @param {unknown} id
 * @param {Catalog} catalog
 */
export function findOrderable(id, catalog) {
  const item = catalog.get(sanitizeId(id));
  return item?.inStock ? item : undefined;
}

/**
 * Accept only known, in-stock dishes with a sane quantity; merge duplicates.
 * @param {unknown} raw Anything (usually parsed JSON from storage).
 * @param {Catalog} catalog
 * @returns {CartEntry[]}
 */
export function normalizeEntries(raw, catalog) {
  if (!Array.isArray(raw)) return [];
  /** @type {Map<string, number>} */
  const merged = new Map();
  for (const entry of raw.slice(0, MAX_ENTRIES)) {
    const item = findOrderable(entry?.id, catalog);
    if (!item) continue;
    const quantity = sanitizeInteger(entry?.quantity, { min: 0, max: MAX_QUANTITY });
    if (quantity < 1) continue;
    merged.set(item.id, Math.min(MAX_QUANTITY, (merged.get(item.id) ?? 0) + quantity));
  }
  return Array.from(merged, ([id, quantity]) => ({ id, quantity }));
}

/**
 * @param {Catalog} catalog
 * @returns {CartEntry[]}
 */
export function readStoredCart(catalog) {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    return raw ? normalizeEntries(JSON.parse(raw), catalog) : [];
  } catch {
    return [];
  }
}

/** @param {CartEntry[]} entries */
export function writeStoredCart(entries) {
  try {
    if (entries.length === 0) window.localStorage.removeItem(CART_STORAGE_KEY);
    else window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Storage full or blocked (private mode): the cart still works for this visit.
  }
}

/**
 * One more of `id` (capped at MAX_QUANTITY).
 * @param {CartEntry[]} entries
 * @param {string} id Must already be validated with findOrderable().
 * @returns {CartEntry[]}
 */
export function addOne(entries, id) {
  const existing = entries.find((entry) => entry.id === id);
  if (!existing) return [...entries, { id, quantity: 1 }];
  return entries.map((entry) =>
    entry.id === id ? { ...entry, quantity: Math.min(MAX_QUANTITY, entry.quantity + 1) } : entry
  );
}

/**
 * Set a quantity; 0 (or anything invalid) removes the row.
 * @param {CartEntry[]} entries
 * @param {unknown} id
 * @param {unknown} quantity
 * @returns {CartEntry[]}
 */
export function setQuantity(entries, id, quantity) {
  const safeId = sanitizeId(id);
  const next = sanitizeInteger(quantity, { min: 0, max: MAX_QUANTITY });
  return next < 1
    ? entries.filter((entry) => entry.id !== safeId)
    : entries.map((entry) => (entry.id === safeId ? { ...entry, quantity: next } : entry));
}

/**
 * @param {CartEntry[]} entries
 * @param {unknown} id
 * @returns {CartEntry[]}
 */
export function removeEntry(entries, id) {
  const safeId = sanitizeId(id);
  return entries.filter((entry) => entry.id !== safeId);
}

/**
 * Carries the cart over to a new menu (e.g. the built-in menu → the live one):
 * a dish missing from `to` is matched by name in `from`, else dropped.
 * @param {CartEntry[]} entries
 * @param {Catalog} from The menu the entries were made with.
 * @param {Catalog} to
 * @returns {CartEntry[]}
 */
export function carryOverEntries(entries, from, to) {
  const toItems = [...to.values()];
  const moved = entries.map(({ id, quantity }) => ({
    id: to.has(id) ? id : (sameDish(from.get(id), toItems)?.id ?? id),
    quantity,
  }));
  return normalizeEntries(moved, to);
}

/**
 * Rows ready to render, plus totals.
 * @param {CartEntry[]} entries
 * @param {Catalog} catalog
 * @returns {CartState}
 */
export function toCartState(entries, catalog) {
  /** @type {CartLine[]} */
  const lines = [];
  for (const { id, quantity } of entries) {
    const item = catalog.get(id);
    if (item) {
      lines.push({ id, quantity, name: item.name, price: item.price, photo: item.photo, imageUrl: item.imageUrl });
    }
  }
  return {
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: lines.reduce((sum, line) => sum + line.price * line.quantity, 0),
  };
}
