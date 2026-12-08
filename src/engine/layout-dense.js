// Compact one-screen layout (used by the Chinese label). Same data and blocks as the standard
// layout, arranged as in the original label-cn page.
import { h, brandMark } from '../shared/shared.js';
import { FACTS, ROWS, steps, warnings, checkLot, fmtDate } from './blocks.js';

const line = (term, value) => (value ? h('p', { class: 'cn__row' }, h('span', { class: 'cn__k' }, term), value) : null);
const company = (term, c) => c && h('div', { class: 'cn__co' }, h('h2', {}, term), h('p', {}, c.name), c.address && h('p', { class: 'cn__addr' }, c.address));

export function renderDense(ctx, blocks, { productPage, regionHref }) {
  const { ui, tr, data, product: p, reg } = ctx;
  const cfg = (id) => blocks.find((b) => b.id === id);
  const rows = cfg('companies')?.rows || [];
  const has = (id) => rows.includes(id);

  const row = (id) => {
    const v = ROWS[id].get(ctx);
    return id === 'registrant' || id === 'responsible' || id === 'manufacturer' ? company(ui(ROWS[id].key), v) : line(ui(ROWS[id].key), v && tr(v));
  };

  const cta = h('a', { class: 'cta', rel: 'noopener' }, h('span', {}, ui('toProduct')));
  const setCta = () => { cta.href = ctx.lotRec ? `${productPage}&lot=${ctx.lotCode}` : productPage; };

  function batchCell() {
    const box = h('div', { class: 'cn__batch' });
    const draw = () => { setCta(); box.replaceChildren(...(ctx.lotRec ? [result()] : [h('h2', {}, ui('batch')), form()])); };
    const form = () => {
      const input = h('input', { class: 'cn__input', type: 'text', placeholder: ui('batchPlaceholder'), autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '8', enterkeyhint: 'go', 'aria-label': ui('batch'), value: ctx.lotCode });
      const err = h('p', { class: 'cn__err', role: 'alert' });
      const f = h('form', { class: 'cn__form', novalidate: true }, h('div', { class: 'cn__inline' }, input, h('button', { class: 'cn__btn', type: 'submit' }, ui('batchButton'))), err);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const r = checkLot(ctx, input.value);
        if (r.error) { err.textContent = ui(r.error); return; }
        ctx.lotCode = r.code;
        ctx.lotRec = r.rec;
        draw();
      });
      input.addEventListener('input', () => { err.textContent = ''; });
      return f;
    };
    const result = () => {
      const r = ctx.lotRec;
      const site = r.site && [r.site.name, r.site.city, tr(r.site.country)].filter(Boolean).join('\uFF0C');
      return h('div', {},
        line(ui('batch'), ctx.lotCode), line(ui('rowManufactured'), fmtDate(r.manufactured, ctx.lang)), line(ui('rowBestBefore'), fmtDate(r.bestBefore, ctx.lang)), line(ui('rowSite'), site),
        h('button', { class: 'cn__link', type: 'button', onclick: () => { ctx.lotRec = null; draw(); } }, ui('batchChange')));
    };
    draw();
    return box;
  }
  setCta();

  const facts = (cfg('identity')?.facts || []).map((id) => line(ui(FACTS[id].key), FACTS[id].get(ctx)));
  const list = p.ingredients || [];
  const names = cfg('composition') ? list.map((i) => i[ctx.lang] || i.inci).join('\u3001') : '';
  const w = data.warnings;
  const usage = cfg('usage') ? steps(ctx) : [];
  const warn = cfg('warnings') ? warnings(ctx) : [];
  const crit = w ? w.critical || [] : [];
  const other = w ? w.other || [] : warn;

  const top = h('header', { class: 'cn__top' },
    h('span', { class: 'brand' }, brandMark(ctx.brand)),
    h('div', { class: 'cn__topend' }, h('span', { class: 'cn__badge' }, ui('labelTitle')), h('a', { class: 'cn__region', href: regionHref }, ui('changeRegion'))));

  return h('div', { class: 'cn' }, top,
    h('main', { class: 'cn__main' },
      h('div', {}, h('h1', { class: 'cn__name' }, data.name || tr(p.name)), has('registration') && data.registration && h('p', { class: 'cn__reg' }, `${ui('rowRegistration')} ${data.registration}`)),

      h('div', { class: 'cn__grid' },
        h('section', { class: 'cn__cell' }, has('registrant') && row('registrant'), has('responsible') && row('responsible')),
        h('section', { class: 'cn__cell' }, ['manufacturer', 'origin', 'standard', 'license'].filter(has).map(row)),
        h('section', { class: 'cn__cell' }, facts, cfg('batch') && batchCell())),

      names && h('section', { class: 'cn__wide' }, h('h2', {}, ui('secComposition')), h('p', { class: 'cn__ing' }, names)),

      h('div', { class: 'cn__two' },
        usage.length > 0 && h('section', {}, h('h2', {}, ui('secUsage')), usage.map((s) => h('p', {}, tr(s)))),
        (crit.length > 0 || other.length > 0) && h('section', {}, h('h2', {}, ui('secWarnings')),
          h('ul', { class: 'cn__warn' }, [...crit.map((t) => h('li', { class: 'is-key' }, tr(t))), ...other.map((t) => h('li', {}, tr(t)))]))),

      h('div', { class: 'cn__foot' }, cfg('notice') && reg.notice ? h('p', { class: 'cn__note' }, tr(reg.notice)) : h('span', {}), cta)));
}
