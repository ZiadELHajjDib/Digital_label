export type LocalizedText = string | Record<string, string> | null | undefined;

export type CatalogItem = {
  id: string;
  name?: string;
  brand?: string;
};

export type Catalog = {
  products: CatalogItem[];
  brands: CatalogItem[];
  regulations: CatalogItem[];
};

export type Ingredient = {
  inci: string;
  allergen?: boolean;
  [key: string]: unknown;
};

export type Company = {
  name?: string;
  address?: string;
  contact?: string;
  license?: string | null;
  [key: string]: unknown;
};

export type LabelWarnings = {
  critical?: LocalizedText[];
  other?: LocalizedText[];
};

export type LabelPayload = {
  name?: string;
  netContent?: string;
  shelfLife?: LocalizedText;
  registration?: string;
  registrant?: Company;
  responsible?: Company;
  manufacturer?: Company;
  origin?: LocalizedText;
  standard?: string;
  usage?: LocalizedText;
  warnings?: LabelWarnings;
  [key: string]: unknown;
};

export type Product = {
  id: string;
  brand: string;
  name: LocalizedText;
  subtitle?: LocalizedText;
  size?: string;
  image?: string;
  category?: LocalizedText;
  ingredients?: Ingredient[];
  ingredientsNote?: LocalizedText;
  usage?: {
    steps?: LocalizedText[];
    warnings?: LocalizedText[];
  };
  sustainability?: {
    packaging?: Array<{ part?: LocalizedText; material?: LocalizedText; disposal?: string }>;
    notes?: LocalizedText[];
    footprint?: Array<{ label?: LocalizedText; value?: LocalizedText }>;
  };
  label?: LabelPayload;
  labelCn?: LabelPayload;
  [key: string]: unknown;
};

export type BrandTheme = {
  bg?: string;
  surface?: string;
  ink?: string;
  text?: string;
  muted?: string;
  line?: string;
  accent?: string;
  accentInk?: string;
  fontDisplay?: string;
  fontBody?: string;
  stage?: string;
  radius?: string;
  logoHeight?: string;
  skin?: string;
};

export type Brand = {
  name: string;
  logo?: string;
  logoRatio?: number;
  tagline?: LocalizedText;
  defaultLang: string;
  languages: string[];
  theme?: BrandTheme;
  labels?: Record<string, Record<string, string>>;
  [key: string]: unknown;
};

export type RegulationBlock = {
  id: string;
  required?: boolean;
  facts?: string[];
  requiredFacts?: string[];
  rows?: string[];
  requires?: string[];
  names?: string;
};

export type Regulation = {
  id: string;
  name: LocalizedText;
  status?: string;
  languages: string[];
  defaultLang: string;
  cjk?: boolean;
  layout?: string;
  data: keyof Product | string;
  notice?: LocalizedText;
  blocks: RegulationBlock[];
};

export type LotRecord = {
  product: string;
  manufactured?: string;
  bestBefore?: string;
  site?: {
    name?: string;
    city?: string;
    country?: LocalizedText;
  };
};

export type Lots = Record<string, LotRecord>;

export type LabelSelection = {
  productId: string;
  brandId: string;
  regulationId: string;
  lang: string;
  lotCode: string;
  hiddenBlocks: string[];
};

