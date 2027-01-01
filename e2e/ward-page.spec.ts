import { expect, test } from '@playwright/test';
import { expectFacilityPinCount, expectPinProbe, expectSelectedPinCount, mapAxe, mapContrastSummary, viewToggle } from './map.ts';
import { expectOgImage } from './og-image.ts';
import data from '../src/data/facilities.json' with { type: 'json' };

const kita = data.wards.find((w) => w.id === 'kita')!;
const kitaCount = data.facilities.filter((f) => f.ward === 'kita').length;

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
});

test('区ページは JavaScript なしで施設一覧と構造化データを返す', async ({ request }) => {
  const response = await request.get('/osaka/kita/');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
  const html = await response.text();
  expect(html).toContain(`<h1 id="ward-heading">大阪市北区の保育園 空き状況</h1>`);
  expect(html).toContain('<link rel="canonical" href="https://find-childcare.app/osaka/kita/" />');
  expect(html.match(/<article class="facility /g)).toHaveLength(kitaCount);
  expect(html).toContain('"@type":"ItemList"');
  expect(html).not.toContain('<!-- seo:');
  expect(html).toContain('<meta property="og:url" content="https://find-childcare.app/osaka/kita/" />');
  await expectOgImage(request, html);
});

test('区ページを表示し、地図アプリをその区に絞って開ける', async ({ page }) => {
  const cspViolations: string[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('CSP violation:')) cspViolations.push(message.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP violation: ${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  await page.goto('/osaka/kita/');
  await expect(page).toHaveTitle(/^大阪市北区の保育園 空き状況（\d{4}年\d{1,2}月入所）｜\d+施設$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('大阪市北区の保育園 空き状況');
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(kitaCount);
  await expect(page.getByRole('navigation', { name: 'パンくずリスト' }).getByRole('link', { name: '北区' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // 入所日を過ぎているかはブラウザの日時で判定する
  const expired = Date.now() >= Date.parse(`${kita.admissionDate}T00:00:00+09:00`);
  await expect(page.getByRole('note')).toHaveCount(expired ? 1 : 0);

  const results = await mapAxe(page);
  expect(results.flatMap((result) => result.violations)).toEqual([]);
  // 「受入れ対象外」の斜線（グラデーション）は axe が背景色を判定できない。アプリと同じ配色で、コントラストは src/app/theme.test.ts で検証している
  expect(mapContrastSummary(results).filter((item) => !item.target.join(' ').includes('.na'))).toEqual([]);

  await page.getByRole('link', { name: /^地図で北区の施設を探す/ }).click();
  await expect(page).toHaveURL(/\/osaka\/\?ward=kita$/);
  const cards = page.getByRole('region', { name: '施設一覧' }).getByRole('article');
  await expect(cards.first()).toBeVisible();
  await expect(cards).toHaveCount(kitaCount);
  expect(cspViolations).toEqual([]);
});

test('区ページの「地図で見る」は施設を選んだ状態でアプリを開く', async ({ page }) => {
  await page.goto('/osaka/kita/');
  const article = page.locator('article.facility').first();
  const name = await article.getByRole('heading', { level: 3 }).textContent();
  await article.getByRole('link', { name: '地図で見る' }).click();
  await expect(page).toHaveURL(/\/osaka\/\?ward=kita&facility=kita-/);
  await expect(page.locator('article[aria-current="true"]').getByRole('heading', { level: 2 })).toHaveText(name!);
});

test('モバイルで区ページの地図リンクを押すと地図タブで開く', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/osaka/kita/');
  const article = page.locator('article.facility').first();
  const name = (await article.getByRole('heading', { level: 3 }).textContent())!;
  await article.getByRole('link', { name: '地図で見る' }).click();

  await expect(page).toHaveURL(/\/osaka\/\?ward=kita&facility=kita-/);
  await expect(viewToggle(page).getByRole('button', { name: '地図', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expectPinProbe(page);
  await expect(page.locator('[aria-busy]:has(> .maplibregl-map)')).toHaveAttribute('aria-busy', 'false');
  await expectSelectedPinCount(page, 1);
  await expect(page.getByRole('group', { name: '施設の詳細' })).toContainText(name);

  await page.goto('/osaka/kita/');
  await page.getByRole('link', { name: /^地図で北区の施設を探す/ }).click();
  await expect(page).toHaveURL(/\/osaka\/\?ward=kita$/);
  await expect(viewToggle(page).getByRole('button', { name: '地図', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expectPinProbe(page);
  await expect(page.locator('[aria-busy]:has(> .maplibregl-map)')).toHaveAttribute('aria-busy', 'false');
  await expectFacilityPinCount(page, kitaCount);
});

test('モバイルのダークモードでも区ページを横スクロールなく表示し、アクセシビリティ違反がない', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('find-childcare:theme', 'dark'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/osaka/kita/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const results = await mapAxe(page);
  expect(results.flatMap((result) => result.violations)).toEqual([]);
  expect(mapContrastSummary(results).filter((item) => !item.target.join(' ').includes('.na'))).toEqual([]);
});

test('末尾のスラッシュがない区のURLは区ページへ転送する', async ({ page }) => {
  await page.goto('/osaka/kita');
  await expect(page).toHaveURL(/\/osaka\/kita\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('大阪市北区の保育園 空き状況');
});

test('大阪市ページとアプリのフッターから全区のページへたどれる', async ({ page, request }) => {
  const response = await page.goto('/osaka/');
  const html = await response!.text();
  expect(html).toContain('<meta property="og:url" content="https://find-childcare.app/osaka/" />');
  await expectOgImage(request, html);
  for (const ward of data.wards) expect(html).toContain(`<a href="/osaka/${ward.id}/">${ward.name}</a>`);

  const footerLinks = page.getByRole('navigation', { name: '区別の空き状況' }).getByRole('link');
  await expect(footerLinks).toHaveCount(data.wards.length);
  const kitaFacilities = data.facilities.filter((f) => f.ward === 'kita');
  const open = kitaFacilities.filter((f) => f.vacancies.some((v) => (v ?? 0) > 0)).length;
  await expect(page.getByRole('navigation', { name: '区別の空き状況' })).toContainText(
    `北区 ${kitaFacilities.length}施設（空きあり ${open}施設）`,
  );
  for (const href of await footerLinks.evaluateAll((links) => links.map((a) => a.getAttribute('href')))) {
    expect((await request.get(href!)).status(), href!).toBe(200);
  }
});

test('sitemap.xml はコアページと全24区の29 URLだけを載せ、施設ページは含めない', async ({ request }) => {
  const response = await request.get('/sitemap.xml');
  expect(response.status()).toBe(200);
  const locs = [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  expect(locs).toHaveLength(29);
  expect(locs).toEqual([
    'https://find-childcare.app/',
    'https://find-childcare.app/about/',
    'https://find-childcare.app/ai/',
    'https://find-childcare.app/osaka/',
    'https://find-childcare.app/osaka/guide/',
    ...data.wards.map((w) => `https://find-childcare.app/osaka/${w.id}/`),
  ]);
});
