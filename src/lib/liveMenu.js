/**
 * The public menu, from the backend (GET /api/menu-items) when it answers.
 *
 * Three sources, best first:
 *   live    – the backend's current menu (what the admin manages in /admin)
 *   cached  – the last live menu this browser received (localStorage)
 *   builtin – src/data/menu.js, shipped with the site
 * MenuProvider shows cached (or builtin) at once, then swaps in live data when
 * it arrives, so a sleeping or unreachable backend never blanks the menu.
 *
 * The backend has no meat badge, "house favourite" flag or note yet; for a
 * dish whose English name matches one in src/data/menu.js, those are copied
 * from there. New dishes simply go without.
 *
 * Everything from the API or storage is untrusted: it is checked field by
 * field here, and React renders it as text only.
 */
import { CATEGORIES, MENU_ITEMS } from '../data/menu.js';

/** @import { Category, CategoryId, MenuItem, SizeOption, TasteProfile } from '../types' */
/** @import { AdminMenuItem } from './adminApi' */

/**
 * @typedef {object} Menu
 * @property {MenuItem[]} items In display order: by category, then the built-in order, then name.
 * @property {Category[]} categories Only categories with at least one dish (all of them for builtin).
 * @property {'live' | 'cached' | 'builtin'} source
 */

export const MENU_CACHE_KEY = 'maydarwe-menu-v1';
const MAX_ITEMS = 200;
const MAX_SIZES = 10;
const TASTE_KEYS = /** @type {const} */ (['sweet', 'sour', 'salty', 'spicy']);

/** @param {string} name */
const normalizeName = (name) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** Built-in dishes by English name, with their position (for ordering). */
const BUILTIN_BY_NAME = new Map(MENU_ITEMS.map((item, index) => [normalizeName(item.name.en), { item, index }]));

/** Backend category text → built-in category id (anything else becomes its own category). */
const CATEGORY_ALIASES = new Map([
  ['dumplings', 'dumplings'],
  ['dumpling', 'dumplings'],
  ['mala', 'mala'],
  ['mala & spicy', 'mala'],
  ['spicy', 'mala'],
  ['noodles', 'noodles'],
  ['noodle', 'noodles'],
  ['noodles & soups', 'noodles'],
]);
const BUILTIN_CATEGORY_ORDER = CATEGORIES.map((category) => category.id);

/**
 * @param {string} category Backend category text, e.g. "Dumplings" or "Drinks".
 * @returns {CategoryId}
 */
function categoryId(category) {
  const key = normalizeName(category);
  return CATEGORY_ALIASES.get(key) ?? `c-${key.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}`;
}

/**
 * @param {unknown} value
 * @param {number} max
 * @returns {string | null} Trimmed text, or null when missing, empty, not text or too long.
 */
function text(value, max) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : null;
}

/**
 * @param {unknown} value
 * @returns {number} An integer level 0–5 (anything else counts as 0).
 */
const level = (value) => (Number.isInteger(value) ? Math.min(5, Math.max(0, /** @type {number} */ (value))) : 0);

/**
 * @param {any} raw
 * @returns {TasteProfile | null} Null when no taste has a level above 0.
 */
function parseTaste(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const taste = { sweet: level(raw.sweet), sour: level(raw.sour), salty: level(raw.salty), spicy: level(raw.spicy) };
  return TASTE_KEYS.some((key) => taste[key] > 0) ? taste : null;
}

/**
 * Valid sizes only, first of each name kept.
 * @param {unknown} raw
 * @returns {SizeOption[]}
 */
function parseSizes(raw) {
  if (!Array.isArray(raw)) return [];
  /** @type {SizeOption[]} */
  const sizes = [];
  for (const entry of raw.slice(0, MAX_SIZES)) {
    const name = text(entry?.name, 30);
    const price = entry?.price;
    if (!name || typeof price !== 'number' || !Number.isFinite(price) || price < 0) continue;
    if (sizes.some((size) => size.name.toLowerCase() === name.toLowerCase())) continue;
    sizes.push({ name, price });
  }
  return sizes;
}

/**
 * One API item, checked; null when it isn't a usable dish.
 * @param {any} raw
 * @returns {AdminMenuItem | null}
 */
function parseApiItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = text(raw.name, 100);
  const category = text(raw.category, 50);
  const { id, price } = raw;
  if (!name || !category || !Number.isSafeInteger(id) || id < 1) return null;
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) return null;
  const imageUrl = text(raw.imageUrl, 500);
  return {
    id,
    name,
    nameMy: text(raw.nameMy, 100),
    category,
    price,
    description: text(raw.description, 1000),
    descriptionMy: text(raw.descriptionMy, 1000),
    taste: parseTaste(raw.taste) ?? { sweet: 0, sour: 0, salty: 0, spicy: 0 },
    sizes: parseSizes(raw.sizes),
    imageUrl: imageUrl?.startsWith('https://') ? imageUrl : null,
    createdAt: '',
    updatedAt: '',
  };
}

/**
 * The site's menu from a GET /api/menu-items response (or its cached copy).
 * @param {unknown} list
 * @param {'live' | 'cached'} source
 * @returns {Menu}
 */
export function menuFromApi(list, source) {
  const apiItems = (Array.isArray(list) ? list.slice(0, MAX_ITEMS) : [])
    .map(parseApiItem)
    .filter((item) => item !== null);

  /** @type {Map<CategoryId, Category>} */
  const categories = new Map();
  const rows = apiItems.map((api) => {
    const builtin = BUILTIN_BY_NAME.get(normalizeName(api.name));
    const category = categoryId(api.category);
    if (!categories.has(category)) {
      categories.set(
        category,
        CATEGORIES.find((known) => known.id === category) ?? {
          id: category,
          title: { en: api.category, my: api.category },
          caption: { en: '', my: '' },
        }
      );
    }
    /** @type {MenuItem} */
    const item = {
      id: String(api.id),
      category,
      meatType: builtin?.item.meatType ?? null,
      price: api.price,
      inStock: true,
      featured: builtin?.item.featured ?? false,
      imageUrl: api.imageUrl,
      taste: parseTaste(api.taste),
      sizes: api.sizes,
      name: { en: api.name, my: api.nameMy ?? api.name },
      blurb: { en: api.description ?? '', my: api.descriptionMy ?? api.description ?? '' },
      ...(builtin?.item.note ? { note: builtin.item.note } : {}),
    };
    return { item, order: builtin?.index ?? Number.MAX_SAFE_INTEGER };
  });

  // Built-in categories keep their usual order; new ones follow in the order they first appear.
  const categoryList = [...categories.values()].sort((a, b) => rank(a.id) - rank(b.id));
  /** @param {CategoryId} id */
  function rank(id) {
    const builtinIndex = BUILTIN_CATEGORY_ORDER.indexOf(id);
    return builtinIndex === -1 ? BUILTIN_CATEGORY_ORDER.length + [...categories.keys()].indexOf(id) : builtinIndex;
  }
  const categoryRank = new Map(categoryList.map((category, index) => [category.id, index]));

  rows.sort(
    (a, b) =>
      (categoryRank.get(a.item.category) ?? 0) - (categoryRank.get(b.item.category) ?? 0) ||
      a.order - b.order ||
      a.item.name.en.localeCompare(b.item.name.en)
  );

  return { items: rows.map((row) => row.item), categories: categoryList, source };
}

/** @type {Menu} */
export const BUILTIN_MENU = {
  items: /** @type {MenuItem[]} */ (MENU_ITEMS),
  categories: CATEGORIES,
  source: 'builtin',
};

/** @returns {Menu | null} The last live menu this browser saw, if any. */
export function readCachedMenu() {
  try {
    const raw = window.localStorage.getItem(MENU_CACHE_KEY);
    if (!raw) return null;
    const menu = menuFromApi(JSON.parse(raw), 'cached');
    return menu.items.length > 0 ? menu : null;
  } catch {
    return null;
  }
}

/** @param {unknown} list The raw GET /api/menu-items response. */
export function writeCachedMenu(list) {
  try {
    window.localStorage.setItem(MENU_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Storage full or blocked: next visit starts from the built-in menu instead.
  }
}

/**
 * House favourites for the home page: the flagged dishes, or the first three if none are flagged.
 * @param {MenuItem[]} items
 * @returns {MenuItem[]}
 */
export function featuredItems(items) {
  const featured = items.filter((item) => item.featured);
  return featured.length > 0 ? featured : items.slice(0, 3);
}

/**
 * Same dish in another menu, by English name (e.g. built-in "pork-pan-fried" → live "2").
 * @param {MenuItem | undefined} item
 * @param {MenuItem[]} items
 * @returns {MenuItem | undefined}
 */
export function sameDish(item, items) {
  if (!item) return undefined;
  const name = normalizeName(item.name.en);
  return items.find((candidate) => normalizeName(candidate.name.en) === name);
}
