import type { Dataset } from '../../src/schema.ts';
import { ABOUT_PATH, AI_GUIDE_PATH, GUIDE_PATH, OSAKA_PATH, SITE_ROOT_PATH, wardPath } from '../../src/lib/paths.ts';
import { vacancyExpiryMessage } from '../../src/lib/vacancy-expiry.ts';
import { ogImageMeta, type OgImageMeta } from './og-image.ts';
import {
  PORTAL_SITE_NAME,
  SITE_ORIGIN,
  areaLabel,
  commonVacancyLabel,
  escapeHtml,
  formatCount,
  hasVacancy,
  jsonLdScript,
  renderSocialMeta,
} from './site.ts';

export const PORTAL_LASTMOD = '2027-01-01';

export function portalPageMeta(data: Dataset) {
  const count = formatCount(data.facilities.length);
  const title = `${PORTAL_SITE_NAME}｜自治体の保育施設 0〜5歳クラス別空き人数を地図と一覧で確認`;
  const description = `自治体が公表する保育園・認定こども園・地域型保育・企業主導型保育の0〜5歳クラス別空き人数を地図と一覧で確認できるサイトです。現在は大阪市${areaLabel(data)}・${count}施設に対応しています。`;
  return { title, description, url: `${SITE_ORIGIN}${SITE_ROOT_PATH}` };
}

export function renderPortalPageHead(data: Dataset, ogImage: OgImageMeta = ogImageMeta(data)): string {
  const { title, description, url } = portalPageMeta(data);
  const website = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: PORTAL_SITE_NAME,
    url,
    inLanguage: 'ja',
  };
  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    ...renderSocialMeta({ title, description, url, ogImage, siteName: PORTAL_SITE_NAME }),
    jsonLdScript(website),
  ].join('\n    ');
}

const [PORTAL_LEAD, PORTAL_TAIL] = PORTAL_SITE_NAME.split(' ');

export function renderPortalPageBody(data: Dataset): string {
  const totalCount = formatCount(data.facilities.length);
  const openCount = formatCount(data.facilities.filter(hasVacancy).length);
  const vacancyLabel = commonVacancyLabel(data.wards);
  // 入所日ごとに警告を分けて出し、ビルド後に過ぎた入所日の分だけ src/ward-page/main.ts が表示する。
  const admissionDates = [...new Set(data.wards.map((ward) => ward.admissionDate))].sort();
  const expiryNotes = admissionDates.map((admissionDate) => {
    const group = data.wards.filter((ward) => ward.admissionDate === admissionDate);
    const message = vacancyExpiryMessage(group, data.wards.length) ?? '';
    return `<p class="expiry" role="note" data-admission-date="${admissionDate}" hidden>${escapeHtml(message)}</p>`;
  });
  return `<div class="ward-page">
      <header class="ward-topbar">
        <p class="ward-site"><a href="${SITE_ROOT_PATH}">${escapeHtml(PORTAL_LEAD)} <span>${escapeHtml(PORTAL_TAIL)}</span></a></p>
      </header>
      <main class="ward-main guide-main">
        <section class="ward-hero" aria-labelledby="portal-heading">
          <h1 id="portal-heading">${escapeHtml(PORTAL_SITE_NAME)}</h1>
          <p class="guide-lead">自治体が公表する保育施設（保育所・認定こども園・地域型保育事業・企業主導型保育事業所）の0〜5歳クラス別空き人数を、地図と一覧で確認できる非公式のオープンデータ活用サイトです。</p>
          <div class="hero-cta">
            <a class="cta" href="${OSAKA_PATH}"><span aria-hidden="true">📍</span>大阪市の空き状況マップを開く</a>
            <a class="cta-secondary" href="${GUIDE_PATH}">大阪市の申込み・保活ガイド</a>
          </div>
        </section>

        <section class="guide-section" aria-labelledby="cities-heading">
          <h2 id="cities-heading">対応自治体</h2>
          <article class="portal-city" aria-labelledby="osaka-city-heading">
            <h3 id="osaka-city-heading"><a class="facility-title-link" href="${OSAKA_PATH}">大阪市</a></h3>
            <ul class="chips" aria-label="大阪市の概要">
              ${vacancyLabel ? `<li class="chip chip-strong">認可保育施設<span>${escapeHtml(vacancyLabel)}</span></li>` : ''}
              <li class="chip">${escapeHtml(areaLabel(data))}</li>
              <li class="chip">${totalCount}施設</li>
              <li class="chip chip-open">空きあり ${openCount}施設</li>
            </ul>
            ${expiryNotes.join('\n            ')}
            <p>大阪市${escapeHtml(areaLabel(data))}の保育施設${totalCount}施設について、0〜5歳クラス別の空き人数・自宅や駅からの直線距離・前月からの推移を地図と一覧で確認できます。</p>
            <p class="hero-note">企業主導型保育事業所（地域枠）は区ごとに公表時点が異なる場合があります。</p>
            <div class="hero-cta">
              <a class="cta" href="${OSAKA_PATH}"><span aria-hidden="true">📍</span>大阪市の地図を開く</a>
              <a class="cta-secondary" href="${GUIDE_PATH}">申込み・保活ガイド</a>
            </div>
          </article>
          <nav aria-labelledby="portal-wards-heading">
            <h3 id="portal-wards-heading">大阪市の区別空き状況</h3>
            <ul class="wards">
              ${data.wards.map((w) => `<li><a href="${wardPath(w)}">${escapeHtml(w.name)}</a></li>`).join('\n              ')}
            </ul>
          </nav>
        </section>

        <section class="guide-section" aria-labelledby="portal-links-heading">
          <h2 id="portal-links-heading">ガイド・このサイトについて</h2>
          <ul class="guide-list">
            <li><a href="${AI_GUIDE_PATH}">AI エージェント連携ガイド</a>：Meta Muse・Claude・ChatGPT などから駅や住所の徒歩時間で保育施設を探す方法</li>
            <li><a href="${ABOUT_PATH}">このサイトについて</a>：データの出典、毎月の反映サイクル、自動検証の仕組みと免責事項</li>
          </ul>
        </section>
      </main>
    </div>`;
}
