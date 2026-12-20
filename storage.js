'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const menuSeed = require('./menu-data');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const MENU_FILE = path.join(DATA_DIR, 'menu.json');
const GALLERY_FILE = path.join(DATA_DIR, 'gallery.json');
const DEFAULT_SETTINGS = { whatsapp: '918290002007', deliveryFee: 40, owners: 'Puneet Chugh & Narender Chugh', contactPhones: ['917220002007', '918290002007'] };
const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const remoteEnabled = Boolean(supabaseUrl && supabaseKey);
const remoteRequired = Boolean(process.env.VERCEL);

class StorageError extends Error {
  constructor(message, cause) {
    super(message, { cause });
    this.name = 'StorageError';
    this.statusCode = 503;
  }
}

if (!remoteRequired) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const [file, fallback] of [[ORDERS_FILE, []], [SETTINGS_FILE, DEFAULT_SETTINGS], [MENU_FILE, menuSeed], [GALLERY_FILE, []]]) {
    if (!fs.existsSync(file)) fs.writeFileSync(file, `${JSON.stringify(fallback, null, 2)}\n`);
  }
}

const readJson = (file, fallback) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
};
const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function requireStorage() {
  if (remoteRequired && !remoteEnabled) throw new StorageError('Supabase is not configured for this deployment. Set SUPABASE_URL and a server-only SUPABASE_SECRET_KEY in Vercel.');
}

async function rest(resource, { method = 'GET', body, prefer, timeoutMs = 12000 } = {}) {
  requireStorage();
  const headers = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  let response;
  try {
    response = await fetch(`${supabaseUrl}/rest/v1/${resource}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    console.error('Supabase request could not reach the database.', { resource: resource.split('?')[0], message: error.message });
    throw new StorageError('The restaurant database is temporarily unreachable.', error);
  }
  const text = await response.text();
  let result = null;
  try { result = text ? JSON.parse(text) : null; } catch { result = null; }
  if (!response.ok) {
    console.error('Supabase request failed.', { resource: resource.split('?')[0], status: response.status, code: result?.code, message: result?.message });
    throw new StorageError('The restaurant database rejected the request. Check the database migration and Vercel configuration.');
  }
  return result;
}

const encodeFilter = (value) => encodeURIComponent(String(value));
const itemSort = (category) => category.dishes.map((dish, sortOrder) => ({
  id: dish.id,
  category_id: category.id,
  name: dish.name,
  title_top: dish.titleTop || '',
  title_bottom: dish.titleBottom || '',
  description: dish.desc || '',
  price: Number(dish.price),
  image_url: dish.img || '',
  rating: String(dish.rating || '4.8'),
  prep: dish.prep || '15-20 mins',
  ingredients: Array.isArray(dish.ingredients) ? dish.ingredients : [],
  metadata: Object.fromEntries(Object.entries(dish).filter(([key]) => !['id', 'name', 'titleTop', 'titleBottom', 'desc', 'price', 'img', 'rating', 'prep', 'ingredients'].includes(key))),
  sort_order: sortOrder,
  active: true
}));

async function getMenu() {
  if (!remoteEnabled) {
    if (remoteRequired) return menuSeed;
    return readJson(MENU_FILE, menuSeed);
  }
  let categories = await rest('menu_categories?select=*&active=eq.true&order=sort_order.asc');
  if (!categories.length) {
    await setMenu(menuSeed);
    categories = await rest('menu_categories?select=*&active=eq.true&order=sort_order.asc');
  }
  const items = await rest('menu_items?select=*&active=eq.true&order=sort_order.asc');
  const byCategory = new Map();
  for (const item of items) {
    const list = byCategory.get(item.category_id) || [];
    list.push({
      ...item.metadata,
      id: item.id,
      name: item.name,
      titleTop: item.title_top,
      titleBottom: item.title_bottom,
      desc: item.description,
      price: Number(item.price),
      img: item.image_url,
      rating: item.rating,
      prep: item.prep,
      ingredients: item.ingredients || []
    });
    byCategory.set(item.category_id, list);
  }
  return categories.map((category) => ({
    ...category.metadata,
    id: category.id,
    name: category.name,
    dishes: byCategory.get(category.id) || []
  }));
}

async function setMenu(categories) {
  if (!remoteEnabled) {
    requireStorage();
    writeJson(MENU_FILE, categories);
    return categories;
  }
  await rest('menu_categories?active=eq.true', { method: 'PATCH', body: { active: false }, prefer: 'return=minimal' });
  await rest('menu_items?active=eq.true', { method: 'PATCH', body: { active: false }, prefer: 'return=minimal' });
  if (!categories.length) return [];
  const categoryRows = categories.map((category, sortOrder) => ({
    id: category.id,
    name: category.name,
    sort_order: sortOrder,
    metadata: Object.fromEntries(Object.entries(category).filter(([key]) => !['id', 'name', 'dishes'].includes(key))),
    active: true
  }));
  await rest('menu_categories?on_conflict=id', { method: 'POST', body: categoryRows, prefer: 'resolution=merge-duplicates,return=minimal' });
  const items = categories.flatMap((category) => itemSort(category));
  if (items.length) await rest('menu_items?on_conflict=id', { method: 'POST', body: items, prefer: 'resolution=merge-duplicates,return=minimal' });
  return getMenu();
}

async function getGallery() {
  if (!remoteEnabled) {
    if (remoteRequired) return [];
    return readJson(GALLERY_FILE, []);
  }
  const rows = await rest('gallery_items?select=id,title,image_url,category,sort_order&active=eq.true&order=sort_order.asc');
  return rows.map((row) => ({ id: row.id, title: row.title, img: row.image_url, category: row.category }));
}

async function setGallery(items) {
  if (!remoteEnabled) {
    requireStorage();
    writeJson(GALLERY_FILE, items);
    return items;
  }
  await rest('gallery_items?active=eq.true', { method: 'PATCH', body: { active: false }, prefer: 'return=minimal' });
  if (!items.length) return [];
  const rows = items.map((item, sortOrder) => ({ id: randomUUID(), title: item.title, image_url: item.img, category: 'ambience', sort_order: sortOrder, active: true }));
  await rest('gallery_items', { method: 'POST', body: rows, prefer: 'return=minimal' });
  return getGallery();
}

async function getSettings() {
  if (!remoteEnabled) {
    if (remoteRequired) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...readJson(SETTINGS_FILE, {}) };
  }
  let rows = await rest('restaurant_settings?select=*&id=eq.1&limit=1');
  if (!rows.length) {
    await rest('restaurant_settings?on_conflict=id', { method: 'POST', body: { id: 1 }, prefer: 'resolution=merge-duplicates,return=minimal' });
    rows = await rest('restaurant_settings?select=*&id=eq.1&limit=1');
  }
  const row = rows[0];
  return { whatsapp: row.whatsapp, deliveryFee: Number(row.delivery_fee), owners: row.owners, contactPhones: row.contact_phones || DEFAULT_SETTINGS.contactPhones };
}

async function setSettings(settings) {
  if (!remoteEnabled) {
    requireStorage();
    writeJson(SETTINGS_FILE, settings);
    return settings;
  }
  await rest('restaurant_settings?on_conflict=id', {
    method: 'POST',
    body: { id: 1, whatsapp: settings.whatsapp, delivery_fee: settings.deliveryFee, owners: settings.owners, contact_phones: settings.contactPhones },
    prefer: 'resolution=merge-duplicates,return=minimal'
  });
  return getSettings();
}

function orderToApp(row) {
  if (!row) return null;
  const createdAt = row.created_at;
  return {
    id: row.id, code: row.code, mode: row.order_mode, fulfillType: row.fulfillment_type,
    tableNo: row.table_no, guests: row.guests, name: row.customer_name, phone: row.customer_phone,
    address: row.address, notes: row.notes,
    items: (row.order_items || []).map((item) => ({ id: item.menu_item_id, name: item.item_name, catName: item.category_name, price: Number(item.unit_price), qty: item.quantity })),
    subtotal: Number(row.subtotal), deliveryFee: Number(row.delivery_fee), total: Number(row.total),
    status: row.status, paymentMethod: row.payment_method, paymentStatus: row.payment_status,
    gatewayOrderId: row.gateway_order_id || '', gatewayPaymentId: row.gateway_payment_id || '', paidAt: row.paid_at,
    whatsappReceipt: row.whatsapp_receipt, createdAt,
    time: createdAt ? new Date(createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : ''
  };
}

function orderToRow(order) {
  return {
    id: order.id,
    code: order.code,
    order_mode: order.mode,
    fulfillment_type: order.fulfillType || '',
    table_no: order.tableNo || '',
    guests: order.guests || 0,
    customer_name: order.name,
    customer_phone: order.phone,
    address: order.address || '',
    notes: order.notes || '',
    subtotal: order.subtotal,
    delivery_fee: order.deliveryFee || 0,
    total: order.total,
    status: order.status,
    payment_method: order.paymentMethod,
    payment_status: order.paymentStatus,
    gateway_order_id: order.gatewayOrderId || null,
    gateway_payment_id: order.gatewayPaymentId || null,
    paid_at: order.paidAt || null,
    whatsapp_receipt: order.whatsappReceipt || null
  };
}

async function createOrder(order) {
  if (!remoteEnabled) {
    requireStorage();
    const rows = readJson(ORDERS_FILE, []);
    rows.unshift(order);
    writeJson(ORDERS_FILE, rows);
    return order;
  }
  const pOrder = orderToRow(order);
  pOrder.items = order.items.map((item) => ({ menu_item_id: item.id, item_name: item.name, category_name: item.catName || '', unit_price: item.price, quantity: item.qty }));
  const result = await rest('rpc/create_blue_taj_order', { method: 'POST', body: { p_order: pOrder } });
  return orderToApp(result);
}

async function getOrder(reference) {
  if (!remoteEnabled) {
    requireStorage();
    return readJson(ORDERS_FILE, []).find((row) => row.id === reference || row.code === reference) || null;
  }
  const column = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(reference) ? 'id' : 'code';
  const rows = await rest(`orders?select=*,order_items(*)&${column}=eq.${encodeFilter(reference)}&limit=1`);
  return orderToApp(rows[0]);
}

async function getOrderByGatewayId(gatewayOrderId) {
  if (!remoteEnabled) {
    requireStorage();
    return readJson(ORDERS_FILE, []).find((row) => row.gatewayOrderId === gatewayOrderId) || null;
  }
  const rows = await rest(`orders?select=id&gateway_order_id=eq.${encodeFilter(gatewayOrderId)}&limit=1`);
  return rows.length ? getOrder(rows[0].id) : null;
}

async function listOrders() {
  if (!remoteEnabled) {
    requireStorage();
    return readJson(ORDERS_FILE, []);
  }
  const rows = await rest('orders?select=*,order_items(*)&order=created_at.desc&limit=1000');
  return rows.map(orderToApp);
}

async function updateOrder(reference, updates) {
  if (!remoteEnabled) {
    requireStorage();
    const rows = readJson(ORDERS_FILE, []);
    const row = rows.find((item) => item.id === reference || item.code === reference || item.gatewayOrderId === reference);
    if (!row) return null;
    Object.assign(row, updates);
    writeJson(ORDERS_FILE, rows);
    return row;
  }
  const rowUpdates = {};
  if (updates.status !== undefined) rowUpdates.status = updates.status;
  if (updates.paymentStatus !== undefined) rowUpdates.payment_status = updates.paymentStatus;
  if (updates.gatewayOrderId !== undefined) rowUpdates.gateway_order_id = updates.gatewayOrderId;
  if (updates.gatewayPaymentId !== undefined) rowUpdates.gateway_payment_id = updates.gatewayPaymentId;
  if (updates.paidAt !== undefined) rowUpdates.paid_at = updates.paidAt;
  if (updates.whatsappReceipt !== undefined) rowUpdates.whatsapp_receipt = updates.whatsappReceipt;
  let column, value;
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(reference)) { column = 'id'; value = reference; }
  else if (/^BT-\d+$/i.test(reference)) { column = 'code'; value = reference; }
  else { column = 'gateway_order_id'; value = reference; }
  const changed = await rest(`orders?${column}=eq.${encodeFilter(value)}`, { method: 'PATCH', body: rowUpdates, prefer: 'return=representation' });
  return changed.length ? getOrder(changed[0].id) : null;
}

async function health() {
  if (!remoteEnabled) return remoteRequired ? { ok: false, storage: 'unconfigured' } : { ok: true, storage: 'local' };
  try {
    await rest('restaurant_settings?select=id&limit=1');
    return { ok: true, storage: 'supabase' };
  } catch {
    return { ok: false, storage: 'supabase_unavailable' };
  }
}

module.exports = {
  DEFAULT_SETTINGS, StorageError, getMenu, setMenu, getGallery, setGallery,
  getSettings, setSettings, createOrder, getOrder, getOrderByGatewayId,
  listOrders, updateOrder, health
};
