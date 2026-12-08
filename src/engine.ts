import type { Brand, LabelPayload, LocalizedText, LotRecord, Lots, Product, Regulation, RegulationBlock } from './types';

type ThemeMap = Record<string, string>;

const THEME_KEYS: ThemeMap = {
  bg: '--bg',
  surface: '--surface',
  ink: '--ink',
  text: '--text',
  muted: '--muted',
  line: '--line',
  accent: '--accent',
  accentInk: '--accent-ink',
  fontDisplay: '--font-display',
  fontBody: '--font-body',
  stage: '--stage',
  radius: '--radius',
  logoHeight: '--logo-h'
};

export type LabelContext = {
  product: Product;
  brand: Brand;
  regulation: Regulation;
  lang: string;
  data: LabelPayload;
  lots: Lots;
};

export function localize(value: LocalizedText, lang: string): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[lang] ?? value.en ?? Object.values(value)[0] ?? '';
}

export function applyBrandTheme(brand: Brand, cjk = false): void {
  const theme = brand.theme || {};
  const style = document.documentElement.style;
  Object.entries(THEME_KEYS).forEach(([key, cssVar]) => {
    const value = theme[key as keyof typeof theme];
    if (typeof value === 'string' && value) style.setProperty(cssVar, value);
  });
  document.documentElement.dataset.skin = theme.skin || '';

  if (cjk) {
    const display = theme.fontDisplay || 'serif';
    const body = theme.fontBody || 'sans-serif';
    style.setProperty('--font-display', `${display}, "Songti SC", "Noto Serif SC", serif`);
    style.setProperty('--font-body', `${body}, "PingFang SC", "Noto Sans SC", sans-serif`);
  }
}

export function getLabelData(product: Product, regulation: Regulation): LabelPayload {
  const raw = product[regulation.data];
  if (raw && typeof raw === 'object') return raw as LabelPayload;
  return {};
}

export function buildContext(input: {
  product: Product;
  brand: Brand;
  regulation: Regulation;
  lang: string;
  lots: Lots;
}): LabelContext {
  return {
    ...input,
    data: getLabelData(input.product, input.regulation)
  };
}

export function activeBlocks(regulation: Regulation, hidden: string[]): RegulationBlock[] {
  return regulation.blocks.filter((block) => block.required || !hidden.includes(block.id));
}

export function steps(ctx: LabelContext): LocalizedText[] {
  if (ctx.data.usage) return [ctx.data.usage];
  return ctx.product.usage?.steps || [];
}

export function warnings(ctx: LabelContext): LocalizedText[] {
  if (ctx.data.warnings) {
    return [...(ctx.data.warnings.critical || []), ...(ctx.data.warnings.other || [])];
  }
  return ctx.product.usage?.warnings || [];
}

export function factValue(ctx: LabelContext, id: string): string {
  switch (id) {
    case 'net':
      return String(ctx.data.netContent || ctx.product.size || '');
    case 'shelf':
      return localize(ctx.data.shelfLife, ctx.lang);
    case 'origin':
      return localize(ctx.data.origin, ctx.lang);
    case 'standard':
      return String(ctx.data.standard || '');
    default:
      return '';
  }
}

export function rowValue(ctx: LabelContext, id: string): unknown {
  switch (id) {
    case 'registration':
      return ctx.data.registration;
    case 'registrant':
      return ctx.data.registrant;
    case 'responsible':
      return ctx.data.responsible;
    case 'manufacturer':
      return ctx.data.manufacturer;
    case 'origin':
      return ctx.data.origin;
    case 'standard':
      return ctx.data.standard;
    case 'license': {
      const manufacturer = ctx.data.manufacturer;
      if (manufacturer && typeof manufacturer === 'object' && 'license' in manufacturer) {
        return manufacturer.license;
      }
      return '';
    }
    case 'contact': {
      const registrant = ctx.data.registrant;
      if (registrant && typeof registrant === 'object' && 'contact' in registrant) {
        return registrant.contact;
      }
      return '';
    }
    default:
      return '';
  }
}

export function missingForBlock(ctx: LabelContext, block: RegulationBlock): string[] {
  switch (block.id) {
    case 'identity':
      return (block.requiredFacts || [])
        .filter((factId) => !factValue(ctx, factId))
        .map((factId) => `fact:${factId}`);
    case 'composition':
      return (ctx.product.ingredients || []).length ? [] : ['ingredients'];
    case 'usage':
      return steps(ctx).length ? [] : ['usage'];
    case 'warnings':
      return warnings(ctx).length ? [] : ['warnings'];
    case 'companies':
      return (block.requires || [])
        .filter((rowId) => !rowValue(ctx, rowId))
        .map((rowId) => `row:${rowId}`);
    case 'batch':
      return Object.values(ctx.lots).some((entry) => entry.product === ctx.product.id) ? [] : ['batch'];
    case 'recycling':
      return ctx.product.sustainability?.packaging?.length ? [] : ['recycling'];
    case 'footprint':
      return ctx.product.sustainability?.footprint?.length ? [] : ['footprint'];
    case 'notice':
      return localize(ctx.regulation.notice, ctx.lang) ? [] : ['notice'];
    default:
      return [];
  }
}

function normalizeLot(value: string): string {
  return String(value || '').toUpperCase().replace(/[\s.\-_/]/g, '');
}

export function checkLot(ctx: LabelContext, raw: string): { error?: string; code?: string; record?: LotRecord } {
  const code = normalizeLot(raw);
  if (!/^\d[A-Z]\d{2}$/.test(code)) return { error: 'batchFormat' };
  const record = ctx.lots[code];
  if (!record) return { error: 'batchUnknown' };
  if (record.product !== ctx.product.id) return { error: 'batchWrong' };
  return { code, record };
}

export function formatDate(value: string | undefined, lang: string): string {
  if (!value) return '';
  const withDay = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(withDay ? `${value}T00:00:00` : `${value}-01T00:00:00`);
  return new Intl.DateTimeFormat(lang, {
    year: 'numeric',
    month: 'long',
    ...(withDay ? { day: 'numeric' } : {})
  }).format(date);
}

