import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { DatasetSchema, type Dataset, type Facility, type Ward } from '../../src/schema.ts';
import { ABOUT_LASTMOD } from './about-page.ts';
import { AI_GUIDE_LASTMOD } from './ai-page.ts';
import { GUIDE_LASTMOD } from './guide-content.ts';
import { ogImageMeta } from './og-image.ts';
import { PORTAL_LASTMOD } from './portal-page.ts';
import {
  commonVacancyFor,
  commonVacancyLabel,
  escapeHtml,
  hasVacancy,
  isFacilityIndexable,
  jsonLdScript,
  renderSocialMeta,
} from './site.ts';
import { renderSitemap, sitemapEntries } from './sitemap.ts';
import { renderTopPageHead, renderTopPageRoot, topPageMeta } from './top-page.ts';

const data = v.parse(DatasetSchema, JSON.parse(readFileSync('src/data/facilities.json', 'utf8')));

function withWards(wards: Ward[], facilities: Facility[]): Dataset {
  return { ...data, wards, facilities };
}

describe('escapeHtml', () => {
  it('HTML の特殊文字を実体参照にする', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('jsonLdScript', () => {
  it('値に含まれる </script> で要素が閉じない', () => {
    const html = jsonLdScript({ name: '</script><script>alert(1)</script>' });
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(JSON.parse(html.replace(/^<script[^>]*>|<\/script>$/g, ''))).toEqual({
      name: '</script><script>alert(1)</script>',
    });
  });
});

describe('commonVacancyLabel', () => {
  it('全区で同じ時点ならその表示を、異なれば null を返す', () => {
    const [a, b] = data.wards;
    expect(commonVacancyLabel([a, { ...b, vacancyFor: a.vacancyFor, vacancyAsOf: a.vacancyAsOf }])).toBe(
      `${a.vacancyFor}（${a.vacancyAsOf}）`,
    );
    expect(commonVacancyLabel([a, { ...b, vacancyAsOf: `${a.vacancyAsOf}改` }])).toBeNull();
  });
});

describe('commonVacancyFor', () => {
  it('全区で入所月が同じならその入所月を、異なれば null を返す', () => {
    const [a, b] = data.wards;
    expect(commonVacancyFor([a, { ...b, vacancyFor: a.vacancyFor, vacancyAsOf: `${a.vacancyAsOf}改` }])).toBe(a.vacancyFor);
    expect(commonVacancyFor([a, { ...b, vacancyFor: '12月1日入所用' }])).toBeNull();
  });
});

describe('renderSocialMeta', () => {
  it('OGP 画像の URL・大きさ・代替テキストと大きな画像のカードを出力する', () => {
    const ogImage = { ...ogImageMeta(data), url: 'https://find-childcare.app/assets/og-0123abcd.png', alt: 'A&B' };
    const meta = renderSocialMeta({ title: 'T<', description: 'D"', url: 'https://find-childcare.app/osaka/kita/', ogImage });
    expect(meta).toEqual([
      '<meta property="og:type" content="website" />',
      '<meta property="og:site_name" content="大阪市の保育園 空き状況マップ" />',
      '<meta property="og:title" content="T&lt;" />',
      '<meta property="og:description" content="D&quot;" />',
      '<meta property="og:url" content="https://find-childcare.app/osaka/kita/" />',
      '<meta property="og:locale" content="ja_JP" />',
      '<meta property="og:image" content="https://find-childcare.app/assets/og-0123abcd.png" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      '<meta property="og:image:alt" content="A&amp;B" />',
      '<meta name="twitter:card" content="summary_large_image" />',
    ]);
  });
});

describe('トップページ', () => {
  it('タイトルと説明に検索語と施設数を入れる', () => {
    const { title, description } = topPageMeta(data);
    expect(title).toBe(
      `大阪市の保育園 空き状況マップ｜全24区・${data.facilities.length.toLocaleString('ja-JP')}施設の0〜5歳クラス別空き人数`,
    );
    expect(description).toContain('大阪市の保育園・認定こども園');
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it('head に canonical とサイト全体の WebSite に属する WebPage の構造化データを入れる', () => {
    const head = renderTopPageHead(data);
    expect(head).toContain('<link rel="canonical" href="https://find-childcare.app/osaka/" />');
    expect(head).toContain('<meta property="og:url" content="https://find-childcare.app/osaka/" />');
    expect(head).toMatch(/<meta property="og:image" content="https:\/\/find-childcare\.app\/assets\/og-[0-9a-f]{8}\.png" \/>/);
    expect(head).toContain('<meta property="og:image:width" content="1200" />');
    expect(head).toContain('<meta property="og:image:height" content="630" />');
    expect(head).toContain(
      `<meta property="og:image:alt" content="大阪市の保育園 空き状況マップ（全24区・${data.facilities.length.toLocaleString('ja-JP')}施設・空きあり`,
    );
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image" />');
    const jsonLd = [...head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    expect(jsonLd).toEqual([
      expect.objectContaining({
        '@type': 'WebPage',
        name: topPageMeta(data).title,
        url: 'https://find-childcare.app/osaka/',
        isPartOf: { '@type': 'WebSite', name: '保育園 空き状況マップ', url: 'https://find-childcare.app/' },
      }),
    ]);
    expect(head.match(/<title>/g)).toHaveLength(1);
  });

  it('初期HTMLに読み込み状態と全24区へのリンクを出す', () => {
    const root = renderTopPageRoot(data);
    expect(root).toContain('role="status"');
    expect(root.match(/<li><a /g)).toHaveLength(24);
    for (const ward of data.wards) expect(root).toContain(`href="/osaka/${ward.id}/"`);
  });

  it('区ごとの施設数と空きのある施設数を出す', () => {
    const [ward] = data.wards;
    const facilities = data.facilities.filter((f) => f.ward === ward.id).slice(0, 2);
    const [open, full] = facilities;
    const root = renderTopPageRoot(
      withWards(
        [ward],
        [
          { ...open, vacancies: [1, 0, 0, 0, 0, 0], sharedVacancy: null },
          { ...full, vacancies: [0, 0, 0, 0, 0, null], sharedVacancy: null },
        ],
      ),
    );
    expect(root).toContain(`<li><a href="/osaka/${ward.id}/">${ward.name}</a> 2施設（空きあり 1施設）</li>`);
    expect(root).toContain('空きがあるのは<strong>1施設</strong>');
    expect(root).toContain('<a href="/osaka/guide/">');
  });

  it('区名や時点の文字列をエスケープする', () => {
    const [ward] = data.wards;
    const facility = data.facilities.find((f) => f.ward === ward.id)!;
    const root = renderTopPageRoot(withWards([{ ...ward, name: '<b>区', vacancyAsOf: 'a&b' }], [facility]));
    expect(root).toContain('&lt;b&gt;区');
    expect(root).toContain('a&amp;b');
    expect(root).not.toContain('<b>');
  });
});

describe('isFacilityIndexable', () => {
  it('noindex / open-only / all の各方針で対象施設を判定する', () => {
    const base = data.facilities[0];
    const open: Facility = { ...base, vacancies: [1, 0, 0, 0, 0, 0], sharedVacancy: null };
    const full: Facility = { ...base, vacancies: [0, 0, 0, 0, 0, null], sharedVacancy: null };
    expect(isFacilityIndexable(open)).toBe(false);
    expect(isFacilityIndexable(open, 'noindex')).toBe(false);
    expect(isFacilityIndexable(full, 'noindex')).toBe(false);
    expect(isFacilityIndexable(open, 'open-only')).toBe(true);
    expect(isFacilityIndexable(full, 'open-only')).toBe(false);
    expect(isFacilityIndexable(open, 'all')).toBe(true);
    expect(isFacilityIndexable(full, 'all')).toBe(true);
  });
});

describe('sitemap.xml', () => {
  it('既定（noindex）ではコアページと全区だけを載せ、open-only・all で施設ページを含める', () => {
    const latest = data.wards
      .map((w) => w.snapshot)
      .sort()
      .at(-1)!;
    const portalLastmod = PORTAL_LASTMOD > latest ? PORTAL_LASTMOD : latest;
    const snapshotByWard = new Map(data.wards.map((w) => [w.id, w.snapshot]));
    const core = [
      { path: '/', lastmod: portalLastmod },
      { path: '/about/', lastmod: ABOUT_LASTMOD },
      { path: '/ai/', lastmod: AI_GUIDE_LASTMOD },
      { path: '/osaka/', lastmod: latest },
      { path: '/osaka/guide/', lastmod: GUIDE_LASTMOD },
      ...data.wards.map((w) => ({ path: `/osaka/${w.id}/`, lastmod: w.snapshot })),
    ];
    expect(core).toHaveLength(29);
    expect(sitemapEntries(data)).toEqual(core);
    expect(sitemapEntries(data, 'noindex')).toEqual(core);
    expect(sitemapEntries(data, 'open-only')).toEqual([
      ...core,
      ...data.facilities.filter(hasVacancy).map((f) => ({
        path: `/osaka/facility/${encodeURIComponent(f.id)}/`,
        lastmod: snapshotByWard.get(f.ward),
      })),
    ]);
    expect(sitemapEntries(data, 'all')).toEqual([
      ...core,
      ...data.facilities.map((f) => ({
        path: `/osaka/facility/${encodeURIComponent(f.id)}/`,
        lastmod: snapshotByWard.get(f.ward),
      })),
    ]);
    const newerSnapshot = '2027-02-01';
    const newer = withWards(
      data.wards.map((w) => ({ ...w, snapshot: newerSnapshot })),
      data.facilities,
    );
    expect(sitemapEntries(newer)[0]).toEqual({ path: '/', lastmod: newerSnapshot });
    expect(renderSitemap([{ path: '/', lastmod: '2026-11-22' }])).toBe(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://find-childcare.app/</loc>
    <lastmod>2026-11-22</lastmod>
  </url>
</urlset>
`);
  });
});

describe('静的ページの軽量構成', () => {
  it('ward-page エントリは React・地図・施設データを読み込まない', () => {
    const entry = fileURLToPath(new URL('../../src/ward-page/main.ts', import.meta.url));
    const visited = new Set<string>();
    const forbidden: string[] = [];
    const queue = [entry];
    const importSpecifiers = /\b(?:import|export)\s+(?:[^'"]*\s+from\s+)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
    while (queue.length > 0) {
      const current = queue.pop()!;
      if (visited.has(current)) continue;
      visited.add(current);
      const source = readFileSync(current, 'utf8');
      for (const match of source.matchAll(importSpecifiers)) {
        const spec = match[1] ?? match[2];
        if (/^(react|react-dom|maplibre-gl|react-map-gl|nuqs)(\/|$)/.test(spec) || spec.includes('facilities.json')) {
          forbidden.push(`${path.basename(current)} -> ${spec}`);
          continue;
        }
        if (spec.startsWith('.') && /\.[cm]?ts$/.test(spec)) {
          queue.push(path.resolve(path.dirname(current), spec));
        }
      }
    }
    expect(forbidden).toEqual([]);
  });
});
