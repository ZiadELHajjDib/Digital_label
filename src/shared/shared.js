// Helpers shared by the batch-entry page (index) and the product page.

export const cleanId = (s) => (s || '').replace(/[^a-zA-Z0-9_-]/g, '');
export const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);

const APP_BASE = import.meta.env.BASE_URL || '/';
const runtimeBase = typeof window === 'undefined' ? null : new URL(APP_BASE || './', window.location.href);

export const localOrSafe = (u) => {
  if (typeof u !== 'string') return null;
  if (safeUrl(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return null;

  const normalized = u.startsWith('/') ? u.slice(1) : u;
  if (!runtimeBase) return normalized;
  return new URL(normalized, runtimeBase).href;
};

// Minimal DOM builder; text goes through textContent so data can never inject markup.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(c));
  }
  return el;
}

// System CJK fonts as fallback: Latin keeps the brand fonts, Chinese characters use fonts available on devices in China.
const CJK_SERIF = "'Songti SC','Noto Serif SC','Source Han Serif SC','STSong','SimSun'";
const CJK_SANS = "'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans SC','WenQuanYi Micro Hei'";

export function applyTheme(theme = {}, { cjk = false } = {}) {
  const map = {
    bg: '--bg', surface: '--surface', ink: '--ink', text: '--text', muted: '--muted', line: '--line',
    accent: '--accent', accentInk: '--accent-ink', fontDisplay: '--font-display', fontBody: '--font-body',
    stage: '--stage', brandTracking: '--brand-ls', brandWeight: '--brand-fw', brandSize: '--brand-fs', radius: '--radius', logoHeight: '--logo-h'
  };
  const style = document.documentElement.style;
  for (const [k, cssVar] of Object.entries(map)) if (theme[k]) style.setProperty(cssVar, theme[k]);
  // Houses with their own typographic/layout language opt into a skin (see skins.css).
  if (theme.skin) document.documentElement.dataset.skin = cleanId(theme.skin);
  if (cjk) {
    style.setProperty('--font-display', `${theme.fontDisplay || 'serif'}, ${CJK_SERIF}, serif`);
    style.setProperty('--font-body', `${theme.fontBody || 'sans-serif'}, ${CJK_SANS}, sans-serif`);
  }
  if (theme.bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg);
  const fonts = safeUrl(theme.fontsUrl);
  if (fonts) document.head.append(h('link', { rel: 'stylesheet', href: fonts }));
  // Self-hosted brand fonts: [{ family, src, weight, style }] from the brand file.
  const faces = (theme.fontFaces || []).map((f) => {
    const src = localOrSafe(f.src);
    const family = String(f.family || '').replace(/[^\w -]/g, '');
    if (!src || !family) return '';
    return `@font-face{font-family:"${family}";src:url("${src}");font-weight:${String(f.weight || '400').replace(/[^\d ]/g, '')};font-style:${f.style === 'italic' ? 'italic' : 'normal'};font-display:swap}`;
  }).join('');
  if (faces) document.head.append(h('style', {}, faces));
}

export async function loadBrand(brandId) {
  const r = await fetch(`data/brands/${brandId || 'maison'}.json`, { cache: 'no-store' });
  if (!r.ok) throw new Error('404');
  return r.json();
}

export function pickLang(brand) {
  const stored = localStorage.getItem('lang');
  return [stored, navigator.language?.slice(0, 2), brand.defaultLang].find((l) => l && brand.languages.includes(l)) || 'en';
}

export function brandMark(brand) {
  const logo = localOrSafe(brand.logo);
  if (!logo) return brand.name;
  // Masked so the logo follows currentColor (dark on light, light on dark).
  const ratio = Number(brand.logoRatio) || 3;
  return h('span', { class: 'brand__logo', role: 'img', 'aria-label': brand.name, style: `--logo:url("${logo}");--ratio:${ratio}` });
}
