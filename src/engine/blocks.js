// Label building blocks. A regulation file (data/regulations/<id>.json) lists which blocks a market
// needs, in which order, and with which options; each block knows how to render itself and which
// product data it needs ("missing"). Adding a market is a JSON file, not new code.
import { UI } from '../shared/i18n.js';
import { h } from '../shared/shared.js';

const rv = (el) => { el.setAttribute('data-reveal', ''); return el; };
const section = (title, ...body) => rv(h('section', { class: 'lsec' }, h('h2', { class: 'lsec__t' }, title), h('div', { class: 'lsec__b' }, ...body)));
const pair = (term, value) => (value ? h('div', {}, h('dt', {}, term), h('dd', {}, value)) : null);

const normaliseLot = (s) => String(s || '').toUpperCase().replace(/[\s.\-_/]/g, '');

export function checkLot(ctx, raw) {
  const code = normaliseLot(raw);
  if (!/^\d[A-Z]\d{2}$/.test(code)) return { error: 'batchFormat' };
  const rec = ctx.lots[code];
  if (!rec) return { error: 'batchUnknown' };
  if (rec.product !== ctx.product.id) return { error: 'batchWrong' };
  return { code, rec };
}

export function fmtDate(s, lang) {
  if (!s) return '';
  const full = /^\d{4}-\d{2}-\d{2}$/.test(s);
  const d = new Date(full ? `${s}T00:00:00` : `${s}-01T00:00:00`);
  return new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'long', ...(full ? { day: 'numeric' } : {}) }).format(d);
}

export function makeCtx({ product, brand, reg, lang, lots = {}, lotCode = '' }) {
  const tr = (v) => (v && typeof v === 'object' ? v[lang] ?? v.en ?? '' : v ?? '');
  const ui = (k) => brand?.labels?.[lang]?.[k] ?? UI[lang]?.[k] ?? UI.en[k] ?? k;
  const ctx = { product, brand, reg, lang, lots, tr, ui, data: product[reg.data] || {}, lotCode: '', lotRec: null };
  const r = lotCode ? checkLot(ctx, lotCode) : {};
  if (r.rec) { ctx.lotCode = r.code; ctx.lotRec = r.rec; }
  return ctx;
}

export const FACTS = {
  net: { key: 'rowNet', name: 'Net content', get: (c) => c.data.netContent || c.product.size },
  shelf: { key: 'rowShelf', name: 'Shelf life', get: (c) => c.tr(c.data.shelfLife) },
  origin: { key: 'origin', name: 'Country of origin', get: (c) => c.tr(c.data.origin) },
  standard: { key: 'rowStandard', name: 'Applicable standard', get: (c) => c.data.standard }
};

export const ROWS = {
  registration: { key: 'rowRegistration', name: 'Registration number', get: (c) => c.data.registration },
  registrant: { key: 'rowRegistrant', name: 'Responsible company', get: (c) => c.data.registrant },
  responsible: { key: 'rowResponsible', name: 'In-country responsible person', get: (c) => c.data.responsible },
  manufacturer: { key: 'rowManufacturer', name: 'Manufacturer', get: (c) => c.data.manufacturer },
  origin: FACTS.origin,
  standard: FACTS.standard,
  license: { key: 'rowLicense', name: 'Manufacturing licence', get: (c) => c.data.manufacturer?.license },
  contact: { key: 'rowContact', name: 'Contact (phone / e-mail)', get: (c) => c.data.registrant?.contact }
};

const gaps = (c, defs, ids = []) => ids.filter((id) => defs[id] && !defs[id].get(c)).map((id) => defs[id].name);

const show = (c, v) => (v && typeof v === 'object' && 'name' in v
  ? h('span', {}, v.name, v.address && h('span', { class: 'lkv__addr' }, v.address))
  : c.tr(v));

export const steps = (c) => (c.data.usage ? [c.data.usage] : c.product.usage?.steps || []);
export const warnings = (c) => (c.data.warnings
  ? [...(c.data.warnings.critical || []), ...(c.data.warnings.other || [])]
  : c.product.usage?.warnings || []);
const empty = (cond, msg) => (cond ? [msg] : []);

export const BLOCKS = {
  identity: {
    label: 'Name, net content and key facts',
    render(c, cfg) {
      const p = c.product;
      const facts = (cfg.facts || []).map((id) => [c.ui(FACTS[id].key), FACTS[id].get(c)]).filter(([, v]) => v);
      return [
        h('p', { class: 'eyebrow' }, `${c.ui('labelTitle')} \u00b7 ${c.tr(c.reg.name)}`),
        h('h1', {}, c.data.name || c.tr(p.name)),
        !c.data.name && h('p', { class: 'lbl__sub' }, c.tr(p.subtitle)),
        facts.length > 0 && h('dl', { class: 'meta' }, facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
        cfg.lead && h('p', { class: 'lbl__note' }, c.ui('labelLead'))
      ];
    },
    missing: (c, cfg) => gaps(c, FACTS, cfg.requiredFacts)
  },

  composition: {
    label: 'Ingredients (INCI)',
    render(c, cfg) {
      const list = c.product.ingredients || [];
      if (!list.length) return null;
      const local = cfg.names === 'local';
      const text = list.map((i) => (local ? i[c.lang] || i.inci : i.inci)).join(c.lang === 'zh' ? '、' : ', ');
      const copy = h('button', {
        class: 'btn', type: 'button',
        onclick: async () => {
          try {
            await navigator.clipboard.writeText(text);
            copy.textContent = c.ui('copied');
            setTimeout(() => (copy.textContent = c.ui('copy')), 1600);
          } catch { /* clipboard unavailable */ }
        }
      }, c.ui('copy'));
      return section(c.ui('secComposition'), h('div', { class: 'linci' },
        h('p', {}, text),
        c.product.ingredientsNote && h('p', { class: 'lnote' }, c.tr(c.product.ingredientsNote)),
        !local && copy));
    },
    missing(c, cfg) {
      const list = c.product.ingredients || [];
      if (!list.length) return ['Ingredient list'];
      const n = cfg.names === 'local' ? list.filter((i) => !i[c.lang]).length : 0;
      return empty(n, `${n} ingredient name(s) not translated (${c.lang})`);
    }
  },

  batch: {
    label: 'Batch lookup',
    render(c) {
      const body = h('div', { class: 'lbatch' });
      const draw = () => body.replaceChildren(c.lotRec ? result() : form());
      const form = () => {
        const input = h('input', {
          class: 'gate__input', type: 'text', placeholder: c.ui('batchPlaceholder'), autocomplete: 'off', autocapitalize: 'characters',
          spellcheck: 'false', maxlength: '8', enterkeyhint: 'go', 'aria-label': c.ui('batchTitle'), value: c.lotCode
        });
        const error = h('p', { class: 'gate__error', role: 'alert' });
        const f = h('form', { class: 'lbatch__form', novalidate: true },
          h('p', { class: 'lbatch__lead' }, c.ui('batchLead')), input, error,
          h('button', { class: 'cta', type: 'submit' }, h('span', {}, c.ui('batchButton'))));
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          const r = checkLot(c, input.value);
          if (r.error) { error.textContent = c.ui(r.error); return; }
          c.lotCode = r.code;
          c.lotRec = r.rec;
          draw();
        });
        input.addEventListener('input', () => { error.textContent = ''; });
        return f;
      };
      const result = () => {
        const r = c.lotRec;
        const site = r.site && [r.site.name, r.site.city, c.tr(r.site.country)].filter(Boolean).join(c.lang === 'zh' ? '，' : ', ');
        return h('div', {},
          h('dl', { class: 'lkv' },
            pair(c.ui('batch'), c.lotCode),
            pair(c.ui('rowManufactured'), fmtDate(r.manufactured, c.lang)),
            pair(c.ui('rowBestBefore'), fmtDate(r.bestBefore, c.lang)),
            pair(c.ui('rowSite'), site)),
          h('button', { class: 'btn lbatch__change', type: 'button', onclick: () => { c.lotRec = null; draw(); } }, c.ui('batchChange')));
      };
      draw();
      return section(c.ui('batchTitle'), body);
    },
    missing: (c) => empty(!Object.values(c.lots).some((r) => r.product === c.product.id), 'No batch data for this product')
  },

  usage: {
    label: 'Directions for use',
    render(c) {
      const s = steps(c);
      return s.length ? section(c.ui('secUsage'), h('ol', { class: 'lsteps' }, s.map((x) => h('li', {}, c.tr(x))))) : null;
    },
    missing: (c) => empty(!steps(c).length, 'Directions for use')
  },

  warnings: {
    label: 'Warnings',
    render(c) {
      const w = warnings(c);
      return w.length ? section(c.ui('secWarnings'), h('ul', { class: 'lwarn' }, w.map((x) => h('li', {}, c.tr(x))))) : null;
    },
    missing: (c) => empty(!warnings(c).length, 'Warnings')
  },

  companies: {
    label: 'Companies, registration and origin',
    render(c, cfg) {
      const rows = (cfg.rows || []).map((id) => pair(c.ui(ROWS[id].key), show(c, ROWS[id].get(c)))).filter(Boolean);
      return rows.length ? section(c.ui('secCompanies'), h('dl', { class: 'lkv' }, rows)) : null;
    },
    missing: (c, cfg) => gaps(c, ROWS, cfg.requires)
  },

  recycling: {
    label: 'Recycling instructions',
    render(c) {
      const S = c.product.sustainability || {};
      if (!S.packaging?.length) return null;
      return section(c.ui('secRecycling'),
        h('dl', { class: 'lkv' }, S.packaging.map((x) => pair(c.tr(x.part), c.tr(x.material)))),
        (S.notes || []).map((n) => h('p', { class: 'lnote' }, c.tr(n))));
    },
    missing: (c) => empty(!c.product.sustainability?.packaging?.length, 'No recycling data')
  },

  footprint: {
    label: 'Environmental footprint',
    render(c) {
      const f = c.product.sustainability?.footprint || [];
      return f.length ? section(c.ui('secFootprint'), h('dl', { class: 'lkv' }, f.map((x) => pair(c.tr(x.label), c.tr(x.value))))) : null;
    },
    missing: (c) => empty(!c.product.sustainability?.footprint?.length, 'No footprint data')
  },

  notice: {
    label: 'Market notice (text from the regulation file)',
    render: (c) => (c.reg.notice ? rv(h('p', { class: 'lnote' }, c.tr(c.reg.notice))) : null),
    missing: (c) => empty(!c.reg.notice, 'Notice text in the regulation file')
  }
};

// Optional blocks can be switched off; required ones can't.
export const activeBlocks = (reg, hidden = []) => reg.blocks.filter((b) => BLOCKS[b.id] && (b.required || !hidden.includes(b.id)));

export const findGaps = (ctx, blocks) => blocks.flatMap((b) => BLOCKS[b.id].missing(ctx, b).map((item) => ({ block: b.id, item, required: !!b.required })));
