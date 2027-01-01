import { readFileSync } from 'node:fs';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { DatasetSchema } from '../../src/schema.ts';
import { ogImageMeta } from './og-image.ts';
import { PORTAL_LASTMOD, portalPageMeta, renderPortalPageBody, renderPortalPageHead } from './portal-page.ts';
import { commonVacancyLabel, escapeHtml, hasVacancy } from './site.ts';

const data = v.parse(DatasetSchema, JSON.parse(readFileSync('src/data/facilities.json', 'utf8')));
const ogImage = ogImageMeta(data);
const head = renderPortalPageHead(data, ogImage);
const body = renderPortalPageBody(data);

function jsonLd(type: string) {
  const blocks = [...head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const block = blocks.find((b) => b['@type'] === type);
  expect(block, type).toBeDefined();
  return block;
}

describe('ポータルページ', () => {
  it('タイトル・説明・canonical・OGP・WebSite 構造化データを出力する', () => {
    const { title, description, url } = portalPageMeta(data);
    expect(title).toContain('保育園 空き状況マップ');
    expect(description.length).toBeLessThanOrEqual(160);
    expect(url).toBe('https://find-childcare.app/');
    expect(head.match(/<title>/g)).toHaveLength(1);
    expect(head).toContain(`<title>${escapeHtml(title)}</title>`);
    expect(head).toContain(`<meta name="description" content="${escapeHtml(description)}" />`);
    expect(head).toContain('<link rel="canonical" href="https://find-childcare.app/" />');
    expect(head).toContain('<meta property="og:site_name" content="保育園 空き状況マップ" />');
    expect(head).toContain('<meta property="og:url" content="https://find-childcare.app/" />');
    expect(head).toContain(`<meta property="og:image" content="${ogImage.url}" />`);
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(jsonLd('WebSite')).toMatchObject({
      '@type': 'WebSite',
      name: '保育園 空き状況マップ',
      url: 'https://find-childcare.app/',
      inLanguage: 'ja',
    });
  });

  it('大阪市の統計値と各主要ページ・全24区ページへのリンクを出力する', () => {
    const openCount = data.facilities.filter(hasVacancy).length.toLocaleString('ja-JP');
    const vacancyLabel = commonVacancyLabel(data.wards);
    expect(PORTAL_LASTMOD).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body).toContain('<h1 id="portal-heading">保育園 空き状況マップ</h1>');
    expect(body).toContain(`<li class="chip chip-strong">認可保育施設<span>${vacancyLabel}</span></li>`);
    expect(body).toContain('企業主導型保育事業所（地域枠）は区ごとに公表時点が異なる場合があります。');
    expect(body).toContain(`${data.facilities.length.toLocaleString('ja-JP')}施設`);
    expect(body).toContain(`空きあり ${openCount}施設`);
    expect(body).toContain('href="/osaka/"');
    expect(body).toContain('href="/osaka/guide/"');
    expect(body).toContain('href="/ai/"');
    expect(body).toContain('href="/about/"');
    expect(data.wards).toHaveLength(24);
    for (const ward of data.wards) {
      expect(body).toContain(`<a href="/osaka/${ward.id}/">${ward.name}</a>`);
    }
    expect(head + body).not.toContain('<!-- seo:');
  });

  it('入所日の期限切れ警告を隠した状態で出力し、区ごとに入所日が異なれば入所日ごとに分けて出力する', () => {
    const notes = (html: string) =>
      [...html.matchAll(/<p class="expiry" role="note" data-admission-date="([^"]+)" hidden>(.*?)<\/p>/g)].map((m) => [
        m[1],
        m[2],
      ]);
    const uniform = {
      ...data,
      wards: data.wards.map((w) => ({ ...w, admissionDate: '2027-01-01', vacancyFor: '1月1日入所用' })),
    };
    expect(notes(renderPortalPageBody(uniform))).toEqual([
      [
        '2027-01-01',
        '空き情報（企業主導型を除く）は1月1日入所用のもので、入所日を過ぎています。最新の空き状況は各区役所に確認してください。',
      ],
    ]);

    const mixed = {
      ...uniform,
      wards: uniform.wards.map((w) => (w.id === 'kita' ? { ...w, admissionDate: '2026-12-01', vacancyFor: '12月1日入所用' } : w)),
    };
    const [kitaNote, restNote, ...others] = notes(renderPortalPageBody(mixed));
    expect(others).toEqual([]);
    expect(kitaNote).toEqual([
      '2026-12-01',
      '北区の空き情報（企業主導型を除く）は12月1日入所用のもので、入所日を過ぎています。最新の空き状況は各区役所に確認してください。',
    ]);
    expect(restNote[0]).toBe('2027-01-01');
    expect(restNote[1]).not.toContain('北区');
    expect(restNote[1]).toContain('の空き情報（企業主導型を除く）は1月1日入所用のもので、入所日を過ぎています。');
  });
});
