import type { Brand, Catalog, Lots, Product, Regulation } from './types';

const BASE = 'data';

function cleanId(value: string | null | undefined): string {
  return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}/${path}`, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`${response.status} ${path}`);
  }
  return response.json() as Promise<T>;
}

export function getCatalog(): Promise<Catalog> {
  return getJson<Catalog>('catalog.json');
}

export function getProduct(id: string): Promise<Product> {
  return getJson<Product>(`products/${cleanId(id)}.json`);
}

export function getBrand(id: string): Promise<Brand> {
  return getJson<Brand>(`brands/${cleanId(id)}.json`);
}

export function getRegulation(id: string): Promise<Regulation> {
  return getJson<Regulation>(`regulations/${cleanId(id)}.json`);
}

export function getLots(): Promise<Lots> {
  return getJson<Lots>('lots.json').catch(() => ({}));
}

export { cleanId };

