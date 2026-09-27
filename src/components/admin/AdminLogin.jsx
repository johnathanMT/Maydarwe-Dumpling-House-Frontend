import { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff, LockKeyhole, TriangleAlert } from 'lucide-react';
import Button from '../ui/Button';
import Eyebrow from '../ui/Eyebrow';
import OptimizedImage from '../ui/OptimizedImage';
import Spinner from './Spinner';
import { LOGO } from '../../assets/brand';
import { ApiError, fetchSignInOptions, formatWait, signIn } from '../../lib/adminApi';
import { useSlowHint } from '../../hooks/useSlowHint';
import { ERROR, HINT, LABEL, inputClass } from './fieldStyles';

/** @import { AdminSession } from '../../lib/adminApi' */

/**
 * Sign-in screen: user name, password and (when the server asks for it) the
 * 6-digit code from an authenticator app. The server sets the session cookie;
 * nothing is stored by this page.
 * @param {object} props
 * @param {(session: AdminSession) => void} props.onSignIn
 * @param {string} [props.notice] Why the admin was signed out, if they were.
 */
export default function AdminLogin({ onSignIn, notice = '' }) {
  const id = useId();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // Unknown until the server answers; then the code field shows only if it is needed.
  const [codeRequired, setCodeRequired] = useState(/** @type {boolean | null} */ (null));
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const slow = useSlowHint(checking);
  /** @type {import('react').RefObject<HTMLInputElement | null>} */
  const userRef = useRef(null);

  useEffect(() => {
    userRef.current?.focus();
    const controller = new AbortController();
    fetchSignInOptions()
      .then((options) => {
        if (!controller.signal.aborted) setCodeRequired(options.codeRequired);
      })
      .catch(() => {
        // Can't tell: offer the code field; the server ignores it when codes are off.
        if (!controller.signal.aborted) setCodeRequired(true);
      });
    return () => controller.abort();
  }, []);

  /** @param {import('react').FormEvent<HTMLFormElement>} event */
  async function handleSubmit(event) {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError('Enter your user name and password.');
      return;
    }
    if (codeRequired && !/^\d{6}$/.test(code.replace(/\s/g, ''))) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setChecking(true);
    setError('');
    try {
      const session = await signIn({
        username: username.trim(),
        password,
        ...(codeRequired ? { code: code.replace(/\s/g, '') } : {}),
      });
      setPassword('');
      onSignIn(session);
    } catch (caught) {
      setChecking(false);
      setPassword('');
      setCode('');
      if (caught instanceof ApiError && caught.status === 401) {
        setError(
          codeRequired ? 'The user name, password or code is not correct.' : 'The user name or password is not correct.'
        );
      } else if (caught instanceof ApiError && caught.status === 429) {
        setError(
          `Too many failed attempts. Sign-in is locked for ${formatWait(caught.retryAfterSeconds)} to protect the account.`
        );
      } else {
        setError(caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.');
      }
    }
  }

  const errorId = `${id}-error`;
  const describedBy = error ? errorId : undefined;

  return (
    <main className="bg-sunny grid min-h-dvh place-items-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="rounded-[1.75rem] bg-white p-6 shadow-lift sm:p-8">
          <div className="flex items-center gap-4">
            <OptimizedImage
              image={LOGO}
              alt=""
              sizes="56px"
              priority
              className="h-14 w-14 shrink-0 rounded-2xl object-cover"
            />
            <div>
              <Eyebrow>Staff only</Eyebrow>
              <h1 className="mt-1 font-display text-2xl font-semibold text-ink-900 sm:text-3xl">Menu admin</h1>
            </div>
          </div>

          {notice ? (
            <p
              role="status"
              className="mt-5 flex gap-2.5 rounded-xl bg-butter-100 px-4 py-3 text-sm font-medium text-secondary-900"
            >
              <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              {notice}
            </p>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div>
              <label htmlFor={`${id}-user`} className={LABEL}>
                User name
              </label>
              <input
                ref={userRef}
                id={`${id}-user`}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={100}
                disabled={checking}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                className={inputClass(Boolean(error))}
              />
            </div>

            <div>
              <label htmlFor={`${id}-password`} className={LABEL}>
                Password
              </label>
              <div className="relative">
                <input
                  id={`${id}-password`}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  maxLength={256}
                  disabled={checking}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                  className={`${inputClass(Boolean(error))} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1/2 mt-[3px] inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-50 hover:text-ink-900"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {codeRequired ? (
              <div>
                <label htmlFor={`${id}-code`} className={LABEL}>
                  Authenticator code
                </label>
                <input
                  id={`${id}-code`}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/[^\d\s]/g, '').slice(0, 7))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123 456"
                  disabled={checking}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={`${id}-code-hint${describedBy ? ` ${describedBy}` : ''}`}
                  className={`${inputClass(Boolean(error))} tracking-[0.3em]`}
                />
                <p id={`${id}-code-hint`} className={HINT}>
                  The 6-digit code in your authenticator app (it changes every 30 seconds).
                </p>
              </div>
            ) : null}

            {error ? (
              <p id={errorId} role="alert" className={ERROR}>
                {error}
              </p>
            ) : null}

            <Button type="submit" block disabled={checking || codeRequired === null}>
              {checking ? (
                <>
                  <Spinner />
                  Signing in…
                </>
              ) : (
                <>
                  <LockKeyhole aria-hidden="true" className="h-4 w-4" />
                  Sign in
                </>
              )}
            </Button>
            {slow ? (
              <p role="status" className="text-center text-sm text-ink-500">
                The server is waking up. This can take up to a minute the first time.
              </p>
            ) : null}
            <p className={`${HINT} text-center`}>
              For your safety, sign-in locks for a while after several wrong attempts, and you are signed out after 30
              minutes without activity.
            </p>
          </form>
        </div>
      </div>
    </main>
  );
}
