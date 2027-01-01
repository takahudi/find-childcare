import type { Dataset } from '../../src/schema.ts';
import {
  ABOUT_PATH,
  AI_GUIDE_PATH,
  GUIDE_PATH,
  OSAKA_PATH,
  SITE_ROOT_PATH,
  facilityPath,
  wardPath,
} from '../../src/lib/paths.ts';
import { ABOUT_LASTMOD } from './about-page.ts';
import { AI_GUIDE_LASTMOD } from './ai-page.ts';
import { GUIDE_LASTMOD } from './guide-content.ts';
import { PORTAL_LASTMOD } from './portal-page.ts';
import { FACILITY_INDEX_POLICY, SITE_ORIGIN, escapeHtml, isFacilityIndexable, type FacilityIndexPolicy } from './site.ts';

interface SitemapEntry {
  path: string;
  /** YYYY-MM-DD */
  lastmod: string;
}

const latest = (dates: readonly string[]) => dates.reduce((a, b) => (a > b ? a : b));

export function sitemapEntries(data: Dataset, policy: FacilityIndexPolicy = FACILITY_INDEX_POLICY): SitemapEntry[] {
  const snapshotByWard = new Map(data.wards.map((w) => [w.id, w.snapshot]));
  const latestSnapshot = latest(data.wards.map((w) => w.snapshot));
  return [
    { path: SITE_ROOT_PATH, lastmod: latest([PORTAL_LASTMOD, latestSnapshot]) },
    { path: ABOUT_PATH, lastmod: ABOUT_LASTMOD },
    { path: AI_GUIDE_PATH, lastmod: AI_GUIDE_LASTMOD },
    { path: OSAKA_PATH, lastmod: latestSnapshot },
    { path: GUIDE_PATH, lastmod: GUIDE_LASTMOD },
    ...data.wards.map((w) => ({ path: wardPath(w), lastmod: w.snapshot })),
    ...data.facilities
      .filter((f) => isFacilityIndexable(f, policy))
      .map((f) => ({
        path: facilityPath(f),
        lastmod: snapshotByWard.get(f.ward) ?? latestSnapshot,
      })),
  ];
}

export function renderSitemap(entries: readonly SitemapEntry[]): string {
  const urls = entries.map(
    (e) => `  <url>\n    <loc>${escapeHtml(SITE_ORIGIN + e.path)}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n  </url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}
