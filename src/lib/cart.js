/**
 * Cart rules, free of React so they can be read (and tested) on their own.
 *
 * The cart stores only { id, size?, quantity }. Names, prices and photos are
 * looked up in the current menu (a Catalog) every time, so a saved cart can
 * never show a stale or tampered price, and a dish (or size) that leaves the
 * menu drops out.
 *
 * Dishes sold in sizes (live menu) need a size; each dish + size is its own
 * cart line, keyed by lineKey().
 */
import { sameDish } from './liveMenu.js';
import { sanitizeId, sanitizeInteger } from './sanitize.js';

/** @import { CartEntry, CartLine, CartState, MenuItem, SizeOption } from '../types' */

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
 * One cart line per dish + size.
 * @param {string} id
 * @param {string} [size]
 */
export const lineKey = (id, size) => (size ? `${id}::${size.toLowerCase()}` : id);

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
 * The dish's size with this name (any case), or undefined.
 * @param {MenuItem} item
 * @param {unknown} size
 * @returns {SizeOption | undefined}
 */
export function findSize(item, size) {
  if (typeof size !== 'string') return undefined;
  const wanted = size.trim().toLowerCase();
  return item.sizes?.find((option) => option.name.toLowerCase() === wanted);
}

/**
 * A valid { id, size } for this menu, or null: dishes with sizes need one of their
 * sizes; dishes without sizes take none.
 * @param {unknown} id
 * @param {unknown} size
 * @param {Catalog} catalog
 * @returns {{ item: MenuItem, size?: SizeOption } | null}
 */
export function resolveOrderable(id, size, catalog) {
  const item = findOrderable(id, catalog);
  if (!item) return null;
  if (!item.sizes?.length) return { item };
  const option = findSize(item, size);
  return option ? { item, size: option } : null;
}

/**
 * Accept only known, in-stock dishes (and sizes) with a sane quantity; merge duplicates.
 * @param {unknown} raw Anything (usually parsed JSON from storage).
 * @param {Catalog} catalog
 * @returns {CartEntry[]}
 */
export function normalizeEntries(raw, catalog) {
  if (!Array.isArray(raw)) return [];
  /** @type {Map<string, CartEntry>} */
  const merged = new Map();
  for (const entry of raw.slice(0, MAX_ENTRIES)) {
    const found = resolveOrderable(entry?.id, entry?.size, catalog);
    if (!found) continue;
    const quantity = sanitizeInteger(entry?.quantity, { min: 0, max: MAX_QUANTITY });
    if (quantity < 1) continue;
    const size = found.size?.name;
    const key = lineKey(found.item.id, size);
    const total = Math.min(MAX_QUANTITY, (merged.get(key)?.quantity ?? 0) + quantity);
    merged.set(key, size ? { id: found.item.id, size, quantity: total } : { id: found.item.id, quantity: total });
  }
  return [...merged.values()];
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
 * One more of a dish (+ size), capped at MAX_QUANTITY.
 * @param {CartEntry[]} entries
 * @param {string} id Must already be validated with resolveOrderable().
 * @param {string} [size] The size's name as on the menu.
 * @returns {CartEntry[]}
 */
export function addOne(entries, id, size) {
  const key = lineKey(id, size);
  const existing = entries.find((entry) => lineKey(entry.id, entry.size) === key);
  if (!existing) return [...entries, size ? { id, size, quantity: 1 } : { id, quantity: 1 }];
  return entries.map((entry) =>
    entry === existing ? { ...entry, quantity: Math.min(MAX_QUANTITY, entry.quantity + 1) } : entry
  );
}

/**
 * Set a line's quantity; 0 (or anything invalid) removes the line.
 * @param {CartEntry[]} entries
 * @param {unknown} key CartLine.key
 * @param {unknown} quantity
 * @returns {CartEntry[]}
 */
export function setQuantity(entries, key, quantity) {
  const next = sanitizeInteger(quantity, { min: 0, max: MAX_QUANTITY });
  return next < 1
    ? removeEntry(entries, key)
    : entries.map((entry) => (lineKey(entry.id, entry.size) === key ? { ...entry, quantity: next } : entry));
}

/**
 * @param {CartEntry[]} entries
 * @param {unknown} key CartLine.key
 * @returns {CartEntry[]}
 */
export function removeEntry(entries, key) {
  return entries.filter((entry) => lineKey(entry.id, entry.size) !== key);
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
  const moved = entries.map((entry) => ({
    ...entry,
    id: to.has(entry.id) ? entry.id : (sameDish(from.get(entry.id), toItems)?.id ?? entry.id),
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
  for (const { id, size, quantity } of entries) {
    const found = resolveOrderable(id, size, catalog);
    if (!found) continue;
    const { item, size: option } = found;
    lines.push({
      key: lineKey(item.id, option?.name),
      id: item.id,
      quantity,
      name: item.name,
      price: option?.price ?? item.price,
      photo: item.photo,
      imageUrl: item.imageUrl,
      ...(option ? { size: option.name } : {}),
    });
  }
  return {
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: lines.reduce((sum, line) => sum + line.price * line.quantity, 0),
  };
}
