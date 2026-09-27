import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CircleCheck,
  ExternalLink,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  TriangleAlert,
  UtensilsCrossed,
} from 'lucide-react';
import Button from '../ui/Button';
import Sheet from '../ui/Sheet';
import OptimizedImage from '../ui/OptimizedImage';
import MenuItemCard from './MenuItemCard';
import MenuItemForm from './MenuItemForm';
import ConfirmDelete from './ConfirmDelete';
import Spinner from './Spinner';
import { LOGO } from '../../assets/brand';
import { ApiError, createMenuItem, deleteMenuItem, listMenuItems, updateMenuItem } from '../../lib/adminApi';
import { useSlowHint } from '../../hooks/useSlowHint';
import { inputClass } from './fieldStyles';

/** @import { AdminMenuItem, MenuItemInput } from '../../lib/adminApi' */

const ALL = '';
const SIGNED_OUT_NOTICE = 'Your session has ended. Please sign in again.';

/**
 * Same order as the backend: category, then name.
 * @param {AdminMenuItem} a
 * @param {AdminMenuItem} b
 */
const byCategoryThenName = (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name);

/** Grey placeholder cards while the list loads. */
function LoadingCards() {
  return (
    <ul aria-hidden="true" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <li key={n} className="h-72 animate-pulse rounded-3xl bg-white/70 ring-1 ring-inset ring-ink-100" />
      ))}
    </ul>
  );
}

/**
 * The signed-in admin screen: every menu item, with add, edit and delete.
 * @param {object} props
 * @param {import('../../lib/adminApi').AdminSession} props.session
 * @param {(notice?: string) => void} props.onSignOut
 */
export default function AdminDashboard({ session, onSignOut }) {
  const id = useId();
  const [items, setItems] = useState(/** @type {AdminMenuItem[] | null} */ (null));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadCount, setReloadCount] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(ALL);
  const [toast, setToast] = useState('');

  // The add/edit form: open flag, the item being edited (null = new), and a
  // fresh key per opening so the form always starts clean.
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(/** @type {AdminMenuItem | null} */ (null));
  const [formSession, setFormSession] = useState(0);
  const [deleting, setDeleting] = useState(/** @type {AdminMenuItem | null} */ (null));
  // Escape / backdrop go through the form, so unsaved changes are never lost silently.
  const formCloseRef = useRef(() => setFormOpen(false));

  const slow = useSlowHint(loading);

  useEffect(() => {
    const controller = new AbortController();
    listMenuItems(controller.signal)
      .then((list) => setItems([...list].sort(byCategoryThenName)))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof ApiError ? error.message : 'The menu could not be loaded.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadCount]);

  function reload() {
    setLoading(true);
    setLoadError('');
    setReloadCount((n) => n + 1);
  }

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const categories = useMemo(() => [...new Set((items ?? []).map((item) => item.category))].sort(), [items]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (items ?? []).filter(
      (item) =>
        (category === ALL || item.category === category) &&
        (!needle ||
          item.name.toLowerCase().includes(needle) ||
          item.category.toLowerCase().includes(needle) ||
          (item.description ?? '').toLowerCase().includes(needle))
    );
  }, [items, query, category]);

  /**
   * Runs a write; a rejected key signs the admin out instead of showing an error.
   * @template T
   * @param {() => Promise<T>} write
   * @returns {Promise<T>}
   */
  async function guarded(write) {
    try {
      return await write();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSignOut(SIGNED_OUT_NOTICE);
      throw error;
    }
  }

  /** @param {AdminMenuItem | null} item */
  function openForm(item) {
    setEditing(item);
    setFormSession((n) => n + 1);
    setFormOpen(true);
  }

  /** @param {MenuItemInput} input */
  async function save(input) {
    if (editing) {
      const saved = await guarded(() => updateMenuItem(editing.id, input));
      setItems((list) => (list ?? []).map((item) => (item.id === saved.id ? saved : item)).sort(byCategoryThenName));
      setToast(`Saved changes to “${saved.name}”.`);
    } else {
      const saved = await guarded(() => createMenuItem(input));
      setItems((list) => [...(list ?? []), saved].sort(byCategoryThenName));
      setToast(`Added “${saved.name}” to the menu.`);
    }
    setFormOpen(false);
  }

  /** @param {AdminMenuItem} item */
  async function remove(item) {
    try {
      await guarded(() => deleteMenuItem(item.id));
    } catch (error) {
      // Already gone: the goal is met, so just tidy up the list.
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }
    setItems((list) => (list ?? []).filter((entry) => entry.id !== item.id));
    setDeleting(null);
    setToast(`Deleted “${item.name}”.`);
  }

  const total = items?.length ?? 0;
  const filtered = query.trim() !== '' || category !== ALL;

  return (
    <div className="min-h-dvh bg-ivory">
      <header className="sticky top-0 z-40 border-b border-secondary-200/60 bg-white/90 shadow-nav backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <OptimizedImage
            image={LOGO}
            alt=""
            sizes="40px"
            priority
            className="h-10 w-10 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg font-semibold leading-tight text-ink-900">Maydarwe admin</p>
            <p className="truncate text-xs text-ink-500">Signed in as {session.username}</p>
          </div>
          <a
            href="/menu"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-50 sm:inline-flex"
          >
            View site
            <ExternalLink aria-hidden="true" className="h-4 w-4" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <Button variant="outline" size="sm" className="!min-h-10" onClick={() => onSignOut()}>
            <LogOut aria-hidden="true" className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:pt-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold text-ink-900 sm:text-4xl">Menu items</h1>
            <p className="mt-1 text-ink-600" aria-live="polite">
              {items === null
                ? 'Loading the menu…'
                : filtered
                  ? `Showing ${visible.length} of ${total} ${total === 1 ? 'item' : 'items'}`
                  : `${total} ${total === 1 ? 'item' : 'items'} on the menu`}
            </p>
          </div>
          <div className="flex gap-2.5">
            <Button
              variant="outline"
              onClick={reload}
              disabled={loading}
              aria-label="Refresh the list"
              className="!px-4"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button onClick={() => openForm(null)} className="flex-1 sm:flex-none">
              <Plus aria-hidden="true" className="h-5 w-5" />
              Add menu item
            </Button>
          </div>
        </div>

        {items !== null && total > 0 ? (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <label htmlFor={`${id}-search`} className="sr-only">
                Search menu items
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 mt-[3px] h-5 w-5 -translate-y-1/2 text-ink-400"
              />
              <input
                id={`${id}-search`}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name, category or description"
                className={`${inputClass()} pl-11`}
              />
            </div>
            <div className="sm:w-60">
              <label htmlFor={`${id}-category`} className="sr-only">
                Category
              </label>
              <select
                id={`${id}-category`}
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={inputClass()}
              >
                <option value={ALL}>All categories</option>
                {categories.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        <div className="mt-8">
          {loadError ? (
            <div
              role="alert"
              className="rounded-3xl bg-white p-8 text-center shadow-card ring-1 ring-inset ring-primary-100"
            >
              <TriangleAlert aria-hidden="true" className="mx-auto h-8 w-8 text-primary-600" />
              <h2 className="mt-3 font-display text-xl font-semibold text-ink-900">The menu couldn’t be loaded</h2>
              <p className="mx-auto mt-2 max-w-md text-ink-600">{loadError}</p>
              <Button className="mt-6" onClick={reload} disabled={loading}>
                {loading ? <Spinner /> : <RefreshCw aria-hidden="true" className="h-4 w-4" />}
                Try again
              </Button>
            </div>
          ) : items === null ? (
            <>
              {slow ? (
                <p role="status" className="mb-5 flex items-center gap-2 text-sm text-ink-600">
                  <Spinner className="h-4 w-4" />
                  The server is waking up. This can take up to a minute the first time.
                </p>
              ) : null}
              <LoadingCards />
            </>
          ) : total === 0 ? (
            <div className="bg-sunny rounded-3xl p-10 text-center ring-1 ring-inset ring-secondary-200">
              <UtensilsCrossed aria-hidden="true" className="mx-auto h-10 w-10 text-secondary-600" />
              <h2 className="mt-4 font-display text-2xl font-semibold text-ink-900">No menu items yet</h2>
              <p className="mx-auto mt-2 max-w-sm text-ink-600">Add your first dish and it will show up here.</p>
              <Button className="mt-6" onClick={() => openForm(null)}>
                <Plus aria-hidden="true" className="h-5 w-5" />
                Add the first item
              </Button>
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-3xl bg-white p-10 text-center ring-1 ring-inset ring-ink-100">
              <h2 className="font-display text-xl font-semibold text-ink-900">No items match</h2>
              <p className="mt-2 text-ink-600">Try a different search or category.</p>
              <Button
                variant="outline"
                className="mt-5"
                onClick={() => {
                  setQuery('');
                  setCategory(ALL);
                }}
              >
                Clear filters
              </Button>
            </div>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((item) => (
                <li key={item.id}>
                  <MenuItemCard item={item} onEdit={() => openForm(item)} onDelete={() => setDeleting(item)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>

      <Sheet
        open={formOpen}
        onClose={() => formCloseRef.current()}
        labelledBy={`${id}-form-title`}
        className={`sm:max-w-xl ${formOpen ? '' : 'shadow-none'}`}
      >
        {formSession > 0 ? (
          <MenuItemForm
            key={formSession}
            item={editing}
            categories={categories}
            onSubmit={save}
            onClose={() => setFormOpen(false)}
            closeRef={formCloseRef}
            titleId={`${id}-form-title`}
          />
        ) : null}
      </Sheet>

      <ConfirmDelete item={deleting} onConfirm={remove} onClose={() => setDeleting(null)} />

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-5 z-[80] flex justify-center px-4">
        {toast ? (
          <p className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-ink-950 px-5 py-3 text-sm font-medium text-white shadow-lift">
            <CircleCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-butter" />
            {toast}
          </p>
        ) : null}
      </div>
    </div>
  );
}
