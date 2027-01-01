import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { DatasetSchema } from '../../src/schema.ts';
import { createDevSeoMiddleware, type DevSeoResponse } from './plugin.ts';

const data = v.parse(DatasetSchema, JSON.parse(readFileSync('src/data/facilities.json', 'utf8')));
const sampleFacility = data.facilities[0];

interface MiddlewareResult {
  nextCalled: boolean;
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

function createRequester(): (url: string) => Promise<MiddlewareResult> {
  const root = process.cwd();
  const handler = createDevSeoMiddleware(
    {
      root,
      publicDir: resolve(root, 'public'),
      transformIndexHtml: async (_url, html) => html,
    },
    () => data,
  );

  return (url: string) =>
    new Promise<MiddlewareResult>((resolveResult, reject) => {
      const headers: Record<string, string> = {};
      let statusCode = 200;
      const res: DevSeoResponse = {
        get statusCode() {
          return statusCode;
        },
        set statusCode(code: number) {
          statusCode = code;
        },
        setHeader(name: string, value: string) {
          headers[name.toLowerCase()] = value;
        },
        end(chunk?: string | Uint8Array) {
          const body = typeof chunk === 'string' ? chunk : chunk ? Buffer.from(chunk).toString('utf8') : '';
          resolveResult({ nextCalled: false, statusCode, headers, body });
        },
      };

      handler({ url }, res, (error?: unknown) => {
        if (error instanceof Error) reject(error);
        else if (error !== undefined) reject(new Error('unexpected middleware error', { cause: error }));
        else resolveResult({ nextCalled: true, statusCode, headers, body: '' });
      });
    });
}

describe('開発サーバーの SEO ルーティングとリダイレクト', () => {
  const request = createRequester();

  it.each([
    ['/osaka?age=1&open=1', '/osaka/?age=1&open=1'],
    ['/about?ref=top', '/about/?ref=top'],
    ['/ai?client=muse', '/ai/?client=muse'],
    ['/osaka/guide?tab=score', '/osaka/guide/?tab=score'],
    ['/osaka/kita?age=0', '/osaka/kita/?age=0'],
    [`/osaka/facility/${sampleFacility.id}?from=map`, `/osaka/facility/${sampleFacility.id}/?from=map`],
  ])('末尾スラッシュなしの %s はクエリを保って %s へ 307 転送する', async (input, expected) => {
    const res = await request(input);
    expect(res.nextCalled).toBe(false);
    expect(res.statusCode).toBe(307);
    expect(res.headers.location).toBe(expected);
  });

  it.each([
    ['/index.html', '/'],
    ['/index.html?utm=1', '/?utm=1'],
    ['/osaka/index.html?age=1', '/osaka/?age=1'],
    ['/about/index.html?ref=1', '/about/?ref=1'],
    ['/ai/index.html?ref=1', '/ai/?ref=1'],
    ['/osaka/guide/index.html?ref=1', '/osaka/guide/?ref=1'],
    ['/osaka/kita/index.html?age=2', '/osaka/kita/?age=2'],
    [`/osaka/facility/${sampleFacility.id}/index.html?from=list`, `/osaka/facility/${sampleFacility.id}/?from=list`],
    ['/404.html?from=missing', '/404?from=missing'],
  ])('index.html / 404.html の別名 %s はクエリを保って %s へ 307 転送する', async (input, expected) => {
    const res = await request(input);
    expect(res.nextCalled).toBe(false);
    expect(res.statusCode).toBe(307);
    expect(res.headers.location).toBe(expected);
  });

  it('正規 URL の静的ページは 200 で HTML を返し、アプリ本体は Vite に委ねる', async () => {
    const portal = await request('/');
    expect(portal.statusCode).toBe(200);
    expect(portal.body).toContain('id="portal-heading"');

    const about = await request('/about/');
    expect(about.statusCode).toBe(200);
    expect(about.body).toContain('id="about-heading"');

    const ward = await request('/osaka/kita/');
    expect(ward.statusCode).toBe(200);
    expect(ward.body).toContain('id="ward-heading"');

    const facility = await request(`/osaka/facility/${sampleFacility.id}/`);
    expect(facility.statusCode).toBe(200);
    expect(facility.body).toContain('id="facility-heading"');

    const osaka = await request('/osaka/?age=1');
    expect(osaka.nextCalled).toBe(true);
  });

  it('存在しないページや存在しない施設の index.html 別名は転送せず 404 を返す', async () => {
    for (const missing of ['/404', '/unknown/', '/osaka/facility/nonexistent/index.html']) {
      const res = await request(missing);
      expect(res.nextCalled).toBe(false);
      expect(res.statusCode).toBe(404);
      expect(res.body).toContain('id="not-found-heading"');
    }
  });
});
