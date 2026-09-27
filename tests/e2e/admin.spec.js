import { expect, test } from './fixtures.js';

/**
 * /admin menu manager, against an in-memory stand-in for the backend's
 * /api/menu-items (same status codes, X-Admin-Key rule and JSON shape).
 * Runs on the production build, so the CSP must allow the API origin too.
 */

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../../src/lib/adminApi.js').AdminMenuItem} AdminMenuItem */

const API = 'https://maydarwe3dbackend.onrender.com';
const KEY = 'test-admin-key';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key',
};

/** @returns {AdminMenuItem} */
const seedItem = () => ({
  id: 1,
  name: 'Pork Dumplings',
  category: 'Dumplings',
  price: 5000,
  description: 'Juicy and hand-folded.',
  taste: { sweet: 1, sour: 0, salty: 3, spicy: 0 },
  sizes: [{ name: 'Large', price: 9000 }],
  imageUrl: null,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
});

/**
 * Serves /api/menu-items from `items`, recording every write.
 * @param {Page} page
 * @param {{ items?: AdminMenuItem[] }} [options]
 */
async function fakeBackend(page, { items = [seedItem()] } = {}) {
  /** @type {{ method: string, path: string, key: string | undefined, body: any }[]} */
  const writes = [];
  let nextId = 100;

  // Registered after the fixture's catch-all route, so it takes precedence for the API.
  await page.route(`${API}/**`, async (route) => {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname;
    /** @type {(status: number, body?: unknown) => Promise<void>} */
    const reply = (status, body) =>
      route.fulfill({
        status,
        headers: CORS,
        contentType: 'application/json',
        body: body === undefined ? '' : JSON.stringify(body),
      });

    if (method === 'OPTIONS') return reply(204);
    if (method === 'GET' && path === '/api/menu-items') return reply(200, items);

    const key = request.headers()['x-admin-key'];
    writes.push({ method, path, key, body: request.postDataJSON() });
    if (key !== KEY) return reply(401, { title: 'Missing or invalid X-Admin-Key header', status: 401 });

    const id = Number(path.split('/').pop());
    const index = items.findIndex((item) => item.id === id);
    const now = new Date().toISOString();
    if (method === 'POST') {
      const created = { ...request.postDataJSON(), id: nextId++, createdAt: now, updatedAt: now };
      items.push(created);
      return reply(201, created);
    }
    if (index === -1) return reply(404, { title: 'Not Found', status: 404 });
    if (method === 'PUT') {
      items[index] = { ...items[index], ...request.postDataJSON(), updatedAt: now };
      return reply(200, items[index]);
    }
    items.splice(index, 1);
    return reply(204);
  });

  return { writes, items };
}

/** @param {Page} page */
async function signIn(page, key = KEY) {
  await page.getByLabel('Admin key').fill(key);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('a wrong key is refused; the right one opens the dashboard and is kept for the tab only', async ({ page }) => {
  await fakeBackend(page);
  await page.goto('/admin');

  await expect(page.getByRole('heading', { level: 1, name: 'Menu admin' })).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);

  await signIn(page, 'nope');
  await expect(page.getByRole('alert')).toContainText("That key isn't right");

  await signIn(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Menu items' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pork Dumplings' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('maydarwe-admin-key'))).toBe(KEY);
  expect(await page.evaluate(() => localStorage.getItem('maydarwe-admin-key'))).toBeNull();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Menu items' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Admin key')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('maydarwe-admin-key'))).toBeNull();
});

test('add, edit and delete send the admin key and update the list', async ({ page }) => {
  const backend = await fakeBackend(page);
  await page.goto('/admin');
  await signIn(page);

  // Add
  await page.getByRole('button', { name: 'Add menu item' }).click();
  const form = page.getByRole('dialog', { name: 'Add a menu item' });
  await form.getByRole('button', { name: 'Add to menu' }).click();
  await expect(form.getByText('Enter the dish name.')).toBeVisible();

  await form.getByLabel('Name', { exact: true }).fill('Shan Noodles');
  await form.getByLabel('Category').fill('Noodles');
  await form.getByLabel('Price (Ks)', { exact: true }).fill('6,500');
  await form.getByLabel('Spicy 4 of 5').check({ force: true });
  await form.getByRole('button', { name: 'Add a size' }).click();
  await form.getByLabel('Size 1 name').fill('Large');
  await form.getByLabel('Size 1 Price (Ks)').fill('8000');
  await form.getByRole('button', { name: 'Add to menu' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Added “Shan Noodles”' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Shan Noodles' })).toBeVisible();
  const created = backend.writes.find((write) => write.method === 'POST');
  expect(created?.key).toBe(KEY);
  expect(created?.body).toEqual({
    name: 'Shan Noodles',
    nameMy: null,
    category: 'Noodles',
    price: 6500,
    description: null,
    descriptionMy: null,
    taste: { sweet: 0, sour: 0, salty: 0, spicy: 4 },
    sizes: [{ name: 'Large', price: 8000 }],
    imageUrl: null,
  });

  // Edit
  await page.getByRole('button', { name: 'Edit Pork Dumplings' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Pork Dumplings' });
  await expect(edit.getByLabel('Name', { exact: true })).toHaveValue('Pork Dumplings');
  await edit.getByLabel('Price (Ks)', { exact: true }).fill('5500');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Ks 5,500', { exact: true })).toBeVisible();
  expect(backend.writes.find((write) => write.method === 'PUT')?.path).toBe('/api/menu-items/1');

  // Delete
  await page.getByRole('button', { name: 'Delete Pork Dumplings' }).click();
  await page.getByRole('button', { name: 'Delete item' }).click();
  await expect(page.getByRole('heading', { name: 'Pork Dumplings' })).toHaveCount(0);
  expect(backend.items.map((item) => item.name)).toEqual(['Shan Noodles']);
});

test('a key that stops working signs the admin out with an explanation', async ({ page }) => {
  await fakeBackend(page);
  await page.addInitScript(() => sessionStorage.setItem('maydarwe-admin-key', 'revoked-key'));
  await page.goto('/admin');

  await page.getByRole('button', { name: 'Delete Pork Dumplings' }).click();
  await page.getByRole('button', { name: 'Delete item' }).click();
  await expect(page.getByText('Your admin key is no longer accepted')).toBeVisible();
  await expect(page.getByLabel('Admin key')).toBeVisible();
});

test('a backend outage shows a friendly error with a retry', async ({ page }) => {
  await page.route(`${API}/**`, (route) =>
    route.fulfill({ status: 500, headers: CORS, contentType: 'application/json', body: '{}' })
  );
  await page.addInitScript(() => sessionStorage.setItem('maydarwe-admin-key', 'any'));
  await page.goto('/admin');

  await expect(page.getByRole('heading', { name: 'The menu couldn’t be loaded' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
