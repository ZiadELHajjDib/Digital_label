import { FormEvent, useEffect, useMemo, useState } from 'react';
import { cleanId, getBrand, getLots, getProduct, getRegulation } from '../data';
import {
  activeBlocks,
  applyBrandTheme,
  buildContext,
  checkLot,
  factValue,
  formatDate,
  localize,
  rowValue,
  steps,
  warnings
} from '../engine';
import { ui } from '../i18n';
import type { Brand, LabelSelection, LocalizedText, LotRecord, Lots, Product, Regulation, RegulationBlock } from '../types';

type LabelState = {
  product: Product | null;
  brand: Brand | null;
  regulation: Regulation | null;
  lots: Lots;
  lang: string;
  hiddenBlocks: string[];
  lotCode: string;
};

const initialState: LabelState = {
  product: null,
  brand: null,
  regulation: null,
  lots: {},
  lang: 'en',
  hiddenBlocks: [],
  lotCode: ''
};

function parseSelection(params: URLSearchParams): LabelSelection {
  return {
    productId: cleanId(params.get('p')) || 'sauvage-edp',
    brandId: cleanId(params.get('b')),
    regulationId: cleanId(params.get('r')) || 'eu',
    lang: cleanId(params.get('l')) || '',
    lotCode: String(params.get('lot') || ''),
    hiddenBlocks: String(params.get('hide') || '')
      .split(',')
      .map(cleanId)
      .filter(Boolean)
  };
}

function displayValue(value: unknown, lang: string): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    if ('name' in value) {
      const company = value as { name?: string; address?: string };
      return [company.name, company.address].filter(Boolean).join(' - ');
    }
    return localize(value as Record<string, string>, lang);
  }
  return String(value);
}

function rowLabel(key: string, text: (value: string) => string): string {
  const map: Record<string, string> = {
    registration: 'rowRegistration',
    registrant: 'rowRegistrant',
    responsible: 'rowResponsible',
    manufacturer: 'rowManufacturer',
    origin: 'rowOrigin',
    standard: 'rowStandard',
    license: 'rowLicense',
    contact: 'rowContact'
  };
  return text(map[key] || key);
}

function factLabel(key: string, text: (value: string) => string): string {
  const map: Record<string, string> = {
    net: 'rowNet',
    shelf: 'rowShelf',
    origin: 'rowOrigin',
    standard: 'rowStandard'
  };
  return text(map[key] || key);
}

function splitWarnings(items: LocalizedText[]): { critical: LocalizedText[]; other: LocalizedText[] } {
  return {
    critical: [],
    other: items
  };
}

function sectionTitle(id: string, text: (value: string) => string): string {
  const map: Record<string, string> = {
    composition: 'sectionComposition',
    usage: 'sectionUsage',
    warnings: 'sectionWarnings',
    companies: 'sectionCompanies',
    recycling: 'sectionRecycling',
    footprint: 'sectionFootprint'
  };
  return text(map[id] || id);
}

export function LabelPage({ params }: { params: URLSearchParams }) {
  const [state, setState] = useState<LabelState>(initialState);
  const [bootError, setBootError] = useState('');
  const [lotInput, setLotInput] = useState('');
  const [lotRecord, setLotRecord] = useState<LotRecord | null>(null);
  const [lotError, setLotError] = useState('');

  useEffect(() => {
    let alive = true;
    const selection = parseSelection(params);

    (async () => {
      try {
        const product = await getProduct(selection.productId);
        const [regulation, brand, lots] = await Promise.all([
          getRegulation(selection.regulationId),
          getBrand(selection.brandId || cleanId(product.brand)),
          getLots()
        ]);
        if (!alive) return;

        const lang = [selection.lang, regulation.defaultLang].find((code) => regulation.languages.includes(code)) || regulation.languages[0];
        setState({
          product,
          brand,
          regulation,
          lots,
          lang,
          hiddenBlocks: selection.hiddenBlocks,
          lotCode: selection.lotCode
        });
        setLotInput(selection.lotCode || '');
      } catch (error) {
        if (!alive) return;
        setBootError(error instanceof Error ? error.message : 'Unknown loading error');
      }
    })();

    return () => {
      alive = false;
    };
  }, [params]);

  useEffect(() => {
    if (!state.brand || !state.regulation) return;
    applyBrandTheme(state.brand, Boolean(state.regulation.cjk));
  }, [state.brand, state.regulation]);

  const text = (key: string) => ui(state.lang, state.brand, key);

  const ctx = useMemo(() => {
    if (!(state.product && state.brand && state.regulation)) return null;
    return buildContext({
      product: state.product,
      brand: state.brand,
      regulation: state.regulation,
      lang: state.lang,
      lots: state.lots
    });
  }, [state.brand, state.lang, state.lots, state.product, state.regulation]);

  useEffect(() => {
    if (!ctx || !state.lotCode) return;
    const check = checkLot(ctx, state.lotCode);
    if (check.record) setLotRecord(check.record);
  }, [ctx, state.lotCode]);

  if (bootError) return <main className="v2-shell"><p className="v2-error">{bootError}</p></main>;
  if (!ctx || !state.product || !state.brand || !state.regulation) return <main className="v2-shell"><p>Loading label...</p></main>;

  const product = state.product;
  const brand = state.brand;
  const regulation = state.regulation;
  const lang = state.lang;

  const visibleBlocks = activeBlocks(regulation, state.hiddenBlocks);
  const productPage = '#/studio';

  const renderBatch = (block: RegulationBlock) => {
    void block;
    const onSubmit = (event: FormEvent) => {
      event.preventDefault();
      const result = checkLot(ctx, lotInput);
      if (result.error) {
        setLotError(text(result.error));
        setLotRecord(null);
        return;
      }
      setLotError('');
      setLotRecord(result.record || null);
      setLotInput(result.code || lotInput);
    };

    const site = lotRecord?.site
      ? [lotRecord.site.name, lotRecord.site.city, localize(lotRecord.site.country, lang)].filter(Boolean).join(', ')
      : '';

    return (
      <section key="batch" className="v2-label-section">
        <h2>{text('batchTitle')}</h2>
        {!lotRecord ? (
          <form onSubmit={onSubmit} className="v2-inline-form">
            <input
              value={lotInput}
              onChange={(event) => {
                setLotInput(event.currentTarget.value);
                setLotError('');
              }}
              placeholder={text('batchPlaceholder')}
            />
            <button type="submit">{text('batchButton')}</button>
            {lotError ? <p className="v2-bad">{lotError}</p> : null}
          </form>
        ) : (
          <div className="v2-list">
            <p><b>{text('rowBatch')}:</b> {lotInput}</p>
            <p><b>{text('rowManufactured')}:</b> {formatDate(lotRecord.manufactured, lang)}</p>
            <p><b>{text('rowBestBefore')}:</b> {formatDate(lotRecord.bestBefore, lang)}</p>
            <p><b>{text('rowSite')}:</b> {site}</p>
            <button type="button" onClick={() => setLotRecord(null)}>{text('batchChange')}</button>
          </div>
        )}
      </section>
    );
  };

  const renderBlock = (block: RegulationBlock) => {
    if (block.id === 'identity') {
      const facts = (block.facts || [])
        .map((factId) => ({ id: factId, value: factValue(ctx, factId) }))
        .filter((entry) => entry.value);
      return (
        <section key="identity" className="v2-label-section">
          <p className="v2-kicker">{regulation.id.toUpperCase()}</p>
          <h1>{String(ctx.data.name || localize(product.name, lang))}</h1>
          {!ctx.data.name ? <p>{localize(product.subtitle, lang)}</p> : null}
          {facts.length ? (
            <dl className="v2-facts">
              {facts.map((fact) => (
                <div key={fact.id}>
                  <dt>{factLabel(fact.id, text)}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </section>
      );
    }

    if (block.id === 'composition') {
      const ingredients = product.ingredients || [];
      if (!ingredients.length) return null;
      const useLocal = block.names === 'local';
      const separator = lang === 'zh' ? 'ã€' : ', ';
      const textValue = ingredients
        .map((item) => (useLocal ? String(item[lang] || item.inci) : item.inci))
        .join(separator);
      return (
        <section key="composition" className="v2-label-section">
          <h2>{sectionTitle(block.id, text)}</h2>
          <p>{textValue}</p>
        </section>
      );
    }

    if (block.id === 'companies') {
      const rows = (block.rows || [])
        .map((rowId) => ({ rowId, value: rowValue(ctx, rowId) }))
        .filter((entry) => entry.value);
      if (!rows.length) return null;
      return (
        <section key="companies" className="v2-label-section">
          <h2>{sectionTitle(block.id, text)}</h2>
          <dl className="v2-facts">
            {rows.map((row) => (
              <div key={row.rowId}>
                <dt>{rowLabel(row.rowId, text)}</dt>
                <dd>{displayValue(row.value, lang)}</dd>
              </div>
            ))}
          </dl>
        </section>
      );
    }

    if (block.id === 'usage') {
      const list = steps(ctx);
      if (!list.length) return null;
      return (
        <section key="usage" className="v2-label-section">
          <h2>{sectionTitle(block.id, text)}</h2>
          <ol>
            {list.map((item, index) => (
              <li key={`usage-${index}`}>{localize(item, lang)}</li>
            ))}
          </ol>
        </section>
      );
    }

    if (block.id === 'warnings') {
      const allWarnings = warnings(ctx);
      if (!allWarnings.length) return null;
      const groups = ctx.data.warnings
        ? {
            critical: ctx.data.warnings.critical || [],
            other: ctx.data.warnings.other || []
          }
        : splitWarnings(allWarnings);
      return (
        <section key="warnings" className="v2-label-section">
          <h2>{sectionTitle(block.id, text)}</h2>
          <ul>
            {groups.critical.map((item, index) => (
              <li key={`critical-${index}`}><b>{localize(item, lang)}</b></li>
            ))}
            {groups.other.map((item, index) => (
              <li key={`other-${index}`}>{localize(item, lang)}</li>
            ))}
          </ul>
        </section>
      );
    }

    if (block.id === 'batch') {
      return renderBatch(block);
    }

    if (block.id === 'recycling') {
      const rows = product.sustainability?.packaging || [];
      if (!rows.length) return null;
      return (
        <section key="recycling" className="v2-label-section">
          <h2>{sectionTitle(block.id, text)}</h2>
          <ul>
            {rows.map((item, index) => (
              <li key={`packaging-${index}`}>
                {localize(item.part, lang)} - {localize(item.material, lang)}
              </li>
            ))}
          </ul>
        </section>
      );
    }

    if (block.id === 'footprint') {
      const rows = product.sustainability?.footprint || [];
      if (!rows.length) return null;
      return (
        <section key="footprint" className="v2-label-section">
          <h2>{sectionTitle(block.id, text)}</h2>
          <ul>
            {rows.map((item, index) => (
              <li key={`footprint-${index}`}>
                {localize(item.label, lang)} - {localize(item.value, lang)}
              </li>
            ))}
          </ul>
        </section>
      );
    }

    if (block.id === 'notice') {
      const notice = localize(regulation.notice, lang);
      if (!notice) return null;
      return (
        <section key="notice" className="v2-label-section">
          <p>{notice}</p>
        </section>
      );
    }

    return null;
  };

  return (
    <main className="v2-shell v2-label">
      <header className="v2-top">
        <a href="#/studio">{text('backStudio')}</a>
        <p>{brand.name}</p>
      </header>

      {visibleBlocks.map(renderBlock)}

      <footer className="v2-panel">
        <a href={productPage} target="_blank" rel="noreferrer">{text('toProduct')}</a>
      </footer>
    </main>
  );
}
