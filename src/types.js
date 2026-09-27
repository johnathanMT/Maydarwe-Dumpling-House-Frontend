// Shared data shapes for the whole site, as JSDoc types checked by
// `npm run typecheck` (TypeScript reading plain JavaScript; nothing is compiled).
// Import them in any file with a JSDoc comment containing:
//   @import { MenuItem } from '../types'

/** @typedef {'en' | 'my'} Language */

/**
 * Text in both site languages.
 * @typedef {{ en: string, my: string }} Localized
 */

/**
 * Category id: 'dumplings', 'mala' or 'noodles' for the built-in categories;
 * a live menu can add others (see src/lib/liveMenu.js).
 * @typedef {string} CategoryId
 */
/** @typedef {'prawn' | 'pork' | 'chicken'} MeatType */

/**
 * One dish on the menu (src/data/menu.js, or the live menu via src/lib/liveMenu.js).
 * @typedef {object} MenuItem
 * @property {string} id Lowercase slug (built-in) or the backend id as a string (live); also the cart key.
 * @property {CategoryId} category
 * @property {MeatType | null} meatType Shown as a badge on the photo; null = no single main meat.
 * @property {number} price In Myanmar kyat.
 * @property {boolean} inStock
 * @property {boolean} [featured] Shown in "House favourites" on the home page.
 * @property {string} [photo] Key in PHOTOS (src/assets/photos/index.js); without one the card shows a coloured placeholder.
 * @property {string | null} [imageUrl] Cloudinary photo from the live menu; wins over `photo`.
 * @property {TasteProfile | null} [taste] Live menu only; null/absent when no level is set.
 * @property {SizeOption[]} [sizes] Live menu only: when present, the guest picks one and pays its price.
 * @property {Localized} name
 * @property {Localized} blurb
 * @property {Localized} [note] Small extra line under the blurb (e.g. "ask for extra chili").
 */

/**
 * @typedef {object} Category
 * @property {CategoryId} id
 * @property {Localized} title
 * @property {Localized} caption
 */

/**
 * Taste levels, each 0 (none) to 5 (very strong).
 * @typedef {{ sweet: number, sour: number, salty: number, spicy: number }} TasteProfile
 */

/** @typedef {{ name: string, price: number }} SizeOption */

/**
 * What localStorage keeps for the cart: ids, the chosen size (for dishes with sizes) and quantities only.
 * @typedef {{ id: string, quantity: number, size?: string }} CartEntry
 */

/**
 * A cart row ready to render; name, price and photo always come from the menu.
 * @typedef {object} CartLine
 * @property {string} key Unique per dish + size; what quantity changes and removal refer to.
 * @property {string} id
 * @property {string} [size] Chosen size name, for dishes sold in sizes.
 * @property {number} quantity
 * @property {Localized} name
 * @property {number} price
 * @property {string} [photo]
 * @property {string | null} [imageUrl]
 */

/**
 * @typedef {object} CartState
 * @property {CartLine[]} lines
 * @property {number} count Total number of items.
 * @property {number} subtotal In kyat.
 */

/**
 * @typedef {object} CartActions
 * @property {(item: Pick<MenuItem, 'id'>, size?: string) => void} addItem `size`: the chosen size's name, for dishes with sizes.
 * @property {(key: string, quantity: number) => void} updateQuantity `key`: CartLine.key.
 * @property {(key: string) => void} removeItem
 * @property {() => void} clearCart
 */

/**
 * A responsive image as produced by vite-imagetools (`?as=picture`) or by
 * cloudinaryPicture() in src/assets/photos/remote.js.
 * @typedef {object} Picture
 * @property {Partial<Record<'avif' | 'webp' | 'jpeg' | 'jpg' | 'png', string>>} sources srcset per format.
 * @property {{ src: string, w?: number, h?: number }} img Fallback <img>.
 */

/**
 * @typedef {object} ToastPayload
 * @property {string} id
 * @property {Localized} name
 * @property {string} [size]
 */

export {};
