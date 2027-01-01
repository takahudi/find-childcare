import { expect, test, type Page } from '@playwright/test';
import data from '../src/data/facilities.json' with { type: 'json' };

const facilityId = data.facilities[0].id;
const home = JSON.stringify({ lat: 34.6937, lng: 135.5023, label: '自宅' });
const stored = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      Object.entries(localStorage).filter(([key]) => key.startsWith('find-daycare:') || key.startsWith('find-childcare:')),
    ),
  );
// 再読み込みで旧キーを入れ直さないよう、アプリを読み込まない URL で一度だけ書き込む。
const seed = async (page: Page, entries: Record<string, string>) => {
  await page.goto('/robots.txt');
  await page.evaluate((values) => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, entries);
};

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
});

test('旧キーのテーマ・自宅・候補を引き継ぎ、解除後は復活しない', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page, {
    'find-daycare:theme': 'dark',
    'find-daycare:home': home,
    'find-daycare:shortlist': JSON.stringify([facilityId]),
  });
  await page.goto('/osaka/');
  const root = page.locator(':root');
  const clearHome = page.getByRole('banner').getByRole('button', { name: '解除', exact: true });
  const star = page
    .locator(`article[data-facility-id="${facilityId}"]`)
    .getByRole('button', { name: /^.+を候補(に追加|から外す)$/ });
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(clearHome).toBeVisible();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() => stored(page))
    .toEqual({
      'find-childcare:theme': 'dark',
      'find-childcare:home': home,
      'find-childcare:shortlist': JSON.stringify([facilityId]),
    });

  await clearHome.click();
  await star.click();
  await expect.poll(() => stored(page)).toEqual({ 'find-childcare:theme': 'dark' });
  await page.reload();
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await expect(clearHome).toHaveCount(0);
});

test('区ページだけを開いても旧キーのテーマを引き継ぐ', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await seed(page, { 'find-daycare:theme': 'dark' });
  await page.goto('/osaka/kita/');
  await expect(page.locator(':root')).toHaveAttribute('data-theme', 'dark');
  expect(await stored(page)).toEqual({ 'find-childcare:theme': 'dark' });
});
