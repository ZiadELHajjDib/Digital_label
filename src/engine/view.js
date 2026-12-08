// Generic digital label: product + house (brand) + regulation + language, all from the URL.
// view.html?p=<product>&b=<house>&r=<regulation>&l=<lang>&lot=<batch>&hide=<optional blocks>
import { h, cleanId, applyTheme, brandMark } from '../shared/shared.js';
import { getProduct, getBrand, getRegulation, getLots } from './catalog.js';
import { BLOCKS, makeCtx, activeBlocks } from './blocks.js';
import { renderDense } from './layout-dense.js';

const params = new URLSearchParams(location.search);
const root = document.getElementById('app');
const state = { product: null, brand: null, reg: null, lots: {}, lang: 'en', hidden: [] };

const ids = (s) => String(s || '').split(',').map(cleanId).filter(Boolean);

function observeReveals() {
  const items = [...root.querySelectorAll('[data-reveal]')];
  if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  items.forEach((el) => io.observe(el));
}

async function load() {
  try {
    const product = await getProduct(params.get('p'));
    const [reg, brand, lots] = await Promise.all([
      getRegulation(params.get('r') || 'eu'),
      getBrand(cleanId(params.get('b')) || cleanId(product.brand)),
      getLots()
    ]);
    Object.assign(state, { product, reg, brand, lots, hidden: ids(params.get('hide')) });
    state.lang = [params.get('l'), reg.defaultLang].find((l) => reg.languages.includes(l)) || reg.languages[0];
    applyTheme(brand.theme, { cjk: reg.cjk });
    render();
  } catch {
    root.replaceChildren(h('div', { class: 'error' }, h('div', {}, h('h1', {}, 'Label not found'), h('p', {}, 'Check the product, house and market of this link.'))));
  }
}

function render() {
  const { product, brand, reg, lang } = state;
  const ctx = makeCtx({ product, brand, reg, lang, lots: state.lots, lotCode: params.get('lot') });
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  document.title = `${ctx.ui('labelTitle')} \u00b7 ${ctx.data.name || ctx.tr(product.name)} \u00b7 ${brand.name}`;

  const sections = activeBlocks(reg, state.hidden);
  const b = cleanId(params.get('b')) || cleanId(product.brand);
  const productPage = `product.html?${new URLSearchParams({ p: product.id, b, m: reg.id === 'cn' ? 'cn' : 'eu' })}`;

  if (reg.layout === 'dense') {
    root.replaceChildren(renderDense(ctx, sections, { productPage, regionHref: `index.html?${new URLSearchParams({ p: product.id, b })}` }));
    return;
  }

  const rendered = sections.map((s) => BLOCKS[s.id].render(ctx, s));
  const cta = h('a', { class: 'cta lcta', href: productPage, rel: 'noopener', 'data-reveal': '' }, h('span', {}, ctx.ui('toProduct')));

  root.replaceChildren(h('div', { class: 'lbl-page' },
    h('header', { class: 'gate__top' },
      h('span', { class: 'brand' }, brandMark(brand)),
      reg.languages.length > 1 && h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' },
        reg.languages.map((l) => h('button', { type: 'button', 'aria-pressed': String(l === lang), onclick: () => { state.lang = l; render(); } }, l)))),
    h('main', { class: 'lbl' }, ...rendered, cta),
    h('footer', { class: 'gate__foot' }, ctx.tr(brand.tagline))));

  observeReveals();
}

load();
