import { readFileSync } from 'node:fs';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { DatasetSchema } from '../../src/schema.ts';
import { ABOUT_LASTMOD, aboutPageMeta, renderAboutPageBody, renderAboutPageHead } from './about-page.ts';
import { ogImageMeta } from './og-image.ts';
import { escapeHtml } from './site.ts';

const data = v.parse(DatasetSchema, JSON.parse(readFileSync('src/data/facilities.json', 'utf8')));
const ogImage = ogImageMeta(data);
const head = renderAboutPageHead(ogImage);
const body = renderAboutPageBody();

function jsonLd(type: string) {
  const blocks = [...head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const block = blocks.find((b) => b['@type'] === type);
  expect(block, type).toBeDefined();
  return block;
}

describe('このサイトについてページ', () => {
  it('タイトル・説明・canonical・OGP・BreadcrumbList・AboutPage 構造化データを出力する', () => {
    const { title, description, url } = aboutPageMeta();
    expect(title).toBe('このサイトについて｜保育園 空き状況マップ');
    expect(description.length).toBeLessThanOrEqual(160);
    expect(url).toBe('https://find-childcare.app/about/');
    expect(head.match(/<title>/g)).toHaveLength(1);
    expect(head).toContain(`<title>${escapeHtml(title)}</title>`);
    expect(head).toContain(`<meta name="description" content="${escapeHtml(description)}" />`);
    expect(head).toContain('<link rel="canonical" href="https://find-childcare.app/about/" />');
    expect(head).toContain('<meta property="og:site_name" content="保育園 空き状況マップ" />');
    expect(head).toContain('<meta property="og:url" content="https://find-childcare.app/about/" />');
    expect(head).toContain(`<meta property="og:image" content="${ogImage.url}" />`);
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(jsonLd('BreadcrumbList').itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'トップ', item: 'https://find-childcare.app/' },
      { '@type': 'ListItem', position: 2, name: 'このサイトについて', item: 'https://find-childcare.app/about/' },
    ]);
    expect(jsonLd('AboutPage')).toMatchObject({
      '@type': 'AboutPage',
      name: title,
      url: 'https://find-childcare.app/about/',
      dateModified: ABOUT_LASTMOD,
    });
  });

  it('非公式の位置づけ・出典・自動検証・GitHub 報告先・免責・プライバシーを記載する', () => {
    expect(body).toContain('<h1 id="about-heading">このサイトについて</h1>');
    expect(body).toContain('非公式');
    expect(body).toContain('https://github.com/takahudi/find-childcare');
    expect(body).toContain('https://github.com/takahudi/find-childcare/issues');
    expect(body).toContain('大阪市のマップ画面や区ページ・施設ページの上部とフッター');
    expect(body).toContain('大阪市域の緯度経度範囲');
    expect(body).toContain('ジオコーディング結果と施設座標を照合');
    expect(body).not.toContain('施設IDの変動');
    expect(body).not.toContain('対象区の領域内');
    expect(body).toContain('通常利用（ブラウザ上）');
    expect(body).toContain('localStorage');
    expect(body).toContain('共有URLの利用時');
    expect(body).toContain('?list=...');
    expect(body).toContain('AIエージェント連携（MCP）利用時');
    expect(body).toContain('OSRMまたはGoogle Maps Routes API');
    expect(body).toContain(
      '出発地（<code>origin</code>）に住所文字列を指定した場合は、その住所文字列を国土地理院の住所検索APIへ送信します。',
    );
    expect(body).toContain('Cookie を使用しない Cloudflare Web Analytics');
    expect(body).toContain('国土地理院');
    expect(body).toContain('href="/"');
    expect(body).toContain('href="/osaka/"');
    expect(body).toContain('href="/osaka/guide/"');
    expect(body).toContain('href="/ai/"');
    expect(head + body).not.toContain('<!-- seo:');
  });
});
