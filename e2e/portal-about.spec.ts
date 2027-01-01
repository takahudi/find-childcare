import { expect, test, type Page } from '@playwright/test';
import { mapAxe, mapContrastSummary } from './map.ts';
import { expectOgImage } from './og-image.ts';
import data from '../src/data/facilities.json' with { type: 'json' };

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
});

function collectCspViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('CSP violation:')) violations.push(message.text());
  });
  void page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP violation: ${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  return violations;
}

async function expectAccessible(page: Page) {
  const results = await mapAxe(page, []);
  expect(results.flatMap((result) => result.violations)).toEqual([]);
  expect(mapContrastSummary(results)).toEqual([]);
}

test('トップ（ポータル）ページは JavaScript なしで主要リンクと構造化データを返す', async ({ request }) => {
  const response = await request.get('/');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
  const html = await response.text();
  expect(html).toContain('<h1 id="portal-heading">保育園 空き状況マップ</h1>');
  expect(html).toContain('<link rel="canonical" href="https://find-childcare.app/" />');
  expect(html).toContain('<meta property="og:url" content="https://find-childcare.app/" />');
  expect(html).toContain('"@type":"WebSite"');
  expect(html).toContain('認可保育施設<span>');
  expect(html).toContain('企業主導型保育事業所（地域枠）は区ごとに公表時点が異なる場合があります。');
  expect(html).toContain('data-admission-date="');
  expect(html).toContain('href="/osaka/"');
  expect(html).toContain('href="/osaka/guide/"');
  expect(html).toContain('href="/ai/"');
  expect(html).toContain('href="/about/"');
  for (const ward of data.wards) expect(html).toContain(`<a href="/osaka/${ward.id}/">${ward.name}</a>`);
  expect(html).not.toContain('<!-- seo:');
  await expectOgImage(request, html);
});

test('トップ（ポータル）ページはライト・ダークの両方でアクセシビリティ違反がなく大阪市アプリへ進める', async ({ page }) => {
  const cspViolations = collectCspViolations(page);
  const admissionDates = data.wards.map((w) => w.admissionDate).sort();
  const beforeAdmission = Date.parse(`${admissionDates[0]}T00:00:00+09:00`) - 60_000;
  const atAdmission = Date.parse(`${admissionDates.at(-1)}T00:00:00+09:00`);
  await page.clock.install({ time: beforeAdmission });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page).toHaveTitle(/^保育園 空き状況マップ｜/);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.expiry')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expectAccessible(page);

  await page.clock.setFixedTime(atAdmission);
  await page.goto('/');
  await expect(page.locator('.expiry')).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('link', { name: /大阪市の空き状況マップを開く/ }).click();
  await expect(page).toHaveURL(/\/osaka\/$/);
  await expect(page.getByRole('region', { name: '施設一覧' }).getByRole('article').first()).toBeVisible();

  await page.addInitScript(() => localStorage.setItem('find-childcare:theme', 'dark'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.expiry')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expectAccessible(page);
  expect(cspViolations).toEqual([]);
});

test('/about/ は JavaScript なしで canonical・AboutPage 構造化データ・出典と検証情報を返す', async ({ request }) => {
  const response = await request.get('/about/');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
  const html = await response.text();
  expect(html).toContain('<h1 id="about-heading">このサイトについて</h1>');
  expect(html).toContain('<link rel="canonical" href="https://find-childcare.app/about/" />');
  expect(html).toContain('<meta property="og:url" content="https://find-childcare.app/about/" />');
  expect(html).toContain('"@type":"BreadcrumbList"');
  expect(html).toContain('"@type":"AboutPage"');
  expect(html).toContain('https://github.com/takahudi/find-childcare');
  expect(html).not.toContain('<!-- seo:');
  await expectOgImage(request, html);
});

test('/about/ はライト・ダークの両方でアクセシビリティ違反がなく、末尾スラッシュなしから転送する', async ({ page }) => {
  const cspViolations = collectCspViolations(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/about');
  await expect(page).toHaveURL(/\/about\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('このサイトについて');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expectAccessible(page);

  await page.addInitScript(() => localStorage.setItem('find-childcare:theme', 'dark'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/about/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expectAccessible(page);
  expect(cspViolations).toEqual([]);
});

test('robots.txt はクエリ付き URL のクロールを抑止し、新ドメインのサイトマップを示す', async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(text).toContain('Disallow: /*?*');
  expect(text).toContain('Sitemap: https://find-childcare.app/sitemap.xml');
});
