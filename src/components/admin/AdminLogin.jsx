import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, TriangleAlert } from 'lucide-react';
import Button from '../ui/Button';
import Eyebrow from '../ui/Eyebrow';
import OptimizedImage from '../ui/OptimizedImage';
import Spinner from './Spinner';
import { LOGO } from '../../assets/brand';
import { ApiError, verifyAdminKey } from '../../lib/adminApi';
import { useSlowHint } from '../../hooks/useSlowHint';
import { ERROR, HINT, LABEL, inputClass } from './fieldStyles';

/**
 * Sign-in screen: the admin pastes the Admin API key, it is checked against
 * the backend, and only a working key is handed to `onSignIn`.
 * @param {object} props
 * @param {(adminKey: string) => void} props.onSignIn
 * @param {string} [props.notice] Why the admin was signed out, if they were.
 */
export default function AdminLogin({ onSignIn, notice = '' }) {
  const id = useId();
  const [key, setKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const slow = useSlowHint(checking);
  /** @type {import('react').RefObject<HTMLInputElement | null>} */
  const inputRef = useRef(null);

  // The key is the only thing to do on this screen, so start there.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  /** @param {import('react').FormEvent<HTMLFormElement>} event */
  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = key.trim();
    if (!trimmed) {
      setError('Enter the admin key.');
      return;
    }

    setChecking(true);
    setError('');
    try {
      await verifyAdminKey(trimmed);
      onSignIn(trimmed);
    } catch (caught) {
      setChecking(false);
      window.requestAnimationFrame(() => inputRef.current?.focus());
      if (caught instanceof ApiError && caught.status === 401) {
        setError("That key isn't right. Check it and try again.");
      } else {
        setError(caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.');
      }
    }
  }

  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <main className="bg-sunny grid min-h-dvh place-items-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="rounded-[1.75rem] bg-white p-6 shadow-lift sm:p-8">
          <div className="flex items-center gap-4">
            <a href="/" aria-label="Back to the website" className="shrink-0 rounded-2xl">
              <OptimizedImage
                image={LOGO}
                alt=""
                sizes="56px"
                priority
                className="h-14 w-14 rounded-2xl object-cover"
              />
            </a>
            <div>
              <Eyebrow>Staff only</Eyebrow>
              <h1 className="mt-1 font-display text-2xl font-semibold text-ink-900 sm:text-3xl">Menu admin</h1>
            </div>
          </div>

          <p className="mt-5 text-ink-600">Sign in with the admin key to add, change or remove dishes on the menu.</p>

          {notice ? (
            <p
              role="status"
              className="mt-5 flex gap-2.5 rounded-xl bg-butter-100 px-4 py-3 text-sm font-medium text-secondary-900"
            >
              <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              {notice}
            </p>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="mt-6">
            <label htmlFor={`${id}-key`} className={LABEL}>
              Admin key
            </label>
            <div className="relative">
              <KeyRound
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 mt-[3px] h-5 w-5 -translate-y-1/2 text-ink-400"
              />
              <input
                ref={inputRef}
                id={`${id}-key`}
                type={showKey ? 'text' : 'password'}
                value={key}
                onChange={(event) => setKey(event.target.value)}
                autoComplete="current-password"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                disabled={checking}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${errorId} ${hintId}` : hintId}
                className={`${inputClass(Boolean(error))} pl-11 pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowKey((shown) => !shown)}
                aria-label={showKey ? 'Hide key' : 'Show key'}
                aria-pressed={showKey}
                className="absolute right-1.5 top-1/2 mt-[3px] inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-50 hover:text-ink-900"
              >
                {showKey ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            {error ? (
              <p id={errorId} role="alert" className={ERROR}>
                {error}
              </p>
            ) : null}
            <p id={hintId} className={HINT}>
              The key is kept only in this browser tab and is forgotten when you close it.
            </p>

            <Button type="submit" block className="mt-6" disabled={checking}>
              {checking ? (
                <>
                  <Spinner />
                  Checking key…
                </>
              ) : (
                'Sign in'
              )}
            </Button>
            {slow ? (
              <p role="status" className="mt-3 text-center text-sm text-ink-500">
                The server is waking up. This can take up to a minute the first time.
              </p>
            ) : null}
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-ink-600">
          <a href="/" className="font-semibold text-primary-700 underline-offset-4 hover:underline">
            ← Back to the website
          </a>
        </p>
      </div>
    </main>
  );
}
