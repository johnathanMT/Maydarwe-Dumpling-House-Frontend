import { useId, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import Button from '../ui/Button';
import Sheet from '../ui/Sheet';
import Spinner from './Spinner';
import { ApiError } from '../../lib/adminApi';

/** @import { AdminMenuItem } from '../../lib/adminApi' */

/**
 * "Are you sure?" before deleting a menu item. Stays open, showing the error, if the delete fails.
 * @param {object} props
 * @param {AdminMenuItem | null} props.item The item to delete; null when closed.
 * @param {(item: AdminMenuItem) => Promise<void>} props.onConfirm Throws ApiError on failure.
 * @param {() => void} props.onClose
 */
export default function ConfirmDelete({ item, onConfirm, onClose }) {
  const id = useId();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  // Keep showing the last item's name while the sheet slides closed.
  const [shown, setShown] = useState(item);
  if (item && item !== shown) {
    setShown(item);
    setError('');
  }

  function close() {
    if (!deleting) onClose();
  }

  async function confirm() {
    if (!item) return;
    setDeleting(true);
    setError('');
    try {
      await onConfirm(item);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Sheet open={item !== null} onClose={close} variant="sheet" labelledBy={`${id}-title`} describedBy={`${id}-body`}>
      <div className="p-6 sm:p-7">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-primary-50 text-primary-700">
          <TriangleAlert aria-hidden="true" className="h-6 w-6" />
        </div>
        <h2 id={`${id}-title`} className="mt-4 font-display text-2xl font-semibold text-ink-900">
          Delete “{shown?.name}”?
        </h2>
        <p id={`${id}-body`} className="mt-2 text-ink-600">
          It will be removed from the menu straight away. This can’t be undone.
        </p>
        {error ? (
          <p role="alert" className="mt-4 text-sm font-medium text-primary-700">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={close} disabled={deleting}>
            Keep it
          </Button>
          <Button onClick={confirm} disabled={deleting}>
            {deleting ? (
              <>
                <Spinner />
                Deleting…
              </>
            ) : (
              'Delete item'
            )}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
