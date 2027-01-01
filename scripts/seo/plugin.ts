import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as v from 'valibot';
import type { Plugin } from 'vite';
import {
  ABOUT_PATH,
  AI_GUIDE_PATH,
  GUIDE_PATH,
  OSAKA_PATH,
  SITE_ROOT_PATH,
  facilityPath,
  wardPath,
} from '../../src/lib/paths.ts';
import { DatasetSchema, type Dataset, type Facility, type Ward } from '../../src/schema.ts';
import { renderAboutPageBody, renderAboutPageHead } from './about-page.ts';
import { renderAiPageBody, renderAiPageHead } from './ai-page.ts';
import { renderFacilityPageBody, renderFacilityPageHead } from './facility-page.ts';
import { renderGuidePageBody, renderGuidePageHead } from './guide-page.ts';
import { renderLlmsTxt } from './llms.ts';
import { renderNotFoundPageBody, renderNotFoundPageHead } from './not-found-page.ts';
import { ogImageMeta, renderOgPng, type OgImageMeta } from './og-image.ts';
import { renderPortalPageBody, renderPortalPageHead } from './portal-page.ts';
import { hasVacancy } from './site.ts';
import { renderSitemap, sitemapEntries } from './sitemap.ts';
import { renderTopPageHead, renderTopPageRoot } from './top-page.ts';
import { renderWardPageBody, renderWardPageHead } from './ward-page.ts';

const DATA_FILE = 'src/data/facilities.json';
const OSAKA_ENTRY = 'osaka/index.html';
/** 静的ページのひな形。Vite が CSS と JS を処理したあと、各ページの index.html に複製して自身は出力しない */
const WARD_TEMPLATE = 'ward-page.html';
const FACILITY_PREFIX = `${OSAKA_PATH}facility/`;
const HEAD_MARKER = '<!-- seo:head -->';
const ROOT_MARKER = '<!-- seo:root -->';
const BODY_MARKER = '<!-- seo:body -->';

function replaceMarker(html: string, marker: string, content: string): string {
  if (html.split(marker).length !== 2) throw new Error(`HTML に ${marker} がちょうど1つ必要です`);
  return html.replace(marker, () => content);
}

function fillPortalPage(template: string, data: Dataset, ogImage: OgImageMeta): string {
  return replaceMarker(
    replaceMarker(template, HEAD_MARKER, renderPortalPageHead(data, ogImage)),
    BODY_MARKER,
    renderPortalPageBody(data),
  );
}

function fillWardPage(template: string, data: Dataset, ward: Ward, ogImage: OgImageMeta): string {
  return replaceMarker(
    replaceMarker(template, HEAD_MARKER, renderWardPageHead(data, ward, ogImage)),
    BODY_MARKER,
    renderWardPageBody(data, ward),
  );
}

function fillFacilityPage(
  template: string,
  data: Dataset,
  facility: Facility,
  ward: Ward,
  ogImage: OgImageMeta,
  openFacilities?: readonly Facility[],
): string {
  return replaceMarker(
    replaceMarker(template, HEAD_MARKER, renderFacilityPageHead(facility, ward, ogImage)),
    BODY_MARKER,
    renderFacilityPageBody(data, facility, ward, openFacilities),
  );
}

/** 固定 URL の読みものページ（このサイトについて・AI 連携ガイド・大阪市申込みガイド）。`path` は末尾 `/` つき */
const ARTICLE_PAGES: readonly {
  path: string;
  head: (ogImage: OgImageMeta) => string;
  body: (data: Dataset) => string;
}[] = [
  { path: ABOUT_PATH, head: renderAboutPageHead, body: () => renderAboutPageBody() },
  { path: AI_GUIDE_PATH, head: renderAiPageHead, body: renderAiPageBody },
  { path: GUIDE_PATH, head: renderGuidePageHead, body: renderGuidePageBody },
];

function fillArticlePage(template: string, page: (typeof ARTICLE_PAGES)[number], data: Dataset, ogImage: OgImageMeta): string {
  return replaceMarker(replaceMarker(template, HEAD_MARKER, page.head(ogImage)), BODY_MARKER, page.body(data));
}

function fillNotFoundPage(template: string, data: Dataset): string {
  return replaceMarker(replaceMarker(template, HEAD_MARKER, renderNotFoundPageHead()), BODY_MARKER, renderNotFoundPageBody(data));
}

function decodePathname(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

type DevSeoRoute =
  | { type: 'redirect'; location: string }
  | { type: 'portal' }
  | { type: 'article'; page: (typeof ARTICLE_PAGES)[number] }
  | { type: 'ward'; ward: Ward }
  | { type: 'facility'; facility: Facility; ward: Ward };

function isDirAlias(pathname: string, canonicalDir: string): boolean {
  return pathname === canonicalDir.slice(0, -1) || pathname === `${canonicalDir}index.html`;
}

function resolveDevSeoRoute(pathname: string, search: string, data: Dataset): DevSeoRoute | null {
  if (pathname === `${SITE_ROOT_PATH}index.html`) return { type: 'redirect', location: `${SITE_ROOT_PATH}${search}` };
  if (pathname === SITE_ROOT_PATH) return { type: 'portal' };
  if (isDirAlias(pathname, OSAKA_PATH)) return { type: 'redirect', location: `${OSAKA_PATH}${search}` };
  if (pathname === '/404.html') return { type: 'redirect', location: `/404${search}` };

  for (const page of ARTICLE_PAGES) {
    if (pathname === page.path) return { type: 'article', page };
    if (isDirAlias(pathname, page.path)) return { type: 'redirect', location: `${page.path}${search}` };
  }

  for (const ward of data.wards) {
    const path = wardPath(ward);
    if (pathname === path) return { type: 'ward', ward };
    if (isDirAlias(pathname, path)) return { type: 'redirect', location: `${path}${search}` };
  }

  const decoded = decodePathname(pathname);
  if (decoded.startsWith(FACILITY_PREFIX)) {
    const rest = decoded.slice(FACILITY_PREFIX.length);
    const isIndexAlias = rest.endsWith('/index.html');
    const hasSlash = rest.endsWith('/');
    const id = isIndexAlias ? rest.slice(0, -'/index.html'.length) : hasSlash ? rest.slice(0, -1) : rest;
    const facility = id && !id.includes('/') ? data.facilities.find((f) => f.id === id) : undefined;
    const ward = facility ? data.wards.find((w) => w.id === facility.ward) : undefined;
    if (facility && ward) {
      if (!hasSlash || isIndexAlias) return { type: 'redirect', location: `${facilityPath(facility)}${search}` };
      return { type: 'facility', facility, ward };
    }
  }

  return null;
}

export interface DevSeoRequest {
  url?: string;
}

export interface DevSeoResponse {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(chunk?: string | Uint8Array): unknown;
}

export interface DevSeoServer {
  root: string;
  publicDir: string;
  transformIndexHtml: (url: string, html: string) => Promise<string>;
}

export function createDevSeoMiddleware(server: DevSeoServer, loadData: () => Dataset) {
  let devOgImage: { fileName: string; png: Uint8Array } | undefined;
  const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
  /**
   * 本番の Workers Assets が 404.html を返す URL を、開発サーバーでも見分ける。
   * Vite 内部・Worker が受け持つ URL と、root・public のファイル（Assets の html_handling と同じく `.html`・`index.html` を補う）は通す。
   */
  const servedByDevServer = (pathname: string) =>
    /^\/(@|__|cdn-cgi\/|node_modules\/|map\/tiles\/|mcp$)/.test(pathname) ||
    [server.root, server.publicDir].some((dir) =>
      (pathname.endsWith('/') ? [`${pathname}index.html`] : [pathname, `${pathname}.html`, `${pathname}/index.html`]).some(
        (candidate) => isFile(join(dir, candidate)),
      ),
    );

  return (req: DevSeoRequest, res: DevSeoResponse, next: (error?: unknown) => void) => {
    const rawUrl = req.url ?? '';
    const queryIndex = rawUrl.indexOf('?');
    const pathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
    const search = queryIndex === -1 ? '' : rawUrl.slice(queryIndex);
    if (pathname === '/sitemap.xml') {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.end(renderSitemap(sitemapEntries(loadData())));
      return;
    }
    const data = loadData();
    if (pathname === '/llms.txt') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(renderLlmsTxt(data));
      return;
    }
    if (pathname.startsWith('/assets/og-')) {
      const ogImage = ogImageMeta(data);
      if (pathname === ogImage.path) {
        if (devOgImage?.fileName !== ogImage.fileName) {
          devOgImage = { fileName: ogImage.fileName, png: renderOgPng(ogImage.svg) };
        }
        res.setHeader('Content-Type', 'image/png');
        res.end(devOgImage.png);
        return;
      }
    }
    const route = resolveDevSeoRoute(pathname, search, data);
    if (route) {
      if (route.type === 'redirect') {
        res.statusCode = 307;
        res.setHeader('Location', route.location);
        res.end();
        return;
      }
      const ogImage = ogImageMeta(data);
      server
        .transformIndexHtml(pathname, readFileSync(resolve(server.root, WARD_TEMPLATE), 'utf8'))
        .then((template) => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          if (route.type === 'portal') res.end(fillPortalPage(template, data, ogImage));
          else if (route.type === 'article') res.end(fillArticlePage(template, route.page, data, ogImage));
          else if (route.type === 'ward') res.end(fillWardPage(template, data, route.ward, ogImage));
          else res.end(fillFacilityPage(template, data, route.facility, route.ward, ogImage));
        })
        .catch(next);
      return;
    }
    const decoded = decodePathname(pathname);
    if (!servedByDevServer(decoded)) {
      res.statusCode = 404;
      server
        .transformIndexHtml(pathname, readFileSync(resolve(server.root, WARD_TEMPLATE), 'utf8'))
        .then((template) => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(fillNotFoundPage(template, data));
        })
        .catch(next);
      return;
    }
    next();
  };
}

/**
 * 検索エンジン向けの静的な内容を施設データから生成する。
 * ポータル（/）、このサイトについて（/about/）、AI 連携ガイド（/ai/）、大阪市アプリ（/osaka/）、
 * 大阪市の申込みガイド（/osaka/guide/）・区ページ（/osaka/<区ID>/）・施設ページ（/osaka/facility/<施設ID>/）、
 * OGP 画像、sitemap.xml、llms.txt を、データ更新に合わせて作り直す。
 */
export function seoPages(): Plugin {
  let root = '';
  let dataPath = '';
  const loadData = (): Dataset => v.parse(DatasetSchema, JSON.parse(readFileSync(dataPath, 'utf8')));

  return {
    name: 'find-childcare:seo-pages',
    config(config) {
      const base = resolve(config.root ?? process.cwd());
      // Worker の環境に HTML の入口を渡さないよう、ブラウザ向けの client 環境にだけ設定する
      return {
        environments: {
          client: {
            build: {
              rolldownOptions: {
                input: { main: resolve(base, OSAKA_ENTRY), 'ward-page': resolve(base, WARD_TEMPLATE) },
              },
            },
          },
        },
      };
    },
    configResolved(config) {
      root = config.root;
      dataPath = resolve(root, DATA_FILE);
    },
    configureServer(server) {
      server.middlewares.use(
        createDevSeoMiddleware(
          {
            root,
            publicDir: server.config.publicDir,
            transformIndexHtml: (url, html) => server.transformIndexHtml(url, html),
          },
          loadData,
        ),
      );
    },
    buildStart() {
      this.addWatchFile(dataPath);
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (ctx.path !== `/${OSAKA_ENTRY}` && ctx.path !== OSAKA_PATH) return html;
        const data = loadData();
        return replaceMarker(replaceMarker(html, HEAD_MARKER, renderTopPageHead(data)), ROOT_MARKER, renderTopPageRoot(data));
      },
    },
    generateBundle: {
      // Vite が HTML を出力したあとに、静的ページのひな形を差し替える
      order: 'post',
      handler(_options, bundle) {
        if (this.environment.name !== 'client') return;
        for (const asset of Object.values(bundle)) {
          if (asset.type === 'asset' && asset.originalFileNames.includes(DATA_FILE)) {
            const source = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8');
            asset.source = JSON.stringify(JSON.parse(source));
          }
        }
        const data = loadData();
        const ogImage = ogImageMeta(data);
        const template = bundle[WARD_TEMPLATE];
        if (template?.type !== 'asset' || typeof template.source !== 'string') {
          throw new Error(`${WARD_TEMPLATE} がビルド結果にありません`);
        }
        delete bundle[WARD_TEMPLATE];
        this.emitFile({
          type: 'asset',
          fileName: 'index.html',
          source: fillPortalPage(template.source, data, ogImage),
        });
        for (const page of ARTICLE_PAGES) {
          this.emitFile({
            type: 'asset',
            fileName: `${page.path.slice(1)}index.html`,
            source: fillArticlePage(template.source, page, data, ogImage),
          });
        }
        for (const ward of data.wards) {
          this.emitFile({
            type: 'asset',
            fileName: `${wardPath(ward).slice(1)}index.html`,
            source: fillWardPage(template.source, data, ward, ogImage),
          });
        }
        const wardById = new Map(data.wards.map((w) => [w.id, w]));
        const openFacilities = data.facilities.filter(hasVacancy);
        for (const facility of data.facilities) {
          const ward = wardById.get(facility.ward);
          if (!ward) continue;
          this.emitFile({
            type: 'asset',
            fileName: `${OSAKA_PATH.slice(1)}facility/${facility.id}/index.html`,
            source: fillFacilityPage(template.source, data, facility, ward, ogImage, openFacilities),
          });
        }
        this.emitFile({ type: 'asset', fileName: '404.html', source: fillNotFoundPage(template.source, data) });
        this.emitFile({ type: 'asset', fileName: ogImage.fileName, source: renderOgPng(ogImage.svg) });
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap(sitemapEntries(data)) });
        this.emitFile({ type: 'asset', fileName: 'llms.txt', source: renderLlmsTxt(data) });
      },
    },
  };
}
