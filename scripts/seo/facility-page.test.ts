import { readFileSync } from 'node:fs';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { DatasetSchema, type Dataset, type Facility } from '../../src/schema.ts';
import { facilityPath } from '../../src/lib/paths.ts';
import {
  facilityPageMeta,
  nearbyOpenFacilities,
  openAgeSummary,
  renderFacilityPageBody,
  renderFacilityPageHead,
} from './facility-page.ts';
import { ogImageMeta } from './og-image.ts';
import { admissionLabel } from './shared.ts';

const data = v.parse(DatasetSchema, JSON.parse(readFileSync('src/data/facilities.json', 'utf8')));
const wardById = new Map(data.wards.map((w) => [w.id, w]));
const kita = wardById.get('kita')!;
const base = data.facilities.find((f) => f.ward === 'kita' && f.facilityType === 'nursery' && f.capacity?.byAge.length)!;
const kigyo = data.facilities.find((f) => f.ward === 'kita' && f.facilityType === 'kigyo')!;
const ogImage = ogImageMeta(data);

function facility(overrides: Partial<Facility>): Facility {
  return { ...base, sharedVacancy: null, ...overrides };
}

function datasetWith(facilities: Facility[]): Dataset {
  return { ...data, facilities };
}

describe('施設ページ', () => {
  it('タイトル・説明・canonical に施設名・区名・入所月を入れる', () => {
    const meta = facilityPageMeta(base, kita);
    expect(meta.title).toBe(`${base.name}（大阪市北区）の空き状況（${admissionLabel(kita)}）｜大阪市の保育園 空き状況マップ`);
    expect(meta.description).toContain(`${kita.vacancyAsOf}・${kita.vacancyFor}`);
    expect(renderFacilityPageHead(base, kita, ogImage)).toContain(
      `<link rel="canonical" href="https://find-childcare.app/osaka/facility/${base.id}/" />`,
    );
  });

  it('既定の公開方針では canonical と OGP を保ったまま noindex, follow を出力し、open-only・all に応じて切り替える', () => {
    const open = facility({ vacancies: [1, 0, 0, 0, 0, 0] });
    const full = facility({ vacancies: [0, 0, 0, 0, 0, 0] });

    const defaultHead = renderFacilityPageHead(open, kita, ogImage);
    expect(defaultHead).toContain('<meta name="robots" content="noindex, follow" />');
    expect(defaultHead).toContain('<link rel="canonical"');
    expect(defaultHead).toContain('<meta property="og:url"');

    expect(renderFacilityPageHead(open, kita, ogImage, 'noindex')).toContain('<meta name="robots" content="noindex, follow" />');
    expect(renderFacilityPageHead(full, kita, ogImage, 'noindex')).toContain('<meta name="robots" content="noindex, follow" />');

    expect(renderFacilityPageHead(open, kita, ogImage, 'open-only')).not.toContain('noindex');
    expect(renderFacilityPageHead(full, kita, ogImage, 'open-only')).toContain(
      '<meta name="robots" content="noindex, follow" />',
    );

    expect(renderFacilityPageHead(open, kita, ogImage, 'all')).not.toContain('noindex');
    expect(renderFacilityPageHead(full, kita, ogImage, 'all')).not.toContain('noindex');
  });

  it('SNS のカードに受け取った OGP 画像を大きく出す', () => {
    const head = renderFacilityPageHead(base, kita, ogImage);
    expect(head).toContain(`<meta property="og:url" content="https://find-childcare.app/osaka/facility/${base.id}/" />`);
    expect(head).toContain(`<meta property="og:image" content="${ogImage.url}" />`);
    expect(head).toContain('<meta property="og:image:width" content="1200" />');
    expect(head).toContain('<meta property="og:image:height" content="630" />');
    expect(head).toContain(`<meta property="og:image:alt" content="${ogImage.alt}" />`);
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it('企業主導型保育事業所のタイトルには入所月を入れず、時点と地域枠を使う', () => {
    const meta = facilityPageMeta(kigyo, kita);
    expect(meta.title).toBe(`${kigyo.name}（大阪市北区）の空き状況｜大阪市の保育園 空き状況マップ`);
    expect(meta.description).toContain(kita.kigyoVacancyAsOf ?? kita.vacancyAsOf);
    expect(meta.description).not.toContain(kita.vacancyFor);
  });

  it('非 ASCII の施設 ID を URL エンコードしたパスにする', () => {
    const nonAscii = data.facilities.find((f) => !/^[a-z0-9-]+$/.test(f.id));
    expect(nonAscii).toBeDefined();
    const encoded = encodeURIComponent(nonAscii!.id);
    expect(facilityPath(nonAscii!)).toBe(`/osaka/facility/${encoded}/`);
    const head = renderFacilityPageHead(nonAscii!, wardById.get(nonAscii!.ward)!, ogImage);
    expect(head).toContain(`<link rel="canonical" href="https://find-childcare.app/osaka/facility/${encoded}/" />`);
  });

  it('BreadcrumbList（4階層）と ChildCare の構造化データを出力する', () => {
    const head = renderFacilityPageHead(base, kita, ogImage);
    const json = [...head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    expect(json.map((j) => j['@type'])).toEqual(['BreadcrumbList', 'ChildCare']);
    expect(json[0].itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'トップ', item: 'https://find-childcare.app/' },
      { '@type': 'ListItem', position: 2, name: '大阪市', item: 'https://find-childcare.app/osaka/' },
      { '@type': 'ListItem', position: 3, name: '北区', item: 'https://find-childcare.app/osaka/kita/' },
      { '@type': 'ListItem', position: 4, name: base.name, item: `https://find-childcare.app/osaka/facility/${base.id}/` },
    ]);
    expect(json[1]).toMatchObject({
      '@type': 'ChildCare',
      name: base.name,
      url: `https://find-childcare.app/osaka/facility/${base.id}/`,
      telephone: base.phone,
      geo: { latitude: base.lat, longitude: base.lng },
    });
  });

  it('空きのあるクラス年齢の要約を共有枠つきで作る', () => {
    expect(openAgeSummary(facility({ vacancies: [2, 1, 1, 0, null, 3], sharedVacancy: { ages: [1, 2], count: 1 } }))).toBe(
      '0歳 2人・1・2歳共有 1人・5歳 3人',
    );
    expect(openAgeSummary(facility({ vacancies: [0, 0, 0, 0, 0, 0] }))).toBe('');
  });

  it('近くの空きがある施設を自分・空きなしを除いて距離順に最大6件返す', () => {
    const target = facility({ id: 'target', lat: 34.7, lng: 135.5, vacancies: [1, 0, 0, 0, 0, 0] });
    const full = facility({ id: 'full-near', lat: 34.7001, lng: 135.5, vacancies: [0, 0, 0, 0, 0, 0] });
    const near = facility({
      id: 'open-near',
      ward: 'chuo',
      wardName: '中央区',
      lat: 34.701,
      lng: 135.5,
      vacancies: [1, 0, 0, 0, 0, 0],
    });
    const far = facility({ id: 'open-far', lat: 34.71, lng: 135.5, vacancies: [2, 0, 0, 0, 0, 0] });
    const result = nearbyOpenFacilities(target, [target, full, far, near], 2);
    expect(result.map((r) => r.facility.id)).toEqual(['open-near', 'open-far']);
    expect(result[0].distance).toBeLessThan(result[1].distance);
  });

  it('定員内訳・認可日・特別保育・備考・地図リンク・近くの空き施設を描画する', () => {
    const rich = facility({
      id: 'kita-rich',
      name: 'テスト保育園',
      kana: 'てすとほいくえん',
      vacancies: [1, 0, null, 0, 0, 0],
      capacity: { total: 10, byAge: [3, 3, 4] },
      approvedOn: '2020年4月1日',
      services: ['延長保育', '一時預かり'],
      note: '園庭あり',
    });
    const neighbor = facility({
      id: 'kita-neighbor',
      name: 'ちかくの保育園',
      lat: rich.lat + 0.001,
      vacancies: [0, 2, 0, 0, 0, 0],
    });
    const body = renderFacilityPageBody(datasetWith([rich, neighbor]), rich, kita);
    expect(body).toContain('<h1 id="facility-heading">テスト保育園の空き状況</h1>');
    expect(body).toContain('href="/osaka/#map?ward=kita&amp;facility=kita-rich"');
    expect(body).toContain('href="/osaka/#map?ward=kita&amp;age=1&amp;open=1">1歳：1施設</a>');
    expect(body).toContain('<li>3歳：0施設</li>');
    expect(body).not.toContain('2歳：');
    expect(body).toContain('href="/osaka/kita/"');
    expect(body).toContain('クラス年齢別の定員内訳');
    expect(body).toContain('<td>3<span class="capacity-unit">人</span></td>');
    expect(body).toContain('<dt>認可日</dt><dd>2020年4月1日</dd>');
    expect(body).toContain('<li>延長保育</li>');
    expect(body).toContain('園庭あり');
    expect(body).toContain(`data-admission-date="${kita.admissionDate}" hidden`);
    expect(body).toContain('href="/osaka/facility/kita-neighbor/"');
    expect(body).toContain('ちかくの保育園');
    expect(body).toContain('1歳 2人');
  });

  it('企業主導型保育事業所には期限切れ警告を出さず、直接契約の注意を出す', () => {
    const body = renderFacilityPageBody(datasetWith([kigyo]), kigyo, kita);
    expect(body).not.toContain('data-admission-date');
    expect(body).toContain('地域枠');
    expect(body).toContain('施設との直接契約');
  });

  it('前月以前の記録と今回の空き人数を古い月から推移の表にし、前月比をチップに出す', () => {
    const f = facility({
      vacancies: [0, 1, 1, 3, null, 0],
      sharedVacancy: { ages: [1, 2], count: 1 },
      vacancyHistory: [
        { month: '2026-11', vacancies: [0, 0, 0, 0, null, 0], sharedVacancy: null },
        { month: '2026-12', vacancies: [1, 0, 0, 1, null, 0], sharedVacancy: null },
      ],
    });
    const [year, month] = kita.admissionDate.split('-').map(Number);
    const currentMonth = `${year}年${month}月`;
    const body = renderFacilityPageBody(datasetWith([f]), f, kita);
    expect(body).toContain('<li class="chip chip-increased">前月比 +2</li>');
    expect(body).toContain('<h3 id="history-heading">空き人数の推移</h3>');
    const months = ['2026年11月', '2026年12月', currentMonth].map((m) =>
      body.indexOf(`<th scope="row" class="history-month">${m}</th>`),
    );
    expect(months.every((i) => i > 0)).toBe(true);
    expect(months).toEqual([...months].sort((a, b) => a - b));
    const current = body.slice(body.indexOf('<tr class="history-current">'));
    expect(current).toMatch(
      new RegExp(
        `^<tr class="history-current"><th scope="row" class="history-month">${currentMonth}</th><td>0</td><td colspan="2" class="history-open">1<span class="history-shared"`,
      ),
    );
    expect(current).toContain('<td class="history-total">4</td></tr>');
    expect(body).toContain('<td class="history-na"><span aria-hidden="true">—</span>');
  });

  it('前月に空きがなく今回空きがある施設には新規空きのチップを出す', () => {
    const f = facility({
      vacancies: [2, 0, 0, 0, 0, 0],
      vacancyHistory: [{ month: '2026-12', vacancies: [0, 0, 0, 0, 0, 0], sharedVacancy: null }],
    });
    expect(renderFacilityPageBody(datasetWith([f]), f, kita)).toContain('<li class="chip chip-newly-open">新規空き +2</li>');
  });

  it('記録がなければ推移の表も前月比も出さない', () => {
    const f = facility({ vacancyHistory: [] });
    const body = renderFacilityPageBody(datasetWith([f]), f, kita);
    expect(body).not.toContain('空き人数の推移');
    expect(body).not.toContain('前月比');
    expect(body).not.toContain('新規空き');
  });

  it('施設の文字列をエスケープする', () => {
    const xss = facility({ name: '<script>x</script>', note: 'a&b', website: 'https://example.com/?a=1&b="2"' });
    const body = renderFacilityPageBody(datasetWith([xss]), xss, kita);
    expect(body).not.toContain('<script>x');
    expect(body).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(body).toContain('a&amp;b');
    expect(body).toContain('href="https://example.com/?a=1&amp;b=&quot;2&quot;"');
  });
});
