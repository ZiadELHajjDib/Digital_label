import { useEffect, useMemo, useState } from 'react';
import { LabelPage } from './pages/LabelPage';
import { StudioPage } from './pages/StudioPage';

type Route =
  | { view: 'studio' }
  | { view: 'label'; params: URLSearchParams };

function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  if (!raw.startsWith('/label')) return { view: 'studio' };
  const [, query = ''] = raw.split('?');
  return { view: 'label', params: new URLSearchParams(query) };
}

export function App() {
  const [hash, setHash] = useState(window.location.hash || '#/studio');

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash || '#/studio');
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const route = useMemo(() => parseRoute(hash), [hash]);

  if (route.view === 'label') {
    return <LabelPage params={route.params} />;
  }

  return <StudioPage />;
}

