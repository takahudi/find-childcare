import { readFileSync } from 'node:fs';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { DatasetSchema } from '../../src/schema.ts';
import { ogImageMeta } from './og-image.ts';
import { portalPageMeta, renderPortalPageBody, renderPortalPageHead } from './portal-page.ts';
import { escapeHtml, hasVacancy } from './site.ts';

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
    expect(body).toContain('<h1 id="portal-heading">保育園 空き状況マップ</h1>');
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
});
