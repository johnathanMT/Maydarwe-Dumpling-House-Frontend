import { ADMIN_PATH, expect, test } from './fixtures.js';

/**
 * The admin page at its secret path, against an in-memory stand-in for the backend
 * (/api/admin/auth/* and /api/menu-items: same status codes, CSRF rule and JSON shape).
 * Runs on the production build, so the CSP must allow everything it does.
 */

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../../src/lib/adminApi.js').AdminMenuItem} AdminMenuItem */

if (!ADMIN_PATH) {
  throw new Error('Set MAYDARWE_ADMIN_PATH for both the build and the tests (npm run verify does this).');
}

const USER = 'owner';
const PASSWORD = 'correct horse battery staple';
const CODE = '123456';
const CSRF = 'csrf-token-from-server';

/** @returns {AdminMenuItem} */
const seedItem = () => ({
  id: 1,
  name: 'Pork Dumplings',
  nameMy: null,
  category: 'Dumplings',
  price: 5000,
  description: 'Juicy and hand-folded.',
  descriptionMy: null,
  taste: { sweet: 1, sour: 0, salty: 3, spicy: 0 },
  sizes: [{ name: 'Large', price: 9000 }],
  imageUrl: null,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
});

/**
 * @param {Page} page
 * @param {{ codeRequired?: boolean, signedIn?: boolean, lockAfter?: number }} [options]
 */
async function fakeBackend(page, { codeRequired = true, signedIn = false, lockAfter = 99 } = {}) {
  const state = {
    signedIn,
    failures: 0,
    items: [seedItem()],
    /** @type {{ method: string, path: string, csrf: string | undefined, body: any }[]} */
    writes: [],
    logouts: 0,
  };
  let nextId = 100;
  const session = {
    username: USER,
    csrfToken: CSRF,
    expiresAt: '2099-01-01T00:00:00Z',
    absoluteExpiresAt: '2099-01-01T00:00:00Z',
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname;
    /** @type {(status: number, body?: unknown, headers?: Record<string, string>) => Promise<void>} */
    const reply = (status, body, headers = {}) =>
      route.fulfill({
        status,
        headers,
        contentType: 'application/json',
        body: body === undefined ? '' : JSON.stringify(body),
      });

    if (path === '/api/admin/auth/options') return reply(200, { codeRequired });
    if (path === '/api/admin/auth/session') return state.signedIn ? reply(200, session) : reply(401, { status: 401 });
    if (path === '/api/admin/auth/login') {
      if (state.failures >= lockAfter) return reply(429, { status: 429 }, { 'Retry-After': '300' });
      const body = request.postDataJSON();
      if (body.username === USER && body.password === PASSWORD && (!codeRequired || body.code === CODE)) {
        state.signedIn = true;
        state.failures = 0;
        return reply(200, session);
      }
      state.failures += 1;
      return state.failures >= lockAfter
        ? reply(429, { status: 429 }, { 'Retry-After': '300' })
        : reply(401, { status: 401 });
    }
    if (path === '/api/admin/auth/logout') {
      state.logouts += 1;
      state.signedIn = false;
      return reply(204);
    }
    if (method === 'GET' && path === '/api/menu-items') return reply(200, state.items);

    const csrf = request.headers()['x-csrf-token'];
    state.writes.push({ method, path, csrf, body: request.postDataJSON() });
    if (!state.signedIn) return reply(401, { status: 401 });
    if (csrf !== CSRF) return reply(403, { status: 403 });

    const id = Number(path.split('/').pop());
    const index = state.items.findIndex((item) => item.id === id);
    const now = new Date().toISOString();
    if (method === 'POST') {
      const created = { ...request.postDataJSON(), id: nextId++, createdAt: now, updatedAt: now };
      state.items.push(created);
      return reply(201, created);
    }
    if (index === -1) return reply(404, { status: 404 });
    if (method === 'PUT') {
      state.items[index] = { ...state.items[index], ...request.postDataJSON(), updatedAt: now };
      return reply(200, state.items[index]);
    }
    state.items.splice(index, 1);
    return reply(204);
  });

  return state;
}

/**
 * @param {Page} page
 * @param {{ password?: string, code?: string }} [overrides]
 */
async function signIn(page, { password = PASSWORD, code = CODE } = {}) {
  await page.getByLabel('User name').fill(USER);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const codeField = page.getByLabel('Authenticator code');
  if (await codeField.count()) await codeField.fill(code);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('the old /admin address is just a 404; the secret path shows the sign-in', async ({ page }) => {
  await fakeBackend(page);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1, name: "We couldn't find that page" })).toBeVisible();

  await page.goto(ADMIN_PATH);
  await expect(page.getByRole('heading', { level: 1, name: 'Menu admin' })).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
});

test('wrong details are refused, repeated failures lock sign-in, nothing is stored in the browser', async ({
  page,
}) => {
  await fakeBackend(page, { lockAfter: 3 });
  await page.goto(ADMIN_PATH);

  await signIn(page, { password: 'nope' });
  await expect(page.getByRole('alert')).toContainText('The user name, password or code is not correct.');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');

  await signIn(page, { password: 'nope' });
  await signIn(page, { password: 'nope' });
  await expect(page.getByRole('alert')).toContainText('Sign-in is locked for 5 minutes');

  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toContain(PASSWORD);
  expect(stored).not.toContain(CSRF);
});

test('signing in opens the dashboard; the session survives a reload; signing out ends it', async ({ page }) => {
  const backend = await fakeBackend(page);
  await page.goto(ADMIN_PATH);

  await signIn(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Menu items' })).toBeVisible();
  await expect(page.getByText(`Signed in as ${USER}`)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pork Dumplings' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Menu items' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('User name')).toBeVisible();
  await expect.poll(() => backend.logouts).toBe(1);
});

test('add, edit and delete send the CSRF token and update the list', async ({ page }) => {
  const backend = await fakeBackend(page, { signedIn: true });
  await page.goto(ADMIN_PATH);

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
  expect(created?.csrf).toBe(CSRF);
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
  expect(backend.writes.every((write) => write.csrf === CSRF)).toBe(true);
});

test('a session that ends on the server sends the admin back to sign-in with an explanation', async ({ page }) => {
  const backend = await fakeBackend(page, { signedIn: true });
  await page.goto(ADMIN_PATH);
  await expect(page.getByRole('heading', { name: 'Pork Dumplings' })).toBeVisible();

  backend.signedIn = false;
  await page.getByRole('button', { name: 'Delete Pork Dumplings' }).click();
  await page.getByRole('button', { name: 'Delete item' }).click();
  await expect(page.getByText('Your session has ended. Please sign in again.')).toBeVisible();
  await expect(page.getByLabel('User name')).toBeVisible();
});

test('a backend outage shows a friendly error with a retry', async ({ page }) => {
  const session = { username: USER, csrfToken: CSRF, expiresAt: '', absoluteExpiresAt: '' };
  await page.route('**/api/**', (route) =>
    route.request().url().endsWith('/api/admin/auth/session')
      ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session) })
      : route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
  );
  await page.goto(ADMIN_PATH);

  await expect(page.getByRole('heading', { name: 'The menu couldn’t be loaded' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
