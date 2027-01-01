import { wardVacancies } from '../../src/lib/dataset-summary.ts';
import { GUIDE_PATH, OSAKA_PATH, SITE_ROOT_PATH, wardPath } from '../../src/lib/paths.ts';
import type { Dataset } from '../../src/schema.ts';
import { ogImageMeta, type OgImageMeta } from './og-image.ts';
import {
  PORTAL_SITE_NAME,
  SITE_NAME,
  SITE_ORIGIN,
  areaLabel,
  commonVacancyLabel,
  escapeHtml,
  formatCount,
  hasVacancy,
  jsonLdScript,
  renderSocialMeta,
} from './site.ts';

export function topPageMeta(data: Dataset) {
  const count = formatCount(data.facilities.length);
  const vacancyLabel = commonVacancyLabel(data.wards);
  const title = `${SITE_NAME}｜${areaLabel(data)}・${count}施設の0〜5歳クラス別空き人数`;
  const description =
    `大阪市の保育園・認定こども園・地域型保育・企業主導型保育の${count}施設の空き状況を、区別・0〜5歳クラス別に地図と一覧で確認できます。` +
    (vacancyLabel ? `${vacancyLabel}の情報。` : '') +
    '自宅から近い順の並び替えにも対応。';
  return { title, description };
}

/** osaka/index.html の head に差し込むタイトル・説明・OGP・構造化データ */
export function renderTopPageHead(data: Dataset, ogImage: OgImageMeta = ogImageMeta(data)): string {
  const { title, description } = topPageMeta(data);
  const url = `${SITE_ORIGIN}${OSAKA_PATH}`;
  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...renderSocialMeta({ title, description, url, ogImage }),
    jsonLdScript({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url,
      inLanguage: 'ja',
      isPartOf: { '@type': 'WebSite', name: PORTAL_SITE_NAME, url: `${SITE_ORIGIN}${SITE_ROOT_PATH}` },
    }),
  ].join('\n    ');
}

/** JavaScript 実行前に表示し、アプリの描画で置き換える読み込み表示。 */
export function renderTopPageRoot(data: Dataset): string {
  const vacancyLabel = commonVacancyLabel(data.wards);
  const wards = wardVacancies(data).map(({ ward: w, total, open }) => {
    return `<li><a href="${wardPath(w)}">${escapeHtml(w.name)}</a> ${formatCount(total)}施設（空きあり ${formatCount(open)}施設）</li>`;
  });
  return `<div class="loading-app">
        <header class="loading-topbar">
          <h1>大阪市の保育園 <span>空き状況マップ</span></h1>
        </header>
        <main class="loading-list">
          <p class="visually-hidden" role="status">施設データを読み込んでいます…</p>
          <noscript><p>地図と絞り込みを使うには JavaScript を有効にしてください。</p></noscript>
          <section class="loading-overview" aria-labelledby="loading-overview-heading">
            <p>
              大阪市${escapeHtml(areaLabel(data))}の保育施設（保育所・認定こども園・地域型保育事業・企業主導型保育事業所）${formatCount(data.facilities.length)}施設のうち、0〜5歳のいずれかに空きがあるのは<strong>${formatCount(data.facilities.filter(hasVacancy).length)}施設</strong>です。${vacancyLabel ? `空き人数は${escapeHtml(vacancyLabel)}の情報です。` : ''}
            </p>
            <p>大阪市の公表資料をもとに集計しています。区名を選ぶと、施設ごとの年齢別の空き人数と出典を確認できます。</p>
            <h2 id="loading-overview-heading">区別の保育園 空き状況</h2>
            <ul>
              ${wards.join('\n              ')}
            </ul>
            <p class="loading-guide"><a href="${GUIDE_PATH}">申込みの流れ・日程・利用調整の点数（申込みガイド）</a></p>
          </section>
        </main>
      </div>`;
}
