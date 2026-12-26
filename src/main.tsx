import { StrictMode } from 'react';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { createRoot } from 'react-dom/client';
import { loadDataset } from './lib/dataset';
import DatasetErrorScreen from './app/DatasetErrorScreen.tsx';
import App from './app/App.tsx';
import AppErrorScreen from './app/AppErrorScreen.tsx';
import { ErrorBoundary } from './app/ErrorBoundary.tsx';
import { parseMapLinkHash } from './app/map-link';
import { initTheme } from './app/theme';
import './index.css';

// 静的ページの地図リンクはフラグメントで受け取り、既存の共有URL形式で nuqs に渡す。
const mapLink = parseMapLinkHash(location.hash);
if (mapLink) {
  history.replaceState(history.state, '', mapLink.query || location.pathname);
}
const initialMobileView = mapLink?.mobileView ?? 'list';

initTheme();

const root = createRoot(document.getElementById('root')!);

loadDataset(document.querySelector<HTMLLinkElement>('#facilities-data')?.href ?? null).then(
  (data) => {
    root.render(
      <StrictMode>
        <ErrorBoundary fallback={({ error }) => <AppErrorScreen error={error} />}>
          <NuqsAdapter defaultOptions={{ history: 'replace', clearOnDefault: true }}>
            <App data={data} initialMobileView={initialMobileView} />
          </NuqsAdapter>
        </ErrorBoundary>
      </StrictMode>,
    );
  },
  (reason: unknown) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
    root.render(
      <StrictMode>
        <DatasetErrorScreen error={error} />
      </StrictMode>,
    );
  },
);
