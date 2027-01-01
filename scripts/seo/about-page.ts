import { ABOUT_PATH, AI_GUIDE_PATH, GUIDE_PATH, OSAKA_PATH, SITE_ROOT_PATH } from '../../src/lib/paths.ts';
import type { OgImageMeta } from './og-image.ts';
import { PORTAL_SITE_NAME, SITE_ORIGIN, escapeHtml, jsonLdScript, renderSocialMeta } from './site.ts';

export const ABOUT_LASTMOD = '2027-01-01';

const BREADCRUMB_NAME = 'このサイトについて';
const REPOSITORY_URL = 'https://github.com/takahudi/find-childcare';
const ISSUES_URL = `${REPOSITORY_URL}/issues`;

export function aboutPageMeta() {
  return {
    title: `${BREADCRUMB_NAME}｜${PORTAL_SITE_NAME}`,
    description:
      '自治体が公表する保育施設の空き情報を地図と一覧で調べやすくする非公式オープンデータ活用サイトについて。データの出典、自動検証の仕組み、誤りの報告窓口、免責事項とプライバシー方針をまとめています。',
    url: `${SITE_ORIGIN}${ABOUT_PATH}`,
  };
}

export function renderAboutPageHead(ogImage: OgImageMeta): string {
  const { title, description, url } = aboutPageMeta();
  const rootUrl = `${SITE_ORIGIN}${SITE_ROOT_PATH}`;
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'トップ', item: rootUrl },
      { '@type': 'ListItem', position: 2, name: BREADCRUMB_NAME, item: url },
    ],
  };
  const aboutPage = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: title,
    description,
    url,
    inLanguage: 'ja',
    dateModified: ABOUT_LASTMOD,
    isPartOf: { '@type': 'WebSite', name: PORTAL_SITE_NAME, url: rootUrl },
  };
  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    ...renderSocialMeta({ title, description, url, ogImage, siteName: PORTAL_SITE_NAME }),
    jsonLdScript(breadcrumb),
    jsonLdScript(aboutPage),
  ].join('\n    ');
}

const [PORTAL_LEAD, PORTAL_TAIL] = PORTAL_SITE_NAME.split(' ');

export function renderAboutPageBody(): string {
  return `<div class="ward-page">
      <header class="ward-topbar">
        <p class="ward-site"><a href="${SITE_ROOT_PATH}">${escapeHtml(PORTAL_LEAD)} <span>${escapeHtml(PORTAL_TAIL)}</span></a></p>
        <nav aria-label="パンくずリスト">
          <ol class="breadcrumb">
            <li><a href="${SITE_ROOT_PATH}">トップ</a></li>
            <li><a href="${ABOUT_PATH}" aria-current="page">${BREADCRUMB_NAME}</a></li>
          </ol>
        </nav>
      </header>
      <main class="ward-main guide-main">
        <section class="ward-hero" aria-labelledby="about-heading">
          <h1 id="about-heading">このサイトについて</h1>
          <p class="guide-lead">自治体が公開している保育施設の空き情報や施設一覧をもとに、0〜5歳クラス別の空き人数を地図と一覧で確認しやすくした非公式のオープンデータ活用サイトです。</p>
          <p class="guide-note">大阪市・各区役所などの自治体が運営する公式サイトではありません。利用申込みや最新の空き状況は、必ず各区の保健福祉センターまたは各施設へご確認ください。</p>
          <div class="hero-cta">
            <a class="cta" href="${OSAKA_PATH}"><span aria-hidden="true">📍</span>大阪市の空き状況マップを開く</a>
            <a class="cta-secondary" href="${SITE_ROOT_PATH}">対応自治体一覧</a>
          </div>
        </section>

        <section class="guide-section" id="sources" aria-labelledby="sources-heading">
          <h2 id="sources-heading">データの出典と反映サイクル</h2>
          <p>掲載している保育施設の空き人数・定員・開所時間・住所などは、自治体および各区役所が公表する一次資料をもとに整理しています。</p>
          <ul class="guide-list">
            <li><strong>認可保育施設（保育所・認定こども園・地域型保育事業）</strong>：大阪市および全24区が月1回公表する入所空き情報（PDF・Excel）と施設基本情報をもとに集計しています。</li>
            <li><strong>企業主導型保育事業所</strong>：各区または施設が公表する地域枠の空き情報をもとにしています。認可外保育施設のため、申込みは区役所ではなく施設との直接契約です。</li>
            <li><strong>公表時点の表示</strong>：区ごと・施設種別ごとに公表時点が異なる場合があるため、大阪市のマップ画面や区ページ・施設ページの上部とフッターに公表時点や出典リンクを明示しています。</li>
            <li><strong>地図と住所検索</strong>：背景地図には Protomaps Basemap / OpenStreetMap を使用し、自宅住所の検索には国土地理院の住所検索APIを利用しています。</li>
          </ul>
        </section>

        <section class="guide-section" id="verification" aria-labelledby="verification-heading">
          <h2 id="verification-heading">自動抽出・検証の仕組みと誤りの報告</h2>
          <p>公表資料は PDF や Excel など区ごとに書式が異なるため、データ生成パイプラインに複数の自動検証を組み込んで誤読や欠落を防いでいます。</p>
          <ul class="guide-list">
            <li><strong>スキーマ・不変条件の検証</strong>：全施設のデータ形式、年齢別の空き人数や共有枠・定員との整合、施設IDや参照資料の重複、所在地と区名・郵便番号の対応、大阪市域の緯度経度範囲などを毎回チェックしています。</li>
            <li><strong>前回スナップショットとの差分監査</strong>：直前の公開データと突き合わせ、区ごとの施設数の急減や空き情報の欠落、同一施設IDにおける定員・開所時間などの属性欠落、所在地や座標の急変を検出してから反映しています。</li>
            <li><strong>位置情報の照合</strong>：新規施設や所在地・座標が変わった施設について国土地理院の住所検索APIによるジオコーディング結果と施設座標を照合し、大きなずれがないかを確認しています（同じ丁目の他施設からの外れ値もあわせて検査しています）。</li>
          </ul>
          <p>ソースコードおよびデータ抽出・検証スクリプトは <a href="${REPOSITORY_URL}" rel="noreferrer">GitHub リポジトリ<span aria-hidden="true"> ↗</span></a> で公開しています。掲載内容の誤りや不具合にお気づきの際は、<a href="${ISSUES_URL}" rel="noreferrer">GitHub Issues<span aria-hidden="true"> ↗</span></a> からお知らせください。</p>
        </section>

        <section class="guide-section" id="disclaimer" aria-labelledby="disclaimer-heading">
          <h2 id="disclaimer-heading">免責事項とプライバシー</h2>
          <h3>免責事項</h3>
          <p>空き人数は各自治体が公表した時点の予定人数であり、申込みや入退所によって日々変動します。掲載情報の正確性・最新性の維持に努めていますが、内容の完全性を保証するものではありません。本サイトの利用や掲載情報にもとづく判断によって生じた損害について、運営者は責任を負いかねます。</p>
          <h3>プライバシー</h3>
          <ul class="guide-list">
            <li><strong>通常利用（ブラウザ上）</strong>：アカウント登録は不要で、氏名・メールアドレスなどの個人情報は収集していません。設定した自宅の位置・候補リスト・テーマ設定はブラウザの <code>localStorage</code> にのみ保存されます。住所検索を実行したときのみ、入力した住所文字列を国土地理院の住所検索APIへ送信します。</li>
            <li><strong>共有URLの利用時</strong>：候補リストの共有URL（<code>?list=...</code> など）を作成して開く場合、選択した施設IDや年齢などの絞り込み条件がURLクエリとしてアクセス先に含まれます。</li>
            <li><strong>AIエージェント連携（MCP）利用時</strong>：徒歩時間検索では出発地の座標を外部の徒歩ルート計算サービス（OSRMまたはGoogle Maps Routes API）へ送信し、丸めた座標をキャッシュキーとして一時キャッシュします。出発地（<code>origin</code>）に住所文字列を指定した場合は、その住所文字列を国土地理院の住所検索APIへ送信します。</li>
            <li><strong>アクセス計測</strong>：利用状況の把握のため、Cookie を使用しない Cloudflare Web Analytics によるアクセス計測を利用する場合があります。</li>
          </ul>
        </section>

        <section class="guide-section" aria-labelledby="about-links-heading">
          <h2 id="about-links-heading">関連ページ</h2>
          <ul class="guide-list">
            <li><a href="${SITE_ROOT_PATH}">対応自治体一覧（トップ）</a></li>
            <li><a href="${OSAKA_PATH}">大阪市の保育施設 空き状況マップ</a></li>
            <li><a href="${GUIDE_PATH}">大阪市の申込み・保活ガイド</a></li>
            <li><a href="${AI_GUIDE_PATH}">AI エージェント連携ガイド</a></li>
          </ul>
        </section>
      </main>
    </div>`;
}
