import { useEffect, useId, useRef, useState } from 'react';
import { ImageOff, Plus, Trash2, TriangleAlert } from 'lucide-react';
import Button from '../ui/Button';
import { SheetCloseButton } from '../ui/Sheet';
import Spinner from './Spinner';
import { ApiError, canPreviewImage } from '../../lib/adminApi';
import { useSlowHint } from '../../hooks/useSlowHint';
import { ERROR, HINT, LABEL, inputClass } from './fieldStyles';

/** @import { AdminMenuItem, FieldErrors, MenuItemInput, TasteProfile } from '../../lib/adminApi' */

// Limits mirror the backend's MenuItemRequest, so most mistakes are caught before sending.
const MAX_PRICE = 1_000_000;
const LIMITS = {
  name: 100,
  nameMy: 100,
  category: 50,
  description: 1000,
  descriptionMy: 1000,
  imageUrl: 500,
  sizeName: 30,
};

/** @type {{ key: keyof TasteProfile, label: string }[]} */
const TASTES = [
  { key: 'sweet', label: 'Sweet' },
  { key: 'sour', label: 'Sour' },
  { key: 'salty', label: 'Salty' },
  { key: 'spicy', label: 'Spicy' },
];
const LEVELS = [0, 1, 2, 3, 4, 5];

/** @typedef {{ rowId: number, name: string, price: string }} SizeRow */

/**
 * The form's own state: numbers stay strings while being typed.
 * @typedef {object} FormValues
 * @property {string} name
 * @property {string} nameMy
 * @property {string} category
 * @property {string} price
 * @property {string} description
 * @property {string} descriptionMy
 * @property {TasteProfile} taste
 * @property {SizeRow[]} sizes
 * @property {string} imageUrl
 */

let nextRowId = 1;

/**
 * @param {AdminMenuItem | null} item
 * @returns {FormValues}
 */
function toFormValues(item) {
  return {
    name: item?.name ?? '',
    nameMy: item?.nameMy ?? '',
    category: item?.category ?? '',
    price: item ? String(item.price) : '',
    description: item?.description ?? '',
    descriptionMy: item?.descriptionMy ?? '',
    taste: { sweet: 0, sour: 0, salty: 0, spicy: 0, ...item?.taste },
    sizes: (item?.sizes ?? []).map((size) => ({ rowId: nextRowId++, name: size.name, price: String(size.price) })),
    imageUrl: item?.imageUrl ?? '',
  };
}

/**
 * Parses a price as typed ("12,000" is fine). NaN when it isn't a number.
 * @param {string} text
 */
const parsePrice = (text) => (text.trim() === '' ? Number.NaN : Number(text.replace(/[,\s]/g, '')));

/** @param {string} text */
function isHttpsUrl(text) {
  try {
    return new URL(text).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Checks the form the same way the backend will.
 * @param {FormValues} values
 * @returns {FieldErrors}
 */
function validate(values) {
  /** @type {FieldErrors} */
  const errors = {};
  /** @type {(field: string, message: string) => void} */
  const add = (field, message) => {
    errors[field] = [...(errors[field] ?? []), message];
  };

  if (!values.name.trim()) add('name', 'Enter the dish name.');
  else if (values.name.trim().length > LIMITS.name) add('name', `Keep the name under ${LIMITS.name} characters.`);

  if (!values.category.trim()) add('category', 'Choose or type a category.');
  else if (values.category.trim().length > LIMITS.category)
    add('category', `Keep the category under ${LIMITS.category} characters.`);

  const price = parsePrice(values.price);
  if (Number.isNaN(price)) add('price', 'Enter the price as a number, for example 5000.');
  else if (price < 0 || price > MAX_PRICE)
    add('price', `The price must be between 0 and ${MAX_PRICE.toLocaleString('en-US')}.`);

  if (values.nameMy.trim().length > LIMITS.nameMy) add('nameMy', `Keep the name under ${LIMITS.nameMy} characters.`);

  if (values.description.length > LIMITS.description)
    add('description', `Keep the description under ${LIMITS.description} characters.`);
  if (values.descriptionMy.length > LIMITS.descriptionMy)
    add('descriptionMy', `Keep the description under ${LIMITS.descriptionMy} characters.`);

  const imageUrl = values.imageUrl.trim();
  if (imageUrl) {
    if (!isHttpsUrl(imageUrl)) add('imageUrl', 'Paste a full image link that starts with https://');
    else if (imageUrl.length > LIMITS.imageUrl) add('imageUrl', 'This link is too long.');
  }

  const seen = new Set();
  for (const size of values.sizes) {
    const name = size.name.trim();
    const sizePrice = parsePrice(size.price);
    if (!name) add('sizes', 'Every size needs a name (or remove the empty row).');
    else if (name.length > LIMITS.sizeName) add('sizes', `Keep size names under ${LIMITS.sizeName} characters.`);
    else if (seen.has(name.toLowerCase())) add('sizes', `The size "${name}" is listed twice.`);
    seen.add(name.toLowerCase());
    if (Number.isNaN(sizePrice) || sizePrice < 0 || sizePrice > MAX_PRICE)
      add('sizes', `Enter a price for ${name ? `"${name}"` : 'every size'}.`);
  }
  if (errors.sizes) errors.sizes = [...new Set(errors.sizes)];

  return errors;
}

/**
 * @param {FormValues} values Already validated.
 * @returns {MenuItemInput}
 */
function toInput(values) {
  return {
    name: values.name.trim(),
    nameMy: values.nameMy.trim() || null,
    category: values.category.trim(),
    price: parsePrice(values.price),
    description: values.description.trim() || null,
    descriptionMy: values.descriptionMy.trim() || null,
    taste: values.taste,
    sizes: values.sizes.map((size) => ({ name: size.name.trim(), price: parsePrice(size.price) })),
    imageUrl: values.imageUrl.trim() || null,
  };
}

/**
 * Label, control, hint and error for one field, wired together for screen readers.
 * @param {object} props
 * @param {string} props.id
 * @param {string} props.label
 * @param {string} [props.hint]
 * @param {string[]} [props.errors]
 * @param {boolean} [props.optional]
 * @param {(describedBy: string | undefined, invalid: boolean) => import('react').ReactNode} props.children
 */
function Field({ id, label, hint, errors, optional = false, children }) {
  const invalid = Boolean(errors?.length);
  const describedBy = [invalid ? `${id}-error` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
        {optional ? <span className="ml-1.5 font-normal text-ink-500">(optional)</span> : null}
      </label>
      {children(describedBy, invalid)}
      {invalid ? (
        <p id={`${id}-error`} className={ERROR}>
          {errors?.join(' ')}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className={HINT}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * One 0–5 row of the taste profile, as a group of radio "pills".
 * @param {object} props
 * @param {string} props.name
 * @param {string} props.label
 * @param {number} props.value
 * @param {boolean} props.spicy
 * @param {(level: number) => void} props.onChange
 */
function TasteRow({ name, label, value, spicy, onChange }) {
  const checked = spicy
    ? 'peer-checked:bg-primary-600 peer-checked:text-white peer-checked:ring-primary-600'
    : 'peer-checked:bg-secondary-500 peer-checked:text-white peer-checked:ring-secondary-500';
  return (
    <div role="radiogroup" aria-label={`${label} level`} className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span aria-hidden="true" className="w-14 text-sm font-semibold text-ink-800">
        {label}
      </span>
      <div className="flex gap-1.5">
        {LEVELS.map((level) => (
          <label key={level} className="relative">
            <input
              type="radio"
              name={name}
              value={level}
              checked={value === level}
              onChange={() => onChange(level)}
              aria-label={`${label} ${level} of 5`}
              className="peer sr-only"
            />
            <span
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-ink-700 ring-1 ring-inset ring-ink-200 transition-colors hover:ring-secondary-400 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-secondary-400 ${checked}`}
            >
              {level}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * Add / edit form for one menu item. Render it inside a Sheet, with a fresh
 * `key` each time it opens, so it starts from `item` every time.
 * @param {object} props
 * @param {AdminMenuItem | null} props.item null to add a new item.
 * @param {string[]} props.categories Existing categories, offered as suggestions.
 * @param {(input: MenuItemInput) => Promise<void>} props.onSubmit Throws ApiError on failure.
 * @param {() => void} props.onClose
 * @param {import('react').RefObject<() => void>} [props.closeRef] Receives this form's close
 *   handler, for the Sheet's Escape key and backdrop (asks before discarding changes).
 * @param {string} props.titleId id for the heading (the Sheet's aria-labelledby).
 */
export default function MenuItemForm({ item, categories, onSubmit, onClose, closeRef, titleId }) {
  const id = useId();
  const [values, setValues] = useState(() => toFormValues(item));
  const [errors, setErrors] = useState(/** @type {FieldErrors} */ ({}));
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const slow = useSlowHint(saving);
  // What the form started with, to tell whether closing would lose changes.
  const [initial] = useState(() => JSON.stringify(values));
  /** @type {import('react').RefObject<HTMLDivElement | null>} */
  const bodyRef = useRef(null);

  const isNew = item === null;
  const dirty = JSON.stringify(values) !== initial;

  /**
   * @template {keyof FormValues} K
   * @param {K} field
   * @param {FormValues[K]} value
   */
  function set(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) {
      setErrors((current) => {
        const next = { ...current };
        delete next[field];
        return next;
      });
    }
  }

  /**
   * @param {number} rowId
   * @param {Partial<SizeRow>} patch
   */
  function updateSize(rowId, patch) {
    set(
      'sizes',
      values.sizes.map((size) => (size.rowId === rowId ? { ...size, ...patch } : size))
    );
  }

  function requestClose() {
    if (saving) return;
    if (dirty && !window.confirm('Discard your changes to this item?')) return;
    onClose();
  }

  useEffect(() => {
    if (closeRef) closeRef.current = requestClose;
  });

  /** Scroll the first problem into view so it isn't missed on a phone. */
  function revealFirstError() {
    window.requestAnimationFrame(() => {
      const first = bodyRef.current?.querySelector('[aria-invalid="true"], [data-invalid="true"]');
      if (first instanceof HTMLElement) {
        first.scrollIntoView({ block: 'center', behavior: 'smooth' });
        first.focus({ preventScroll: true });
      }
    });
  }

  /** @param {import('react').FormEvent<HTMLFormElement>} event */
  async function handleSubmit(event) {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length > 0) {
      setFormError('Some details need fixing. Check the highlighted fields.');
      revealFirstError();
      return;
    }

    setSaving(true);
    try {
      await onSubmit(toInput(values));
    } catch (caught) {
      setSaving(false);
      if (caught instanceof ApiError) {
        const { form: general, ...fields } = caught.fieldErrors;
        setErrors(fields);
        setFormError([caught.message, ...(general ?? [])].join(' '));
        if (Object.keys(fields).length > 0) revealFirstError();
      } else {
        setFormError('Something went wrong. Please try again.');
      }
    }
  }

  const preview = canPreviewImage(values.imageUrl.trim()) ? values.imageUrl.trim() : null;
  const priceNumber = parsePrice(values.price);

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-3 sm:px-6">
        <div className="min-w-0">
          <h2 id={titleId} className="truncate font-display text-xl font-semibold text-ink-900">
            {isNew ? 'Add a menu item' : `Edit ${item.name}`}
          </h2>
          <p className="text-sm text-ink-500">Fields marked optional can be left empty.</p>
        </div>
        <SheetCloseButton onClick={requestClose} label="Close" />
      </header>

      <div ref={bodyRef} className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-6 sm:px-6">
        <Field id={`${id}-name`} label="Name" errors={errors.name}>
          {(describedBy, invalid) => (
            <input
              id={`${id}-name`}
              value={values.name}
              onChange={(event) => set('name', event.target.value)}
              maxLength={LIMITS.name}
              placeholder="e.g. Pork & Cabbage Dumplings"
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              className={inputClass(invalid)}
            />
          )}
        </Field>

        <Field
          id={`${id}-name-my`}
          label="Name in Burmese"
          optional
          hint="Shown when the site is in Burmese. If empty, the English name is used."
          errors={errors.nameMy}
        >
          {(describedBy, invalid) => (
            <input
              id={`${id}-name-my`}
              lang="my"
              value={values.nameMy}
              onChange={(event) => set('nameMy', event.target.value)}
              maxLength={LIMITS.nameMy}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              className={inputClass(invalid)}
            />
          )}
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field
            id={`${id}-category`}
            label="Category"
            hint={categories.length ? 'Pick one from the list or type a new one.' : undefined}
            errors={errors.category}
          >
            {(describedBy, invalid) => (
              <>
                <input
                  id={`${id}-category`}
                  value={values.category}
                  onChange={(event) => set('category', event.target.value)}
                  list={`${id}-categories`}
                  maxLength={LIMITS.category}
                  placeholder="e.g. Dumplings"
                  autoComplete="off"
                  aria-invalid={invalid || undefined}
                  aria-describedby={describedBy}
                  className={inputClass(invalid)}
                />
                <datalist id={`${id}-categories`}>
                  {categories.map((category) => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
              </>
            )}
          </Field>

          <Field
            id={`${id}-price`}
            label="Price (Ks)"
            hint={
              Number.isFinite(priceNumber) && priceNumber > 0
                ? `Shows as Ks ${priceNumber.toLocaleString('en-US')}`
                : 'Whole kyat, without "Ks". If you add sizes below, guests pay the size price.'
            }
            errors={errors.price}
          >
            {(describedBy, invalid) => (
              <input
                id={`${id}-price`}
                value={values.price}
                onChange={(event) => set('price', event.target.value)}
                inputMode="decimal"
                placeholder="5000"
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                className={inputClass(invalid)}
              />
            )}
          </Field>
        </div>

        <Field
          id={`${id}-description`}
          label="Description"
          optional
          hint={`${values.description.length} / ${LIMITS.description} characters`}
          errors={errors.description}
        >
          {(describedBy, invalid) => (
            <textarea
              id={`${id}-description`}
              value={values.description}
              onChange={(event) => set('description', event.target.value)}
              rows={3}
              maxLength={LIMITS.description}
              placeholder="A sentence or two guests will see on the menu."
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              className={`${inputClass(invalid)} resize-y`}
            />
          )}
        </Field>

        <Field
          id={`${id}-description-my`}
          label="Description in Burmese"
          optional
          hint="If empty, the English description is used."
          errors={errors.descriptionMy}
        >
          {(describedBy, invalid) => (
            <textarea
              id={`${id}-description-my`}
              lang="my"
              value={values.descriptionMy}
              onChange={(event) => set('descriptionMy', event.target.value)}
              rows={3}
              maxLength={LIMITS.descriptionMy}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              className={`${inputClass(invalid)} resize-y`}
            />
          )}
        </Field>

        <fieldset data-invalid={errors.taste ? 'true' : undefined} tabIndex={errors.taste ? -1 : undefined}>
          <legend className={LABEL}>Taste profile</legend>
          <p className={HINT}>0 means none, 5 means very strong.</p>
          <div className="mt-3 space-y-3 rounded-2xl bg-ivory p-4 ring-1 ring-inset ring-ink-100">
            {TASTES.map(({ key, label }) => (
              <TasteRow
                key={key}
                name={`${id}-taste-${key}`}
                label={label}
                value={values.taste[key]}
                spicy={key === 'spicy'}
                onChange={(level) => set('taste', { ...values.taste, [key]: level })}
              />
            ))}
          </div>
          {errors.taste ? <p className={ERROR}>{errors.taste.join(' ')}</p> : null}
        </fieldset>

        <fieldset data-invalid={errors.sizes ? 'true' : undefined} tabIndex={errors.sizes ? -1 : undefined}>
          <legend className={LABEL}>
            Size options<span className="ml-1.5 font-normal text-ink-500">(optional)</span>
          </legend>
          <p className={HINT}>For dishes sold in more than one size, e.g. “Small – 4 pcs” and “Large – 8 pcs”.</p>

          {values.sizes.length > 0 ? (
            <ul className="mt-3 space-y-2.5">
              {values.sizes.map((size, index) => (
                <li key={size.rowId} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`${id}-size-${size.rowId}-name`} className="text-xs font-semibold text-ink-600">
                      Size {index + 1} name
                    </label>
                    <input
                      id={`${id}-size-${size.rowId}-name`}
                      value={size.name}
                      onChange={(event) => updateSize(size.rowId, { name: event.target.value })}
                      maxLength={LIMITS.sizeName}
                      placeholder="Large"
                      className={`${inputClass(Boolean(errors.sizes) && !size.name.trim())} !mt-1`}
                    />
                  </div>
                  <div className="w-28 shrink-0 sm:w-36">
                    <label htmlFor={`${id}-size-${size.rowId}-price`} className="text-xs font-semibold text-ink-600">
                      <span className="sr-only">Size {index + 1} </span>Price (Ks)
                    </label>
                    <input
                      id={`${id}-size-${size.rowId}-price`}
                      value={size.price}
                      onChange={(event) => updateSize(size.rowId, { price: event.target.value })}
                      inputMode="decimal"
                      placeholder="8000"
                      className={`${inputClass(Boolean(errors.sizes) && Number.isNaN(parsePrice(size.price)))} !mt-1`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      set(
                        'sizes',
                        values.sizes.filter((row) => row.rowId !== size.rowId)
                      )
                    }
                    aria-label={`Remove size ${size.name.trim() || index + 1}`}
                    className="inline-flex h-[2.875rem] w-11 shrink-0 items-center justify-center rounded-xl text-ink-500 ring-1 ring-inset ring-ink-200 transition-colors hover:bg-primary-50 hover:text-primary-700 hover:ring-primary-200"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {errors.sizes ? <p className={ERROR}>{errors.sizes.join(' ')}</p> : null}

          <Button
            variant="outline"
            size="sm"
            className="mt-3 !min-h-10"
            onClick={() => set('sizes', [...values.sizes, { rowId: nextRowId++, name: '', price: '' }])}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            Add a size
          </Button>
        </fieldset>

        <Field
          id={`${id}-image`}
          label="Image URL"
          optional
          hint="Paste the https:// link of the dish photo from Cloudinary."
          errors={errors.imageUrl}
        >
          {(describedBy, invalid) => (
            <>
              <input
                id={`${id}-image`}
                type="url"
                value={values.imageUrl}
                onChange={(event) => set('imageUrl', event.target.value)}
                maxLength={LIMITS.imageUrl}
                placeholder="https://res.cloudinary.com/…"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                className={inputClass(invalid)}
              />
              {values.imageUrl.trim() ? (
                <div className="mt-3 flex items-center gap-3">
                  <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-ivory ring-1 ring-inset ring-ink-100">
                    {preview ? (
                      <img src={preview} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <ImageOff aria-hidden="true" className="h-6 w-6 text-ink-300" />
                    )}
                  </div>
                  <p className="text-sm text-ink-500">
                    {preview ? 'Preview' : 'No preview: only Cloudinary images can be shown on this site.'}
                  </p>
                </div>
              ) : null}
            </>
          )}
        </Field>
      </div>

      <footer className="border-t border-ink-100 bg-white px-5 py-4 sm:px-6">
        {formError ? (
          <p role="alert" className="mb-3 flex gap-2 text-sm font-medium text-primary-700">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            {formError}
          </p>
        ) : null}
        {slow ? (
          <p role="status" className="mb-3 text-sm text-ink-500">
            Still saving… the server may be waking up. This can take up to a minute.
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={requestClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Spinner />
                Saving…
              </>
            ) : isNew ? (
              'Add to menu'
            ) : (
              'Save changes'
            )}
          </Button>
        </div>
      </footer>
    </form>
  );
}
