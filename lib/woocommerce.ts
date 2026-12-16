
export interface WcProductVariation {
  id: number;
  parent_id?: number;
  name: string;
  sku: string;
  price: string;
  regular_price: string;
  sale_price?: string;
  description?: string;
  manage_stock: boolean;
  stock_quantity: number | null;
  barcode?: string;
  permalink?: string;
  attributes?: Array<{ name: string; option: string }>;
  recipe?: any[]; // Local ingredients recipe
  directMatch?: any; // Local direct match
  isLinked?: boolean;
  images?: Array<{ id: number; src: string; alt?: string }>;
}

export interface WcProduct {
  id: number;
  name: string;
  type?: string; // 'simple' | 'variable' etc.
  sku: string;
  price: string;
  regular_price: string;
  sale_price?: string;
  description?: string;
  short_description?: string;
  status?: string;
  manage_stock: boolean;
  stock_quantity: number | null;
  barcode?: string;
  permalink?: string;
  categories?: Array<{ id: number; name: string; slug: string }>;
  variations?: WcProductVariation[];
  images?: Array<{ id: number; src: string; alt?: string }>;
}

// WooCommerce credentials come only from environment variables.
// Set them in Dokploy: WOOCOMMERCE_URL, WOOCOMMERCE_CONSUMER_KEY, WOOCOMMERCE_CONSUMER_SECRET.
export function wooConfig() {
  return {
    url: (process.env.WOOCOMMERCE_URL || '').replace(/\/$/, ''),
    key: process.env.WOOCOMMERCE_CONSUMER_KEY || '',
    secret: process.env.WOOCOMMERCE_CONSUMER_SECRET || '',
  };
}
export function wooConfigured() {
  const c = wooConfig();
  return Boolean(c.url && c.key && c.secret);
}

// --- Resilience: the WordPress DB has fallen over under panel load
// (500 wp_die "Error establishing a database connection"). So: retries with
// backoff on transient 5xx/429, a circuit breaker that stops hammering the
// API for a cooldown after failures, and friendly errors without raw JSON.
export class WooUnavailableError extends Error {
  constructor() { super('WooCommerce временно недоступен, попробуйте через минуту'); this.name='WooUnavailableError'; }
}
let breakerUntil = 0;
let consecutiveFailures = 0;
const sleep = (ms:number)=>new Promise(r=>setTimeout(r,ms));

async function wcFetch(path: string, options: RequestInit = {}, attempt = 0): Promise<any> {
  const { url: baseUrl, key: ck, secret: cs } = wooConfig();
  if (!baseUrl || !ck || !cs) throw new WooUnavailableError();
  if (Date.now() < breakerUntil) throw new WooUnavailableError();
  const url = `${baseUrl.replace(/\/$/, '')}/wp-json/wc/v3/${path}`;
  const headers = { 'Authorization': `Basic ${Buffer.from(`${ck}:${cs}`).toString('base64')}`,
    'Content-Type': 'application/json', ...(options.headers || {}) };
  let response: Response;
  try {
    response = await fetch(url, { ...options, headers, signal: AbortSignal.timeout(20000) });
  } catch (e) {
    if (attempt < 2) { await sleep(600 * 2 ** attempt); return wcFetch(path, options, attempt + 1); }
    consecutiveFailures++; if (consecutiveFailures >= 3) breakerUntil = Date.now() + 60000;
    throw new WooUnavailableError();
  }
  if (!response.ok) {
    const transient = [429,500,502,503,504].includes(response.status);
    // Only retry reads; never replay a write that may have landed.
    const isRead = !options.method || options.method === 'GET';
    if (transient && isRead && attempt < 2) { await sleep(600 * 2 ** attempt); return wcFetch(path, options, attempt + 1); }
    if (transient) { consecutiveFailures++; if (consecutiveFailures >= 3) breakerUntil = Date.now() + 60000; throw new WooUnavailableError(); }
    const errText = await response.text().catch(()=>'');
    console.error(`WooCommerce API ${response.status}:`, errText.slice(0,300));
    throw new Error(`WooCommerce API Error (${response.status})`);
  }
  consecutiveFailures = 0;
  return response.json();
}

// Products cache, stale-while-revalidate: a user request NEVER waits for
// WooCommerce when we have any copy. Fresh for 5 min; after that the stale
// copy is served instantly and one background refresh runs (single-flight).
// The copy is also persisted to the BACKUP_DIR volume so even the first
// request after a redeploy/restart is instant, and instrumentation.ts warms
// + refreshes it in-process every 4 minutes. Only a truly cold start with
// no persisted copy waits for WooCommerce. Stale is also served on Woo
// failure instead of an error screen.
import fs from 'fs';
import path from 'path';
import { BACKUP_DIR } from './backups';
let productsCache: { at:number; data:WcProduct[] } | null = null;
let productsRefresh: Promise<WcProduct[]> | null = null;
let productsForceFresh = false;
let categoriesCache: { at:number; data:any[] } | null = null;
const PRODUCTS_TTL_MS = 300000;
const PRODUCTS_CACHE_FILE = path.join(BACKUP_DIR, 'products-cache.json');
function loadPersistedProducts(){
  if (productsCache) return;
  try {
    const raw = JSON.parse(fs.readFileSync(PRODUCTS_CACHE_FILE, 'utf8'));
    if (raw && Array.isArray(raw.data) && raw.data.length) {
      productsCache = { at: Number(raw.at) || 0, data: raw.data };
    }
  } catch { /* no persisted copy yet */ }
}
function persistProducts(){
  if (!productsCache) return;
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const tmp = PRODUCTS_CACHE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(productsCache));
    fs.renameSync(tmp, PRODUCTS_CACHE_FILE);
  } catch { /* volume not writable: in-memory cache still works */ }
}
export function invalidateProductsCache(){
  categoriesCache = null;
  // After a write the next read must see fresh data, but keep the stale copy
  // as an error fallback and start refreshing right away.
  productsForceFresh = true;
  if (productsCache) productsCache = { at: 0, data: productsCache.data };
  void refreshProductsCache().catch(()=>{});
}
export function refreshProductsCache(): Promise<WcProduct[]> {
  if (!productsRefresh) {
    productsRefresh = WooCommerceClient.fetchProductsFresh()
      .then(data => { productsCache = { at: Date.now(), data }; productsForceFresh = false; persistProducts(); return data; })
      .finally(() => { productsRefresh = null; });
  }
  return productsRefresh;
}
async function mapLimit<T>(items:T[], limit:number, fn:(item:T)=>Promise<void>){
  let i=0; await Promise.all(Array.from({length:Math.min(limit,items.length)}, async()=>{
    while(i<items.length){ const item=items[i++]; await fn(item); }
  }));
}

// Map WooCommerce metadata to barcode
function extractBarcode(wpProd: any): string {
  if (wpProd.meta_data && Array.isArray(wpProd.meta_data)) {
    const meta = wpProd.meta_data.find((m: any) => m.key === '_barcode' || m.key === 'barcode');
    if (meta) return String(meta.value);
  }
  return '';
}

// Format WooCommerce product variation to internal model
function formatWcVariation(v: any, parentName: string, parentId: number): WcProductVariation {
  const attrString = v.attributes && Array.isArray(v.attributes)
    ? v.attributes.map((a: any) => a.option).join(', ')
    : '';

  return {
    id: v.id,
    parent_id: parentId,
    name: `${parentName}${attrString ? ` (${attrString})` : ''}`,
    sku: v.sku || '',
    price: v.price || '0.00',
    regular_price: v.regular_price || v.price || '0.00',
    sale_price: v.sale_price || '',
    description: v.description || '',
    manage_stock: !!v.manage_stock,
    stock_quantity: v.stock_quantity !== undefined ? v.stock_quantity : null,
    barcode: extractBarcode(v),
    permalink: v.permalink || '',
    attributes: v.attributes && Array.isArray(v.attributes) ? v.attributes.map((a: any) => ({ name: a.name, option: a.option })) : [],
    images: v.images && Array.isArray(v.images) ? v.images.map((img: any) => ({ id: img.id, src: img.src, alt: img.alt })) : []
  };
}

// Format WooCommerce product to internal model
function formatWcProduct(p: any): WcProduct {
  return {
    id: p.id,
    name: p.name,
    type: p.type || 'simple',
    sku: p.sku || '',
    price: p.price || '0.00',
    regular_price: p.regular_price || p.price || '0.00',
    sale_price: p.sale_price || '',
    description: p.description || '',
    short_description: p.short_description || '',
    status: p.status || 'publish',
    manage_stock: !!p.manage_stock,
    stock_quantity: p.stock_quantity !== undefined ? p.stock_quantity : null,
    barcode: extractBarcode(p),
    permalink: p.permalink || '',
    categories: p.categories && Array.isArray(p.categories) ? p.categories.map((c: any) => ({ id: c.id, name: c.name, slug: c.slug })) : [],
    images: p.images && Array.isArray(p.images) ? p.images.map((img: any) => ({ id: img.id, src: img.src, alt: img.alt })) : []
  };
}

export class WooCommerceClient {
  static async getProductVariations(productId: number): Promise<any[]> {
    return wcFetch(`products/${productId}/variations?per_page=100&_fields=id,sku,price,regular_price,sale_price,description,manage_stock,stock_quantity,permalink,attributes,images,meta_data`);
  }

  static async getProducts(): Promise<WcProduct[]> {
    loadPersistedProducts();
    if (productsCache && !productsForceFresh) {
      if (Date.now() - productsCache.at >= PRODUCTS_TTL_MS) {
        void refreshProductsCache().catch(()=>{}); // background, user gets stale now
      }
      return productsCache.data;
    }
    try {
      return await refreshProductsCache();
    } catch (e) {
      if (productsCache) return productsCache.data; // stale beats an error screen
      throw e;
    }
  }

  static async fetchProductsFresh(): Promise<WcProduct[]> {
      const fields = 'id,name,type,sku,price,regular_price,sale_price,description,short_description,status,manage_stock,stock_quantity,permalink,categories,images,meta_data';
      // Pages in parallel batches instead of one-by-one: ~240 products = 3 pages.
      const rawProducts: any[] = [];
      for (let start = 1; start <= 20; start += 3) {
        const pages = await Promise.all([0,1,2].map(i =>
          wcFetch(`products?per_page=100&page=${start+i}&_fields=${fields}`)));
        let done = false;
        for (const data of pages) {
          if (!Array.isArray(data) || data.length === 0) { done = true; break; }
          rawProducts.push(...data);
          if (data.length < 100) { done = true; break; }
        }
        if (done) break;
      }
      const allProducts: WcProduct[] = rawProducts.map(formatWcProduct);
      const variable = allProducts.filter(p => p.type === 'variable');
      await mapLimit(variable, 6, async (prod) => {
        try {
          const varsData = await this.getProductVariations(prod.id);
          prod.variations = Array.isArray(varsData) ? varsData.map(v => formatWcVariation(v, prod.name, prod.id)) : [];
        } catch { prod.variations = []; }
      });
      return allProducts;
  }

  static async getProduct(id: number): Promise<WcProduct | null> {
    const data = await wcFetch(`products/${id}`);
    return formatWcProduct(data);
  }

  static async getCategories(): Promise<any[]> {
    if (categoriesCache && Date.now() - categoriesCache.at < PRODUCTS_TTL_MS) return categoriesCache.data;
    const allCategories: any[] = [];
    let page = 1;
    let keepFetching = true;

    while (keepFetching) {
      const data = await wcFetch(`products/categories?per_page=100&page=${page}&orderby=id&order=asc&_fields=id,name,slug,count,parent`);
      if (data && Array.isArray(data) && data.length > 0) {
        allCategories.push(...data);
        if (data.length < 100) {
          keepFetching = false;
        } else {
          page++;
        }
      } else {
        keepFetching = false;
      }
    }

    categoriesCache = { at: Date.now(), data: allCategories };
    return allCategories;
  }

  static async createCategory(data: { name: string; parent?: number }): Promise<any> {
    invalidateProductsCache();
    return wcFetch('products/categories', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  static async deleteCategory(id: number): Promise<any> {
    invalidateProductsCache();
    return wcFetch(`products/categories/${id}?force=true`, {
      method: 'DELETE'
    });
  }

  static async updateProduct(id: number, data: Partial<WcProduct>): Promise<WcProduct> {
    invalidateProductsCache();
    const payload: any = {};

    if (data.name !== undefined) payload.name = data.name;
    if (data.sku !== undefined) payload.sku = data.sku;
    if (data.regular_price !== undefined) payload.regular_price = data.regular_price;
    if (data.sale_price !== undefined) payload.sale_price = data.sale_price;
    if (data.description !== undefined) payload.description = data.description;
    if (data.short_description !== undefined) payload.short_description = data.short_description;
    if (data.status !== undefined) payload.status = data.status;

    if (data.categories !== undefined) {
      payload.categories = data.categories.map((cat: any) => ({ id: cat.id }));
    }

    if (data.stock_quantity !== undefined) {
      payload.manage_stock = data.manage_stock !== undefined ? data.manage_stock : true;
      payload.stock_quantity = data.stock_quantity;
    } else if (data.manage_stock !== undefined) {
      payload.manage_stock = data.manage_stock;
    }

    if (data.barcode !== undefined) {
      payload.meta_data = [
        {
          key: '_barcode',
          value: data.barcode
        }
      ];
    }

    const response = await wcFetch(`products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });

    return formatWcProduct(response);
  }

  static async deleteProduct(id: number, force: boolean = true): Promise<any> {
    invalidateProductsCache();
    return wcFetch(`products/${id}?force=${force}`, {
      method: 'DELETE'
    });
  }

  static async createProduct(data: Omit<WcProduct, 'id'> & { type?: string; attributes?: any[]; images?: any[] }): Promise<WcProduct> {
    const payload: any = {
      name: data.name,
      type: data.type || 'simple',
      sku: data.sku,
      regular_price: data.regular_price || data.price,
      sale_price: data.sale_price,
      description: data.description,
      short_description: data.short_description,
      status: data.status || 'publish',
      manage_stock: data.manage_stock !== undefined ? data.manage_stock : true,
      stock_quantity: data.stock_quantity,
    };

    if (data.categories) {
      payload.categories = data.categories.map((cat: any) => ({ id: cat.id }));
    }

    if (data.barcode) {
      payload.meta_data = [
        {
          key: '_barcode',
          value: data.barcode
        }
      ];
    }

    if (data.attributes) {
      payload.attributes = data.attributes;
    }

    if (data.images) {
      payload.images = data.images;
    }

    const response = await wcFetch('products', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    return formatWcProduct(response);
  }

  static async createVariation(parentId: number, data: any): Promise<any> {
    invalidateProductsCache();
    return wcFetch(`products/${parentId}/variations`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  static async updateVariation(parentId: number, variationId: number, data: any): Promise<WcProductVariation> {
    invalidateProductsCache();
    const payload: any = {};

    if (data.sku !== undefined) payload.sku = data.sku;
    if (data.regular_price !== undefined) payload.regular_price = data.regular_price;
    if (data.sale_price !== undefined) payload.sale_price = data.sale_price;
    if (data.description !== undefined) payload.description = data.description;

    if (data.stock_quantity !== undefined) {
      payload.manage_stock = data.manage_stock !== undefined ? data.manage_stock : true;
      payload.stock_quantity = data.stock_quantity;
    } else if (data.manage_stock !== undefined) {
      payload.manage_stock = data.manage_stock;
    }

    if (data.barcode !== undefined) {
      payload.meta_data = [
        {
          key: '_barcode',
          value: data.barcode
        }
      ];
    }

    const response = await wcFetch(`products/${parentId}/variations/${variationId}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });

    return formatWcVariation(response, '', parentId);
  }

  static async deleteVariation(parentId: number, variationId: number, force: boolean = true): Promise<any> {
    invalidateProductsCache();
    return wcFetch(`products/${parentId}/variations/${variationId}?force=${force}`, {
      method: 'DELETE'
    });
  }

  static async getOrders(): Promise<any[]> {
    const all: any[] = [];
    for (let page = 1; page <= 20; page++) {
      const data = await wcFetch(`orders?status=processing,completed&per_page=100&page=${page}&orderby=date&order=desc&_fields=id,status,total,date_created,line_items`);
      if (!Array.isArray(data) || data.length === 0) break;
      all.push(...data);
      if (data.length < 100) break;
    }
    return all;
  }

  static async getActiveOrders(): Promise<any[]> {
    const all: any[] = [];
    for (let page = 1; page <= 10; page++) {
      const data = await wcFetch(`orders?status=processing,pending,on-hold&per_page=100&page=${page}&orderby=date&order=desc`);
      if (!Array.isArray(data) || data.length === 0) break;
      all.push(...data);
      if (data.length < 100) break;
    }
    return all;
  }
}
