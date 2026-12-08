import { useEffect, useMemo, useState } from 'react';
import { getBrand, getCatalog, getLots, getProduct, getRegulation } from '../data';
import { activeBlocks, buildContext, missingForBlock } from '../engine';
import { ui } from '../i18n';
import type { Brand, Catalog, LabelSelection, Lots, Product, Regulation } from '../types';

type DbState = {
  catalog: Catalog | null;
  products: Map<string, Product>;
  brands: Map<string, Brand>;
  regulations: Map<string, Regulation>;
  lots: Lots;
};

const emptyDb = (): DbState => ({
  catalog: null,
  products: new Map(),
  brands: new Map(),
  regulations: new Map(),
  lots: {}
});

const defaultSelection: LabelSelection = {
  productId: '',
  brandId: '',
  regulationId: '',
  lang: '',
  lotCode: '',
  hiddenBlocks: []
};

function localizeName(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const map = value as Record<string, string>;
    return map.en || map.fr || map.zh || Object.values(map)[0] || '';
  }
  return String(value);
}

export function StudioPage() {
  const [db, setDb] = useState<DbState>(emptyDb);
  const [selection, setSelection] = useState<LabelSelection>(defaultSelection);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const catalog = await getCatalog();
        const lots = await getLots();
        const [products, brands, regulations] = await Promise.all([
          Promise.all(catalog.products.map(async ({ id }) => [id, await getProduct(id)] as const)),
          Promise.all(catalog.brands.map(async ({ id }) => [id, await getBrand(id)] as const)),
          Promise.all(catalog.regulations.map(async ({ id }) => [id, await getRegulation(id)] as const))
        ]);

        if (!alive) return;

        const nextDb: DbState = {
          catalog,
          products: new Map(products),
          brands: new Map(brands),
          regulations: new Map(regulations),
          lots
        };

        const firstProduct = catalog.products[0]?.id || '';
        const defaultProduct = nextDb.products.get(firstProduct);
        const firstReg = catalog.regulations[0]?.id || '';
        const defaultReg = nextDb.regulations.get(firstReg);

        setDb(nextDb);
        setSelection({
          productId: firstProduct,
          brandId: defaultProduct?.brand || catalog.brands[0]?.id || '',
          regulationId: firstReg,
          lang: defaultReg?.defaultLang || 'en',
          lotCode: '',
          hiddenBlocks: []
        });
        setLoading(false);
      } catch (bootError) {
        if (!alive) return;
        setError(bootError instanceof Error ? bootError.message : 'Unknown loading error');
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const product = selection.productId ? db.products.get(selection.productId) || null : null;
  const brand = selection.brandId ? db.brands.get(selection.brandId) || null : null;
  const regulation = selection.regulationId ? db.regulations.get(selection.regulationId) || null : null;
  const lang = selection.lang || regulation?.defaultLang || 'en';
  const ready = Boolean(product && brand && regulation);

  const optionalBlocks = regulation?.blocks.filter((block) => !block.required) || [];
  const validHidden = selection.hiddenBlocks.filter((id) => optionalBlocks.some((block) => block.id === id));

  const analysis = useMemo(() => {
    if (!(product && brand && regulation)) return null;
    const blocks = activeBlocks(regulation, validHidden);
    const ctx = buildContext({
      product,
      brand,
      regulation,
      lang,
      lots: db.lots
    });
    const requiredGaps = blocks
      .filter((block) => block.required)
      .flatMap((block) => missingForBlock(ctx, block));
    return {
      requiredGaps,
      blockCount: blocks.length
    };
  }, [brand, db.lots, lang, product, regulation, validHidden]);

  const lotOptions = useMemo(
    () => Object.keys(db.lots).filter((code) => db.lots[code]?.product === selection.productId),
    [db.lots, selection.productId]
  );

  const labelHash = useMemo(() => {
    if (!(product && brand && regulation)) return '';
    const query = new URLSearchParams({
      p: product.id,
      b: selection.brandId,
      r: selection.regulationId,
      l: lang
    });
    if (selection.lotCode) query.set('lot', selection.lotCode);
    if (validHidden.length) query.set('hide', validHidden.join(','));
    return `#/label?${query.toString()}`;
  }, [brand, lang, product, regulation, selection.brandId, selection.lotCode, selection.regulationId, validHidden]);

  const previewUrl = labelHash ? `${window.location.pathname}${labelHash}` : '';
  const absoluteUrl = labelHash ? `${window.location.origin}${window.location.pathname}${labelHash}` : '';

  const patch = (next: Partial<LabelSelection>) => {
    setSelection((current) => ({ ...current, ...next }));
  };

  const onProductChange = (productId: string) => {
    const nextProduct = db.products.get(productId);
    patch({
      productId,
      brandId: nextProduct?.brand || selection.brandId,
      lotCode: ''
    });
  };

  const onRegulationChange = (regulationId: string) => {
    const nextRegulation = db.regulations.get(regulationId);
    patch({
      regulationId,
      lang: nextRegulation?.defaultLang || 'en',
      hiddenBlocks: []
    });
  };

  const toggleOptionalBlock = (id: string, visible: boolean) => {
    setSelection((current) => ({
      ...current,
      hiddenBlocks: visible
        ? current.hiddenBlocks.filter((value) => value !== id)
        : [...current.hiddenBlocks, id]
    }));
  };

  const copyLink = async () => {
    if (!absoluteUrl) return;
    await navigator.clipboard.writeText(absoluteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  if (loading) return <main className="v2-shell"><p>Loading catalog...</p></main>;
  if (error) return <main className="v2-shell"><p className="v2-error">{error}</p></main>;
  if (!db.catalog) return <main className="v2-shell"><p>No catalog found.</p></main>;

  const text = (key: string) => ui(lang, brand, key);

  return (
    <main className="v2-shell">
      <header className="v2-top">
        <div>
          <h1>{text('appTitle')}</h1>
          <p>{text('appSub')}</p>
        </div>
      </header>

      <section className="v2-panel">
        <label>
          <span>{text('product')}</span>
          <select value={selection.productId} onChange={(event) => onProductChange(event.currentTarget.value)}>
            {db.catalog.products.map(({ id }) => {
              const item = db.products.get(id);
              return (
                <option key={id} value={id}>
                  {localizeName(item?.name) || id}
                </option>
              );
            })}
          </select>
        </label>

        <label>
          <span>{text('house')}</span>
          <select value={selection.brandId} onChange={(event) => patch({ brandId: event.currentTarget.value })}>
            {db.catalog.brands.map(({ id, name }) => (
              <option key={id} value={id}>
                {name || id}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>{text('market')}</span>
          <select value={selection.regulationId} onChange={(event) => onRegulationChange(event.currentTarget.value)}>
            {db.catalog.regulations.map(({ id }) => {
              const item = db.regulations.get(id);
              return (
                <option key={id} value={id}>
                  {localizeName(item?.name) || id}
                </option>
              );
            })}
          </select>
        </label>

        <label>
          <span>{text('language')}</span>
          <select value={lang} onChange={(event) => patch({ lang: event.currentTarget.value })} disabled={!regulation}>
            {(regulation?.languages || ['en']).map((option) => (
              <option key={option} value={option}>
                {option.toUpperCase()}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>{text('lotPrefill')}</span>
          <select value={selection.lotCode} onChange={(event) => patch({ lotCode: event.currentTarget.value })}>
            <option value="">{text('lotCustomer')}</option>
            {lotOptions.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="v2-panel">
        <h2>{text('optionalBlocks')}</h2>
        {optionalBlocks.length === 0 ? <p>None</p> : null}
        <div className="v2-checks">
          {optionalBlocks.map((block) => {
            const visible = !selection.hiddenBlocks.includes(block.id);
            return (
              <label key={block.id} className="v2-check">
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={(event) => toggleOptionalBlock(block.id, event.currentTarget.checked)}
                />
                <span>{block.id}</span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="v2-panel">
        <h2>{text('status')}</h2>
        {!analysis ? (
          <p>-</p>
        ) : analysis.requiredGaps.length ? (
          <p className="v2-bad">
            {analysis.requiredGaps.length} {text('gaps')}
          </p>
        ) : (
          <p className="v2-ok">{text('ok')}</p>
        )}

        <div className="v2-actions">
          <button type="button" onClick={copyLink} disabled={!ready}>
            {copied ? text('copied') : text('copyLink')}
          </button>
          <a href={labelHash} target="_blank" rel="noreferrer">
            {text('openLabel')}
          </a>
          <button type="button" onClick={() => setShowPreview((value) => !value)} disabled={!ready}>
            {text('preview')}
          </button>
        </div>
        <input type="text" readOnly value={absoluteUrl} />
      </section>

      {showPreview && previewUrl ? (
        <section className="v2-panel">
          <iframe title="Label preview" src={previewUrl} className="v2-preview" />
        </section>
      ) : null}
    </main>
  );
}

