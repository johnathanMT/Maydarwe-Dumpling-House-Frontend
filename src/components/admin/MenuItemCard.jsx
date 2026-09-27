import { ImageOff, Pencil, Trash2 } from 'lucide-react';
import { canPreviewImage } from '../../lib/adminApi';
import { formatPrice } from '../../data/menu';

/** @import { AdminMenuItem, TasteProfile } from '../../lib/adminApi' */

/** @type {{ key: keyof TasteProfile, label: string }[]} */
const TASTES = [
  { key: 'sweet', label: 'Sweet' },
  { key: 'sour', label: 'Sour' },
  { key: 'salty', label: 'Salty' },
  { key: 'spicy', label: 'Spicy' },
];

/**
 * Five dots, `level` of them filled.
 * @param {{ level: number, spicy: boolean }} props
 */
function Dots({ level, spicy }) {
  const on = spicy ? 'bg-primary-500' : 'bg-secondary-500';
  return (
    <span aria-hidden="true" className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((dot) => (
        <span key={dot} className={`h-1.5 w-1.5 rounded-full ${dot <= level ? on : 'bg-ink-200'}`} />
      ))}
    </span>
  );
}

/**
 * One menu item in the admin list, with Edit and Delete.
 * @param {object} props
 * @param {AdminMenuItem} props.item
 * @param {() => void} props.onEdit
 * @param {() => void} props.onDelete
 */
export default function MenuItemCard({ item, onEdit, onDelete }) {
  const image = canPreviewImage(item.imageUrl) ? item.imageUrl : null;

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-inset ring-ink-100">
      <div className="flex gap-4 p-4">
        <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-ivory ring-1 ring-inset ring-ink-100">
          {image ? (
            <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <ImageOff aria-hidden="true" className="h-6 w-6 text-ink-300" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="inline-flex max-w-full truncate rounded-full bg-butter-100 px-2.5 py-0.5 text-xs font-semibold text-secondary-800">
            {item.category}
          </p>
          <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug text-ink-900">{item.name}</h3>
          {item.nameMy ? (
            <p lang="my" className="text-sm text-ink-500">
              {item.nameMy}
            </p>
          ) : null}
          <p className="mt-0.5 font-semibold text-primary-700">{formatPrice(item.price)}</p>
        </div>
      </div>

      <div className="flex-1 space-y-3 px-4 pb-4 text-sm">
        {item.description ? <p className="line-clamp-2 text-ink-600">{item.description}</p> : null}

        {item.sizes.length > 0 ? (
          <ul aria-label="Sizes" className="flex flex-wrap gap-1.5">
            {item.sizes.map((size) => (
              <li key={size.name} className="rounded-full bg-ink-50 px-2.5 py-1 text-xs text-ink-700">
                {size.name} · {formatPrice(size.price)}
              </li>
            ))}
          </ul>
        ) : null}

        <ul aria-label="Taste profile" className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-ink-600">
          {TASTES.map(({ key, label }) => (
            <li key={key} className="flex items-center justify-between gap-2">
              <span>
                {label}
                <span className="sr-only">: {item.taste[key]} of 5</span>
              </span>
              <Dots level={item.taste[key]} spicy={key === 'spicy'} />
            </li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-2 border-t border-ink-100">
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex min-h-12 items-center justify-center gap-2 text-sm font-semibold text-ink-900 transition-colors hover:bg-butter-50"
        >
          <Pencil aria-hidden="true" className="h-4 w-4" />
          Edit<span className="sr-only"> {item.name}</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex min-h-12 items-center justify-center gap-2 border-l border-ink-100 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-50"
        >
          <Trash2 aria-hidden="true" className="h-4 w-4" />
          Delete<span className="sr-only"> {item.name}</span>
        </button>
      </div>
    </article>
  );
}
