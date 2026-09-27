/** Shared form styles for the admin pages. */

export const LABEL = 'block text-sm font-semibold text-ink-900';

export const HINT = 'mt-1.5 text-sm text-ink-500';

export const ERROR = 'mt-1.5 text-sm font-medium text-primary-700';

/**
 * Text input / select / textarea. Red ring when `invalid`.
 * @param {boolean} [invalid]
 */
export const inputClass = (invalid = false) =>
  `mt-1.5 block w-full rounded-xl border bg-white px-3.5 py-2.5 text-base text-ink-900 shadow-sm transition-colors placeholder:text-ink-400 focus:outline-none focus:ring-2 ${
    invalid
      ? 'border-primary-500 focus:border-primary-500 focus:ring-primary-200'
      : 'border-ink-200 focus:border-secondary-500 focus:ring-secondary-200'
  }`;
