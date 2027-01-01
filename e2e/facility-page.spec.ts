import { expect, test } from '@playwright/test';
import { expectPinProbe, expectSelectedPinCount, mapAxe, mapContrastSummary, viewToggle } from './map.ts';
import { expectOgImage } from './og-image.ts';
import data from '../src/data/facilities.json' with { type: 'json' };

const kita = data.wards.find((w) => w.id === 'kita')!;
const sample = data.facilities.find((f) => f.ward === 'kita' && f.facilityType === 'nursery' && f.capacity?.byAge.length)!;
const kigyo = data.facilities.find((f) => f.ward === 'kita' && f.facilityType === 'kigyo')!;
const nonAscii = data.facilities.find((f) => !/^[a-z0-9-]+$/.test(f.id))!;

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
});

test('施設ページは JavaScript なしで詳細情報・noindex, follow・構造化データを返す', async ({ request }) => {
  const response = await request.get(`/osaka/facility/${sample.id}/`);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-security-policy']).toContain("default-src 'self'");
  const html = await response.text();
  expect(html).toContain(`<h1 id="facility-heading">${sample.name}の空き状況</h1>`);
  expect(html).toContain('<meta name="robots" content="noindex, follow" />');
  expect(html).toContain(`<link rel="canonical" href="https://find-childcare.app/osaka/facility/${sample.id}/" />`);
  expect(html).toContain('"@type":"BreadcrumbList"');
  expect(html).toContain('"@type":"ChildCare"');
  expect(html).toContain('近くの空きがある施設');
  expect(html).not.toContain('<!-- seo:');
  expect(html).toContain(`<meta property="og:url" content="https://find-childcare.app/osaka/facility/${sample.id}/" />`);
  await expectOgImage(request, html);
});

test('満員の年齢から同じ区の空き施設だけを開ける', async ({ page }) => {
  const full = data.facilities.find((f) => f.ward === 'kita' && f.vacancies[0] === 0)!;
  const count = data.facilities.filter((f) => f.ward === 'kita' && (f.vacancies[0] ?? 0) > 0).length;
  await page.goto(`/osaka/facility/${full.id}/`);
  await page.getByRole('link', { name: `0歳：${count}施設`, exact: true }).click();
  await expect(page).toHaveURL(/\/osaka\/\?ward=kita&age=0&open=1$/);
  await expect(page.getByRole('article')).toHaveCount(count);
});

test('区ページから施設ページへ移動し、詳細確認・地図アプリ起動までできる', async ({ page }) => {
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
  const firstCard = page.locator('article.facility').first();
  const facilityName = (await firstCard.getByRole('heading', { level: 3 }).textContent())!;
  await firstCard.getByRole('link', { name: '詳細を見る' }).click();

  await expect(page).toHaveURL(/\/osaka\/facility\/kita-/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${facilityName}の空き状況`);
  await expect(
    page.getByRole('navigation', { name: 'パンくずリスト' }).getByRole('link', { name: facilityName }),
  ).toHaveAttribute('aria-current', 'page');

  const results = await mapAxe(page);
  expect(results.flatMap((result) => result.violations)).toEqual([]);
  expect(mapContrastSummary(results).filter((item) => !item.target.join(' ').includes('.na'))).toEqual([]);

  await page.getByRole('link', { name: /地図でこの施設を見る/ }).click();
  await expect(page).toHaveURL(/\/osaka\/\?ward=kita&facility=kita-/);
  await expect(page.locator('article[aria-current="true"]').getByRole('heading', { level: 2 })).toHaveText(facilityName);
  expect(cspViolations).toEqual([]);
});

test('モバイルのダークモードでも施設ページを横スクロールなく表示し、アクセシビリティ違反がない', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('find-childcare:theme', 'dark'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/osaka/facility/${sample.id}/`);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const results = await mapAxe(page);
  expect(results.flatMap((result) => result.violations)).toEqual([]);
  expect(mapContrastSummary(results).filter((item) => !item.target.join(' ').includes('.na'))).toEqual([]);
});

test('末尾のスラッシュがない施設URLと非ASCIIの施設IDも正しく表示できる', async ({ page }) => {
  await page.goto(`/osaka/facility/${sample.id}`);
  await expect(page).toHaveURL(new RegExp(`/osaka/facility/${sample.id}/$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${sample.name}の空き状況`);

  const encoded = encodeURIComponent(nonAscii.id);
  await page.goto(`/osaka/facility/${encoded}/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${nonAscii.name}の空き状況`);
});

test('モバイルで施設ページの「地図でこの施設を見る」を押すと地図タブでその施設の詳細を開く', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/osaka/facility/${sample.id}/`);
  await page.getByRole('link', { name: /地図でこの施設を見る/ }).click();

  await expect(page).toHaveURL(new RegExp(`/osaka/\\?ward=kita&facility=${sample.id}$`));
  await expect(viewToggle(page).getByRole('button', { name: '地図', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(viewToggle(page).getByRole('button', { name: 'リスト', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expectPinProbe(page);
  await expect(page.locator('[aria-busy]:has(> .maplibregl-map)')).toHaveAttribute('aria-busy', 'false');
  await expectSelectedPinCount(page, 1);
  await expect(page.getByRole('group', { name: '施設の詳細' })).toContainText(sample.name);

  await viewToggle(page).getByRole('button', { name: 'リスト', exact: true }).click();
  await expect(page.getByRole('region', { name: '地図で選択中の施設', exact: true })).toContainText(sample.name);
});

test('企業主導型保育事業所の施設ページは入所日後でも期限切れ警告を出さない', async ({ page }) => {
  const afterAdmission = Date.parse(`${kita.admissionDate}T00:00:00+09:00`) + 86_400_000;
  await page.clock.install({ time: afterAdmission });
  await page.goto(`/osaka/facility/${kigyo.id}/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${kigyo.name}の空き状況`);
  await expect(page.getByRole('note')).toHaveCount(0);
});
