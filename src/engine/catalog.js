// Single seam between the app and its data. Today it reads static JSON under data/;
// pointing BASE at an API in front of the client's GCP (BigQuery / PIM / Cloud Storage) is the only change needed.
import { cleanId } from '../shared/shared.js';

const BASE = 'data';

async function getJson(path) {
  const r = await fetch(`${BASE}/${path}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return r.json();
}

export const getCatalog = () => getJson('catalog.json');
export const getProduct = (id) => getJson(`products/${cleanId(id)}.json`);
export const getBrand = (id) => getJson(`brands/${cleanId(id) || 'maison'}.json`);
export const getRegulation = (id) => getJson(`regulations/${cleanId(id)}.json`);
export const getLots = () => getJson('lots.json').catch(() => ({}));
