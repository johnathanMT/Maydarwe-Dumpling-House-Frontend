import { MENU_ITEMS } from '../../src/data/menu.js';
import { cartButton, expect, test } from './fixtures.js';

/**
 * The public menu from the backend (src/lib/liveMenu.js): live dishes replace
 * the built-in ones, Burmese text is used when the site is in Burmese, the
 * last live menu is shown instantly on the next visit, and the cart follows.
 */

/** @typedef {import('@playwright/test').Page} Page */

const API = 'https://maydarwe3dbackend.onrender.com';
const CORS = { 'Access-Control-Allow-Origin': '*' };

const LIVE = [
  {
    id: 7,
    name: 'Pork Pan-Fried Dumpling',
    nameMy: 'ဝက်သားဖက်ထုပ်အိုးကပ်',
    category: 'Dumplings',
    price: 21000,
    description: 'Classic pork, seared until golden.',
    descriptionMy: null,
    taste: { sweet: 0, sour: 0, salty: 2, spicy: 0 },
    sizes: [],
    imageUrl: 'https://res.cloudinary.com/dhlhzmmtt/image/upload/v1790345036/IMG_7926_s3clwe.jpg',
  },
  {
    id: 42,
    name: 'Iced Lemon Tea',
    nameMy: 'သံပုရာရေခဲလက်ဖက်ရည်',
    category: 'Drinks',
    price: 2500,
    description: 'House-brewed, not too sweet.',
    descriptionMy: 'အိမ်လုပ်၊ သိပ်မချို။',
    taste: { sweet: 2, sour: 2, salty: 0, spicy: 0 },
    sizes: [],
    imageUrl: null,
  },
];

/**
 * @param {Page} page
 * @param {{ delayMs?: number }} [options]
 */
async function serveLiveMenu(page, { delayMs = 0 } = {}) {
  await page.route(`${API}/api/menu-items`, async (route) => {
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(LIVE) });
  });
}

/** Headings of the dishes on the page. @param {Page} page */
const dishHeadings = (page) => page.getByRole('main').getByRole('heading', { level: 3 });

test('the live menu replaces the built-in one, with its own categories and prices', async ({ page }) => {
  await serveLiveMenu(page);
  await page.goto('/menu');

  await expect(dishHeadings(page)).toHaveCount(LIVE.length);
  await expect(page.getByRole('heading', { level: 3, name: 'Iced Lemon Tea' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Drinks' })).toBeVisible();
  await expect(page.getByText('Ks 21,000')).toBeVisible();
  // A dish that is only in the built-in menu is gone.
  await expect(page.getByRole('heading', { level: 3, name: 'Shan Noodle' })).toHaveCount(0);
  // New categories get a filter button.
  await page.getByRole('button', { name: 'Drinks' }).click();
  await expect(dishHeadings(page)).toHaveCount(1);
});

test.describe('in Burmese', () => {
  test.use({ lang: 'my' });

  test('uses the Burmese name and description, falling back to English', async ({ page }) => {
    await serveLiveMenu(page);
    await page.goto('/menu');

    await expect(page.getByRole('heading', { level: 3, name: 'သံပုရာရေခဲလက်ဖက်ရည်' })).toBeVisible();
    await expect(page.getByText('အိမ်လုပ်၊ သိပ်မချို။')).toBeVisible();
    // No Burmese description for the pork dumpling: the English one is shown.
    await expect(page.getByText('Classic pork, seared until golden.')).toBeVisible();
  });
});

test('the next visit shows the last live menu straight away, even if the backend is down', async ({ page }) => {
  await serveLiveMenu(page);
  await page.goto('/menu');
  await expect(page.getByRole('heading', { level: 3, name: 'Iced Lemon Tea' })).toBeVisible();

  await page.unroute(`${API}/api/menu-items`);
  await page.reload();
  await expect(page.getByRole('heading', { level: 3, name: 'Iced Lemon Tea' })).toBeVisible();
  await expect(dishHeadings(page)).toHaveCount(LIVE.length);
});

test('a dish added from the built-in menu stays in the cart when the live menu arrives', async ({ page }) => {
  await serveLiveMenu(page, { delayMs: 2500 });
  await page.goto('/menu');

  // Still the built-in menu: add the pork dumplings before the backend answers.
  const builtinPork = MENU_ITEMS.find((item) => item.id === 'pork-pan-fried');
  await page
    .getByRole('main')
    .getByRole('button', { name: new RegExp(`^Add to cart\\s*: ${builtinPork?.name.en}$`) })
    .click();
  await expect(cartButton(page)).toContainText('1');

  // Live menu arrives: same dish (by name) with the live price; the cart keeps it.
  await expect(dishHeadings(page)).toHaveCount(LIVE.length);
  await cartButton(page).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText('Pork Pan-Fried Dumpling')).toBeVisible();
  await expect(drawer.getByText('Ks 21,000').first()).toBeVisible();
});

test('without the backend the built-in menu is shown', async ({ page }) => {
  await page.goto('/menu');
  const orderable = MENU_ITEMS.filter((item) => item.inStock);
  await expect(page.getByRole('main').getByRole('button', { name: /^Add to cart/ })).toHaveCount(orderable.length);
});
