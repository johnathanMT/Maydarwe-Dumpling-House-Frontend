import { memo, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useInView } from 'framer-motion';
import { Check, Plus, Utensils } from 'lucide-react';
import DishPhoto from './DishPhoto';
import { MEAT_TYPES } from './meatTypes';
import { formatPrice, pickLocale } from '../../data/menu';
import { LOOP_VIEWPORT } from '../../lib/motion';

/** @import { Language, Localized, MeatType, MenuItem, TasteProfile } from '../../types' */

/**
 * Frosted-glass badge in the photo's top-right corner showing the dish's main
 * meat, with a slow, continuous float. Screen readers hear the meat's name.
 *
 * The float is a CSS keyframe on `transform`, so the browser runs it on the
 * compositor (GPU) instead of JavaScript every frame, and it pauses whenever
 * the card is off screen. `will-change` is only set while it is running.
 * @param {object} props
 * @param {MeatType | null} props.type Null when the dish has no single main meat (no badge).
 */
function MeatBadge({ type }) {
  const { t } = useTranslation();
  /** @type {import('react').RefObject<HTMLSpanElement | null>} */
  const ref = useRef(null);
  const onScreen = useInView(ref, LOOP_VIEWPORT);
  const meat = type ? MEAT_TYPES[type] : null;
  if (!meat) return null;
  const { Icon, color, labelKey } = meat;
  const label = t(labelKey);

  return (
    <span
      ref={ref}
      role="img"
      aria-label={label}
      title={label}
      className="absolute right-3 top-3 z-10 flex items-center justify-center rounded-full bg-white/80 p-2 shadow-sm ring-1 ring-white/60 backdrop-blur-md"
    >
      <span className={`block animate-bob ${color} ${onScreen ? 'will-change-transform' : 'loop-paused'}`}>
        <Icon className="h-6 w-6" />
      </span>
    </span>
  );
}

/** @type {{ key: keyof TasteProfile, labelKey: string }[]} */
const TASTES = [
  { key: 'spicy', labelKey: 'pages.menu.tasteSpicy' },
  { key: 'sour', labelKey: 'pages.menu.tasteSour' },
  { key: 'salty', labelKey: 'pages.menu.tasteSalty' },
  { key: 'sweet', labelKey: 'pages.menu.tasteSweet' },
];

/**
 * The dish's taste levels (only those above 0), as five-dot meters.
 * @param {{ taste: TasteProfile }} props
 */
function TasteMeter({ taste }) {
  const { t } = useTranslation();
  const shown = TASTES.filter(({ key }) => taste[key] > 0);
  if (shown.length === 0) return null;
  return (
    <ul aria-label={t('pages.menu.taste')} className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-600">
      {shown.map(({ key, labelKey }) => (
        <li key={key} className="flex items-center gap-1.5">
          <span>{t(labelKey)}</span>
          <span aria-hidden="true" className="flex gap-0.5">
            {[1, 2, 3, 4, 5].map((dot) => (
              <span
                key={dot}
                className={`h-1.5 w-1.5 rounded-full ${
                  dot <= taste[key] ? (key === 'spicy' ? 'bg-primary-500' : 'bg-secondary-500') : 'bg-ink-200'
                }`}
              />
            ))}
          </span>
          <span className="sr-only">{t('pages.menu.tasteLevel', { level: taste[key] })}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * One dish, used on the home page (house favourites) and the menu.
 * Memoised: with a stable `onAdd`, adding one dish re-renders only that card.
 * @param {object} props
 * @param {MenuItem & { note?: Localized }} props.item A few dishes carry an extra note (e.g. an optional add-on).
 * @param {Language} props.language
 * @param {boolean} [props.added] True for a moment after the dish was added to the cart.
 * @param {(item: MenuItem, size?: string) => void} props.onAdd `size`: the chosen size, for dishes sold in sizes.
 */
function DishCard({ item, language, added = false, onAdd }) {
  const { t } = useTranslation();
  const sizeGroupId = useId();
  const available = item.inStock;
  const name = pickLocale(item.name, language);
  const otherName = language === 'my' ? item.name.en : item.name.my;
  const sizes = item.sizes ?? [];
  const [sizeIndex, setSizeIndex] = useState(0);
  const size = sizes[Math.min(sizeIndex, sizes.length - 1)];
  const price = size?.price ?? item.price;

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-card ring-1 ring-butter-200 transition-[transform,box-shadow] duration-300 ease-out-soft ${
        available ? 'hover:-translate-y-1 hover:shadow-lift hover:ring-butter-400' : 'opacity-80'
      }`}
    >
      <div className="relative">
        <DishPhoto item={item} alt={name} />
        <MeatBadge type={item.meatType} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink-950/30 to-transparent"
        />
        {available ? (
          <span className="absolute bottom-3 left-4 rounded-full bg-butter px-3 py-1 text-sm font-bold tabular-nums text-ink-950 shadow-sm ring-2 ring-white">
            {formatPrice(price, language)}
          </span>
        ) : (
          <span className="absolute bottom-3 left-4 rounded-full bg-ink-950/85 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white ring-2 ring-white/70">
            {t('pages.menu.outOfStock')}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-5 pb-5 pt-5">
        <h3 className="font-display text-xl font-semibold leading-snug text-ink-900">{name}</h3>
        {otherName !== name ? <p className="mt-1 text-sm text-primary-600">{otherName}</p> : null}
        {item.note ? (
          <p className="mt-3 self-start rounded-2xl bg-secondary-50 px-3 py-1.5 text-xs font-medium leading-relaxed text-secondary-900 ring-1 ring-secondary-200">
            {pickLocale(item.note, language)}
          </p>
        ) : null}
        <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-600">{pickLocale(item.blurb, language)}</p>
        {item.taste ? <TasteMeter taste={item.taste} /> : null}
        {sizes.length > 0 ? (
          <fieldset className="mt-4">
            <legend className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              {t('pages.menu.chooseSize')}
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {sizes.map((option, index) => (
                <label key={option.name} className="relative">
                  <input
                    type="radio"
                    name={sizeGroupId}
                    value={option.name}
                    checked={option === size}
                    onChange={() => setSizeIndex(index)}
                    disabled={!available}
                    className="peer sr-only"
                  />
                  <span className="ring-butter-300 inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm text-ink-700 ring-1 ring-inset transition-colors hover:bg-butter-50 peer-checked:bg-ink-950 peer-checked:text-white peer-checked:ring-ink-950 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-secondary-400">
                    {option.name}
                    <span className="font-normal tabular-nums opacity-80">{formatPrice(option.price, language)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <span className="mt-3 inline-flex items-center gap-1 self-start rounded-full border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-600">
            <Utensils className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            {t('pages.menu.portion')}
          </span>
        )}

        <div aria-hidden="true" className="gold-rule mt-5 opacity-60" />

        <button
          type="button"
          disabled={!available}
          onClick={() => onAdd(item, size?.name)}
          className={`mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors duration-200 ${
            !available
              ? 'cursor-not-allowed bg-ink-100 text-ink-400'
              : added
                ? 'bg-butter text-ink-950'
                : 'bg-primary-600 text-white hover:bg-primary-700'
          }`}
        >
          {available ? (
            added ? (
              <Check className="h-4 w-4" strokeWidth={2.5} />
            ) : (
              <Plus className="h-4 w-4" strokeWidth={2.25} />
            )
          ) : null}
          {!available ? t('pages.menu.outOfStock') : added ? t('pages.menu.added') : t('pages.menu.addToCart')}
          {available ? (
            <span className="sr-only">
              : {name}
              {size ? ` (${size.name})` : ''}
            </span>
          ) : null}
        </button>
      </div>
    </article>
  );
}

export default memo(DishCard);
