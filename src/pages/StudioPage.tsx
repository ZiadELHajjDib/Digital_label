import type { CSSProperties } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { getBrand, getCatalog, getLots, getProduct, getRegulation } from '../data';
import { activeBlocks, buildContext, missingForBlock } from '../engine';
import type { LabelContext } from '../engine';
import type { Brand, Catalog, Lots, Product, Regulation, RegulationBlock } from '../types';

type DbState = {
  catalog: Catalog | null;
  products: Map<string, Product>;
  brands: Map<string, Brand>;
  regs: Map<string, Regulation>;
  lots: Lots;
};

type StudioState = {
  step: number;
  productId: string;
  brandId: string;
  brandTouched: boolean;
  regId: string;
  lang: string;
  lotCode: string;
  hidden: string[];
};

type AnalysisGap = {
  block: string;
  item: string;
  required: boolean;
};

const STEPS = [
  { id: 'product', title: 'Product', sub: 'Item to label' },
  { id: 'house', title: 'House', sub: 'Brand identity' },
  { id: 'market', title: 'Market', sub: 'Regulation, language' },
  { id: 'content', title: 'Content', sub: 'Blocks, batch' },
  { id: 'review', title: 'Review', sub: 'Checks, preview' }
];

const BLOCK_LABELS: Record<string, string> = {
  identity: 'Name, net content and key facts',
  composition: 'Ingredients (INCI)',
  batch: 'Batch lookup',
  usage: 'Directions for use',
  warnings: 'Warnings',
  companies: 'Companies, registration and origin',
  recycling: 'Recycling instructions',
  footprint: 'Environmental footprint',
  notice: 'Market notice (text from the regulation file)'
};

const FACT_LABELS: Record<string, string> = {
  net: 'Net content',
  shelf: 'Shelf life',
  origin: 'Country of origin',
  standard: 'Applicable standard'
};

const ROW_LABELS: Record<string, string> = {
  registration: 'Registration number',
  registrant: 'Responsible company',
  responsible: 'In-country responsible person',
  manufacturer: 'Manufacturer',
  origin: 'Country of origin',
  standard: 'Applicable standard',
  license: 'Manufacturing licence',
  contact: 'Contact (phone / e-mail)'
};

const GAP_LABELS: Record<string, string> = {
  ingredients: 'Ingredient list',
  usage: 'Directions for use',
  warnings: 'Warnings',
  batch: 'No batch data for this product',
  recycling: 'No recycling data',
  footprint: 'No footprint data',
  notice: 'Notice text in the regulation file'
};

const DRAFT_KEY = 'labelStudio.draft.v1';
const defaultDb = (): DbState => ({ catalog: null, products: new Map(), brands: new Map(), regs: new Map(), lots: {} });
const initialState = (): StudioState => ({ step: 0, productId: '', brandId: '', brandTouched: false, regId: '', lang: '', lotCode: '', hidden: [] });

const runtimeBase =
  typeof window === 'undefined'
    ? null
    : new URL(import.meta.env.BASE_URL || './', window.location.href);

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const toEnglish = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'object') {
    const localized = value as Record<string, unknown>;
    if (typeof localized.en === 'string') return localized.en;
    const first = Object.values(localized)[0];
    return typeof first === 'string' ? first : '';
  }
  return String(value);
};

function localOrSafe(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;

  const normalized = value.startsWith('/') ? value.slice(1) : value;
  if (!runtimeBase) return normalized;
  return new URL(normalized, runtimeBase).href;
}

function gapLabel(item: string): string {
  if (item.startsWith('fact:')) {
    const id = item.slice(5);
    return FACT_LABELS[id] || id;
  }
  if (item.startsWith('row:')) {
    const id = item.slice(4);
    return ROW_LABELS[id] || id;
  }
  return GAP_LABELS[item] || item;
}

function findGaps(ctx: LabelContext, blocks: RegulationBlock[]): AnalysisGap[] {
  return blocks.flatMap((block) =>
    missingForBlock(ctx, block).map((item) => ({
      block: block.id,
      item: gapLabel(item),
      required: Boolean(block.required)
    }))
  );
}

function restoreDraft(db: DbState): StudioState {
  let saved: Partial<StudioState> | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null') as Partial<StudioState> | null;
  } catch {
    saved = null;
  }

  if (!saved) return initialState();

  const restored = initialState();
  const reg = saved.regId ? db.regs.get(saved.regId) : null;

  restored.step = Number.isInteger(saved.step) ? clamp(Number(saved.step), 0, STEPS.length - 1) : 0;
  restored.productId = saved.productId && db.products.has(saved.productId) ? saved.productId : '';
  restored.brandId = saved.brandId && db.brands.has(saved.brandId) ? saved.brandId : '';
  restored.brandTouched = Boolean(saved.brandTouched);
  restored.regId = reg ? String(saved.regId) : '';
  restored.lang = reg && saved.lang && reg.languages.includes(saved.lang) ? saved.lang : reg ? reg.defaultLang : '';
  restored.hidden = Array.isArray(saved.hidden) && reg
    ? saved.hidden.filter((id) => reg.blocks.some((block) => block.id === id && !block.required))
    : [];
  restored.lotCode = saved.lotCode && db.lots[saved.lotCode]?.product === restored.productId ? saved.lotCode : '';

  return restored;
}

function Logo({ brand, height = 22, color = 'currentColor' }: { brand: Brand | null | undefined; height?: number; color?: string }) {
  const src = localOrSafe(brand?.logo);
  if (!src) return <span className="logo-text">{brand?.name}</span>;

  return (
    <span
      className="logo"
      role="img"
      aria-label={brand?.name || 'Brand'}
      style={
        {
          '--logo': `url("${src}")`,
          '--ratio': Number(brand?.logoRatio) || 3,
          '--h': `${height}px`,
          '--c': color
        } as CSSProperties
      }
    />
  );
}

function Dot({ tone, text }: { tone: 'ok' | 'bad' | 'warn' | 'idle'; text: string }) {
  return (
    <span className={`state state--${tone}`}>
      <i />
      {text}
    </span>
  );
}

export function StudioPage() {
  const [db, setDb] = useState<DbState>(() => defaultDb());
  const [state, setState] = useState<StudioState>(() => initialState());
  const [bootError, setBootError] = useState('');
  const [bootDone, setBootDone] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const catalog = await getCatalog();
        const lots = await getLots();
        const [products, brands, regs] = await Promise.all([
          Promise.all(catalog.products.map(async ({ id }) => [id, await getProduct(id)] as const)),
          Promise.all(catalog.brands.map(async ({ id }) => [id, await getBrand(id)] as const)),
          Promise.all(catalog.regulations.map(async ({ id }) => [id, await getRegulation(id)] as const))
        ]);

        if (!alive) return;

        const nextDb: DbState = {
          catalog,
          products: new Map(products),
          brands: new Map(brands),
          regs: new Map(regs),
          lots
        };
        setDb(nextDb);
        setState(restoreDraft(nextDb));
        setBootDone(true);
      } catch (error: unknown) {
        if (!alive) return;
        const message = error instanceof Error ? error.message : 'unknown error';
        setBootError(`Could not load the catalog: ${message}`);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!bootDone) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors.
    }
  }, [bootDone, state]);

  useEffect(() => {
    if (!previewOpen) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreviewOpen(false);
    };

    document.body.classList.add('is-modal');
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.classList.remove('is-modal');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [previewOpen]);

  const product = state.productId ? db.products.get(state.productId) || null : null;
  const brand = state.brandId ? db.brands.get(state.brandId) || null : null;
  const reg = state.regId ? db.regs.get(state.regId) || null : null;
  const ready = Boolean(product && brand && reg);

  const analysis = useMemo(() => {
    if (!(product && brand && reg)) return null;
    const blocks = activeBlocks(reg, state.hidden);
    const ctx = buildContext({
      product,
      brand,
      regulation: reg,
      lang: state.lang,
      lots: db.lots
    });
    const gaps = findGaps(ctx, blocks);
    return {
      blocks,
      gaps,
      required: gaps.filter((gap) => gap.required),
      optional: gaps.filter((gap) => !gap.required)
    };
  }, [brand, db.lots, product, reg, state.hidden, state.lang]);

  const labelUrl = useMemo(() => {
    if (!(ready && reg)) return '';
    const query = new URLSearchParams({
      p: state.productId,
      b: state.brandId,
      r: state.regId,
      l: state.lang || reg.defaultLang
    });
    if (state.lotCode) query.set('lot', state.lotCode);
    if (state.hidden.length) query.set('hide', state.hidden.join(','));
    return `view.html?${query.toString()}`;
  }, [ready, reg, state.brandId, state.hidden, state.lang, state.lotCode, state.productId, state.regId]);

  const absoluteUrl = useMemo(() => (labelUrl ? new URL(labelUrl, window.location.href).href : ''), [labelUrl]);
  const stepDone = [Boolean(product), Boolean(brand), Boolean(reg), Boolean(product && reg), false];

  const houseName = (id: string) => db.catalog?.brands.find((item) => item.id === id)?.name || id;
  const patch = (next: Partial<StudioState>) => setState((current) => ({ ...current, ...next }));

  const pickProduct = (id: string) => {
    const selected = db.products.get(id);
    setState((current) => ({
      ...current,
      productId: id,
      lotCode: '',
      ...(current.brandTouched ? {} : { brandId: selected?.brand || '' })
    }));
  };

  const pickBrand = (id: string) => patch({ brandId: id, brandTouched: true });
  const pickReg = (id: string) => {
    const selected = db.regs.get(id);
    patch({ regId: id, lang: selected?.defaultLang || '', hidden: [] });
  };
  const go = (nextStep: number) => patch({ step: clamp(nextStep, 0, STEPS.length - 1) });

  const toggleBlock = (id: string, enabled: boolean) => {
    setState((current) => ({
      ...current,
      hidden: enabled ? current.hidden.filter((value) => value !== id) : [...current.hidden, id]
    }));
  };

  const resetDraft = () => {
    if ((state.productId || state.regId) && !window.confirm('Discard the current draft and start a new one?')) return;
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // Ignore storage errors.
    }
    setState(initialState());
  };

  const openPreview = () => {
    if (!ready) return;
    setPreviewDevice('mobile');
    setPreviewOpen(true);
  };
  const closePreview = () => setPreviewOpen(false);

  const copyLink = async () => {
    if (!absoluteUrl) return;
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard errors.
    }
  };

  if (bootError) return <p className="boot">{bootError}</p>;
  if (!db.catalog) return <p className="boot">Loading...</p>;

  const lotsForProduct = Object.keys(db.lots).filter((code) => db.lots[code]?.product === state.productId);
  const regBlocks = reg ? reg.blocks.filter((block) => Boolean(BLOCK_LABELS[block.id])) : [];
  const currentStep = STEPS[state.step];
  const lastStep = state.step === STEPS.length - 1;
  const requiredGaps = analysis?.required || [];

  return (
    <>
      <div className="app">
        <header className="top">
          <b className="top__name">Label Studio</b>
          <span className="top__sub">Digital labelling</span>
          <span className="top__state">Draft saved automatically</span>
          <button type="button" className="link" onClick={resetDraft}>
            New draft
          </button>
        </header>

        <div className="layout">
          <nav className="steps" aria-label="Steps">
            {STEPS.map((step, index) => (
              <button
                key={step.id}
                type="button"
                className={`step${index === state.step ? ' is-current' : ''}${stepDone[index] ? ' is-done' : ''}`}
                aria-current={index === state.step ? 'step' : undefined}
                onClick={() => go(index)}
              >
                <span className="step__n">{String(index + 1).padStart(2, '0')}</span>
                <span className="step__t">
                  <b>{step.title}</b>
                  <small>{step.sub}</small>
                </span>
              </button>
            ))}
          </nav>

          <main className="main">
            <section className="page">
              <header className="page__head">
                <h1>{currentStep.title}</h1>
                <p>
                  {state.step === 0 && 'Select the item to label. Product data comes from the connected source.'}
                  {state.step === 1 && 'The content is identical for every house. Only the design changes: logo, typography and colours.'}
                  {state.step === 2 && 'The regulation sets the mandatory blocks, their order and the label language.'}
                  {state.step === 3 && 'Mandatory blocks are set by the regulation. Optional blocks can be removed from the label.'}
                  {state.step === 4 && 'Check the selection and the data before previewing the label.'}
                </p>
              </header>

              {state.step === 0 && (
                <div className="list list--product" role="radiogroup">
                  <div className="list__head">
                    <span />
                    <span />
                    <span>Product</span>
                    <span>Reference</span>
                    <span>Category</span>
                  </div>
                  {db.catalog.products.map(({ id }) => {
                    const item = db.products.get(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`row${id === state.productId ? ' is-on' : ''}`}
                        role="radio"
                        aria-checked={id === state.productId}
                        aria-label={toEnglish(item?.name)}
                        onClick={() => pickProduct(id)}
                      >
                        <span className="radio" />
                        <span className="thumb">{item?.image ? <img src={localOrSafe(item.image) || undefined} alt="" /> : null}</span>
                        <span className="cell">
                          <b>{toEnglish(item?.name)}</b>
                          <small>{[toEnglish(item?.subtitle), item?.size].filter(Boolean).join(' - ')}</small>
                        </span>
                        <span className="cell cell--mono">{id}</span>
                        <span className="cell">{toEnglish(item?.category)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {state.step === 1 && (
                <>
                  <div className="list list--house" role="radiogroup">
                    <div className="list__head">
                      <span />
                      <span>Preview</span>
                      <span>House</span>
                      <span>Palette</span>
                      <span>Typography</span>
                    </div>
                    {db.catalog.brands.map(({ id, name }) => {
                      const item = db.brands.get(id);
                      const theme = item?.theme || {};
                      const swatches = [theme.bg, theme.ink, theme.accent, theme.muted].filter(
                        (color): color is string => Boolean(color)
                      );
                      const family = String(theme.fontDisplay || '')
                        .split(',')[0]
                        .replace(/['"]/g, '')
                        .trim();
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`row${id === state.brandId ? ' is-on' : ''}`}
                          role="radio"
                          aria-checked={id === state.brandId}
                          aria-label={name || id}
                          onClick={() => pickBrand(id)}
                        >
                          <span className="radio" />
                          <span className="stage" style={{ background: theme.bg || '#fff', color: theme.ink || '#000' }}>
                            <Logo brand={item} height={Math.min(parseInt(String(theme.logoHeight || '20'), 10) || 20, 28)} />
                          </span>
                          <span className="cell">
                            <b>{name || id}</b>
                          </span>
                          <span className="swatches">
                            {swatches.map((color) => (
                              <i key={color} style={{ background: color }} title={color} />
                            ))}
                          </span>
                          <span className="cell">{family}</span>
                        </button>
                      );
                    })}
                  </div>
                  {state.productId && product?.brand !== state.brandId ? (
                    <p className="note">Default house for this product: {houseName(product?.brand || '')}.</p>
                  ) : null}
                </>
              )}

              {state.step === 2 && (
                <>
                  <div className="list list--market" role="radiogroup">
                    <div className="list__head">
                      <span />
                      <span>Market</span>
                      <span>Languages</span>
                      <span>Blocks</span>
                      <span>Rules</span>
                    </div>
                    {db.catalog.regulations.map(({ id }) => {
                      const item = db.regs.get(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`row${id === state.regId ? ' is-on' : ''}`}
                          role="radio"
                          aria-checked={id === state.regId}
                          aria-label={toEnglish(item?.name)}
                          onClick={() => pickReg(id)}
                        >
                          <span className="radio" />
                          <span className="cell">
                            <b>{toEnglish(item?.name)}</b>
                          </span>
                          <span className="cell cell--mono">{(item?.languages || []).map((value: string) => value.toUpperCase()).join(' - ')}</span>
                          <span className="cell">
                            {(item?.blocks || []).filter((block) => block.required).length} mandatory of {(item?.blocks || []).length}
                          </span>
                          <span className="cell cell--muted">{item?.status}</span>
                        </button>
                      );
                    })}
                  </div>
                  {reg && reg.languages.length > 1 ? (
                    <div className="field">
                      <span className="field__label">Label language</span>
                      <div className="tabs" role="group" aria-label="Label language">
                        {reg.languages.map((lang) => (
                          <button key={lang} type="button" aria-pressed={lang === state.lang} onClick={() => patch({ lang })}>
                            {lang.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              )}

              {state.step === 3 && (
                <>
                  {!product || !reg ? (
                    <p className="empty">Select a product and a market first.</p>
                  ) : (
                    <>
                      <table className="table">
                        <thead>
                          <tr>
                            {['Show', 'Block', 'Rule', 'Data'].map((title) => (
                              <th key={title}>{title}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {regBlocks.map((block) => {
                            const enabled = block.required || !state.hidden.includes(block.id);
                            const gaps = enabled ? (analysis?.gaps || []).filter((gap) => gap.block === block.id) : [];
                            const hasRequired = gaps.some((gap) => gap.required);
                            return (
                              <tr key={block.id} className={enabled ? '' : 'is-off'}>
                                <td className="td-check">
                                  <input
                                    type="checkbox"
                                    checked={enabled}
                                    disabled={block.required}
                                    aria-label={`Show ${BLOCK_LABELS[block.id] || block.id}`}
                                    onChange={(event) => toggleBlock(block.id, event.currentTarget.checked)}
                                  />
                                </td>
                                <td>{BLOCK_LABELS[block.id] || block.id}</td>
                                <td className="td-rule">{block.required ? 'Mandatory' : 'Optional'}</td>
                                <td>
                                  {!enabled ? (
                                    <span className="muted">Hidden</span>
                                  ) : gaps.length ? (
                                    <Dot tone={hasRequired ? 'bad' : 'warn'} text={gaps.map((gap) => gap.item).join(', ')} />
                                  ) : (
                                    <Dot tone="ok" text="Complete" />
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>

                      <div className="field">
                        <label className="field__label" htmlFor="lot">
                          Batch number
                        </label>
                        <select id="lot" value={state.lotCode} onChange={(event) => patch({ lotCode: event.currentTarget.value })}>
                          <option value="">Entered by the customer</option>
                          {lotsForProduct.map((code) => (
                            <option key={code} value={code}>
                              Pre-filled: {code}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </>
              )}

              {state.step === 4 && (
                <>
                  <table className="table table--kv">
                    <tbody>
                      <tr>
                        <th>Product</th>
                        <td>{product ? toEnglish(product.name) : <span className="muted">Not selected</span>}</td>
                      </tr>
                      <tr>
                        <th>House</th>
                        <td>{brand ? houseName(state.brandId) : <span className="muted">Not selected</span>}</td>
                      </tr>
                      <tr>
                        <th>Market</th>
                        <td>{reg ? `${toEnglish(reg.name)} - ${state.lang.toUpperCase()}` : <span className="muted">Not selected</span>}</td>
                      </tr>
                      <tr>
                        <th>Blocks</th>
                        <td>{analysis ? `${analysis.blocks.length} on the label` : <span className="muted">Not selected</span>}</td>
                      </tr>
                      <tr>
                        <th>Batch</th>
                        <td>{state.lotCode || 'Entered by the customer'}</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="field">
                    <span className="field__label">Data checks</span>
                    {!analysis ? (
                      <p className="empty">Select a product and a market to run the checks.</p>
                    ) : (
                      <ul className="checks">
                        {analysis.required.length === 0 ? (
                          <li>
                            <Dot tone="ok" text="All mandatory data is available." />
                          </li>
                        ) : null}
                        {analysis.required.map((gap) => (
                          <li key={`required-${gap.block}-${gap.item}`}>
                            <Dot tone="bad" text={`Missing: ${gap.item}`} />
                          </li>
                        ))}
                        {analysis.optional.map((gap) => (
                          <li key={`optional-${gap.block}-${gap.item}`}>
                            <Dot tone="warn" text={`${BLOCK_LABELS[gap.block] || gap.block}: ${gap.item}`} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {ready ? (
                    <div className="field">
                      <span className="field__label">Label link (QR code target)</span>
                      <div className="linkrow">
                        <input type="text" readOnly value={absoluteUrl} aria-label="Label link" />
                        <button type="button" className="btn" onClick={copyLink}>
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                        <a className="btn" href={labelUrl} target="_blank" rel="noopener">
                          Open
                        </a>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </section>

            <footer className="nav">
              <button type="button" className="btn" disabled={state.step === 0} onClick={() => go(state.step - 1)}>
                Back
              </button>
              {lastStep ? (
                <button type="button" className="btn btn--primary" disabled={!ready} onClick={openPreview}>
                  Preview label
                </button>
              ) : (
                <button type="button" className="btn btn--primary" onClick={() => go(state.step + 1)}>
                  Continue
                </button>
              )}
            </footer>
          </main>

          <aside className="sum">
            <h2>Summary</h2>
            <dl>
              <div className="sum__row">
                <dt>Product</dt>
                <dd>{product ? toEnglish(product.name) : <span className="muted">-</span>}</dd>
              </div>
              <div className="sum__row">
                <dt>House</dt>
                <dd>{brand ? <Logo brand={brand} height={13} /> : <span className="muted">-</span>}</dd>
              </div>
              <div className="sum__row">
                <dt>Market</dt>
                <dd>{reg ? `${toEnglish(reg.name)} - ${state.lang.toUpperCase()}` : <span className="muted">-</span>}</dd>
              </div>
              <div className="sum__row">
                <dt>Blocks</dt>
                <dd>{analysis ? String(analysis.blocks.length) : <span className="muted">-</span>}</dd>
              </div>
            </dl>
            <div className="sum__status">
              {!ready ? (
                <Dot tone="idle" text="Selection incomplete" />
              ) : requiredGaps.length ? (
                <Dot tone="bad" text={`${requiredGaps.length} mandatory data gap${requiredGaps.length > 1 ? 's' : ''}`} />
              ) : (
                <Dot tone="ok" text="Mandatory data complete" />
              )}
            </div>
            <button type="button" className="btn btn--primary btn--block" disabled={!ready} onClick={openPreview}>
              Preview label
            </button>
            {!ready ? <p className="hint">Available once product, house and market are selected.</p> : null}
          </aside>
        </div>
      </div>

      {previewOpen ? (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Label preview">
          <div className="modal__bar">
            <div className="modal__title">
              <b>{product ? toEnglish(product.name) : ''}</b>
              <span>{brand && reg ? `${houseName(state.brandId)} - ${toEnglish(reg.name)} - ${state.lang.toUpperCase()}` : ''}</span>
              {requiredGaps.length > 0 ? (
                <Dot tone="bad" text={`${requiredGaps.length} data gap${requiredGaps.length > 1 ? 's' : ''}`} />
              ) : null}
            </div>

            <div className="tabs" role="group" aria-label="Device">
              <button type="button" aria-pressed={previewDevice === 'mobile'} onClick={() => setPreviewDevice('mobile')}>
                Mobile
              </button>
              <button type="button" aria-pressed={previewDevice === 'desktop'} onClick={() => setPreviewDevice('desktop')}>
                Desktop
              </button>
            </div>

            <div className="modal__actions">
              <a className="btn" href={labelUrl} target="_blank" rel="noopener">
                Open in new tab
              </a>
              <button type="button" className="btn btn--primary" onClick={closePreview}>
                Close
              </button>
            </div>
          </div>

          <div className="stage-wrap" data-device={previewDevice}>
            <div className="device">
              <div className="device__bar">{absoluteUrl.replace(/^https?:\/\//, '')}</div>
              <iframe src={labelUrl} title="Label preview" />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
