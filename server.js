'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, randomBytes, createHmac, timingSafeEqual } = require('node:crypto');
const QRCode = require('qrcode');
const menu = require('./menu-data');

try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (match && !Object.hasOwn(process.env, match[1])) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
} catch {}

const storage = require('./storage');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'THE_BLUE_TAJ';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (process.env.VERCEL ? '' : randomBytes(24).toString('base64url'));
const DEFAULT_SETTINGS = storage.DEFAULT_SETTINGS;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };

const sendJson = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};
const readRawBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on('data', (chunk) => {
    size += chunk.length; chunks.push(chunk);
    if (size > 1024 * 1024) { reject(new Error('Request body is too large.')); req.destroy(); }
  });
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});
const readBody = async (req) => {
  // Vercel's Node function adapter may provide an already-parsed req.body and
  // consume the IncomingMessage stream before this shared handler sees it.
  // Prefer that value so POST routes do not wait for a second stream read.
  if (req.body !== undefined) {
    const body = req.body;
    if (Buffer.isBuffer(body)) {
      if (body.length > 1024 * 1024) throw new Error('Request body is too large.');
      try { return JSON.parse(body.toString('utf8') || '{}'); }
      catch { throw new Error('Request body must be valid JSON.'); }
    }
    if (typeof body === 'string') {
      if (Buffer.byteLength(body) > 1024 * 1024) throw new Error('Request body is too large.');
      try { return JSON.parse(body || '{}'); }
      catch { throw new Error('Request body must be valid JSON.'); }
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Request body must be a JSON object.');
    if (Buffer.byteLength(JSON.stringify(body)) > 1024 * 1024) throw new Error('Request body is too large.');
    return body;
  }
  try { return JSON.parse((await readRawBody(req)).toString('utf8') || '{}'); }
  catch { throw new Error('Request body must be valid JSON.'); }
};
const constantTimeHexEqual = (a, b) => {
  if (!/^[\da-f]+$/i.test(a) || !/^[\da-f]+$/i.test(b) || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
};
const cleanText = (value, max = 240) => String(value ?? '').trim().slice(0, max);
const createAdminToken = () => {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 12 * 60 * 60 * 1000 }), 'utf8').toString('base64url');
  const signature = createHmac('sha256', ADMIN_PASSWORD).update(payload).digest('base64url');
  return `${payload}.${signature}`;
};
const isValidAdminToken = (token) => {
  if (!ADMIN_PASSWORD || typeof token !== 'string') return false;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return false;
  const expected = createHmac('sha256', ADMIN_PASSWORD).update(payload).digest();
  let supplied;
  try { supplied = Buffer.from(signature, 'base64url'); } catch { return false; }
  if (supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).exp > Date.now(); } catch { return false; }
};
const calcBill = (items, mode, settings) => {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const deliveryFee = mode === 'Takeaway (Delivery)' && subtotal > 0 ? Number(settings.deliveryFee) || 0 : 0;
  return { subtotal, deliveryFee, total: Math.round((subtotal + deliveryFee) * 100) / 100 };
};

async function sendOrderReceipt(order) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return { status: 'not_configured', detail: 'WhatsApp Cloud API credentials are missing.' };
  const digits = String(order.phone || '').replace(/\D/g, '');
  const recipient = digits.length === 10 ? `91${digits}` : digits;
  const itemLines = order.items.map((item) => `• ${item.name} × ${item.qty} — ₹${item.price * item.qty}`).join('\n');
  const billLines = `${itemLines}\nSubtotal: ₹${order.subtotal}${order.deliveryFee ? ` · Delivery: ₹${order.deliveryFee}` : ''}`;
  const body = `Hello ${order.name}! 🌟\n\nYour BLUE TAJ order is complete. Here is your bill:\nOrder: ${order.code}\n${order.mode}${order.tableNo ? ` · Table ${order.tableNo}` : ''}\n\n${billLines}\nTotal paid/payable: ₹${order.total}\n\nThank you for choosing The Blue Taj! We hope to serve you again soon. 💙`;
  const templateName = process.env.WHATSAPP_RECEIPT_TEMPLATE;
  const message = templateName ? {
    messaging_product: 'whatsapp', recipient_type: 'individual', to: recipient, type: 'template',
    template: {
      name: templateName,
      language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en' },
      components: [{ type: 'body', parameters: [
        { type: 'text', text: cleanText(order.name, 100) },
        { type: 'text', text: cleanText(order.code, 40) },
        { type: 'text', text: cleanText(billLines, 900) },
        { type: 'text', text: `₹${order.total}` }
      ] }]
    }
  } : { messaging_product: 'whatsapp', recipient_type: 'individual', to: recipient, type: 'text', text: { preview_url: false, body } };
  try {
    const version = process.env.WHATSAPP_GRAPH_VERSION || 'v23.0';
    const response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(12000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { status: 'failed', detail: cleanText(result.error?.message || `WhatsApp API returned ${response.status}.`, 300) };
    return { status: 'sent', messageId: result.messages?.[0]?.id || '', sentAt: new Date().toISOString() };
  } catch (error) {
    return { status: 'failed', detail: cleanText(error.message || 'WhatsApp request failed.', 300) };
  }
}

async function route(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === 'GET' && pathname === '/api/health') {
    const health = await storage.health();
    return sendJson(res, health.ok ? 200 : 503, { status: health.ok ? 'ok' : 'degraded', storage: health.storage });
  }
  if (req.method === 'GET' && pathname === '/api/menu') return sendJson(res, 200, await storage.getMenu());
  if (req.method === 'GET' && pathname === '/api/gallery') return sendJson(res, 200, await storage.getGallery());
  if (req.method === 'GET' && pathname === '/api/payment-config') return sendJson(res, 200, { onlineEnabled: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) });
  if (req.method === 'GET' && pathname === '/api/settings') return sendJson(res, 200, await storage.getSettings());
  if (req.method === 'POST' && pathname === '/api/webhooks/razorpay') {
    const raw = await readRawBody(req), secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return sendJson(res, 503, { error: 'Payment webhook secret is not configured.' });
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const expected = createHmac('sha256', secret).update(raw).digest('hex');
    if (!constantTimeHexEqual(expected, signature)) return sendJson(res, 400, { error: 'Invalid webhook signature.' });
    let event;
    try { event = JSON.parse(raw.toString('utf8')); } catch { return sendJson(res, 400, { error: 'Invalid webhook payload.' }); }
    const entity = event.payload?.payment?.entity;
    if (entity?.order_id && ['payment.captured', 'order.paid'].includes(event.event)) {
      const order = await storage.getOrderByGatewayId(entity.order_id);
      if (order) await storage.updateOrder(order.id, { gatewayPaymentId: entity.id, paymentStatus: 'Paid', status: 'Pending', paidAt: order.paidAt || new Date().toISOString() });
    } else if (entity?.order_id && event.event === 'payment.failed') {
      const order = await storage.getOrderByGatewayId(entity.order_id);
      if (order && order.paymentStatus !== 'Paid') await storage.updateOrder(order.id, { paymentStatus: 'Failed' });
    }
    return sendJson(res, 200, { received: true });
  }
  if (req.method === 'POST' && pathname === '/api/admin/login') {
    if (!ADMIN_PASSWORD) return sendJson(res, 503, { error: 'Set ADMIN_PASSWORD in the Vercel project environment variables before using the admin panel.' });
    const input = await readBody(req);
    if (cleanText(input.username, 100) !== ADMIN_USERNAME || String(input.password || '') !== ADMIN_PASSWORD) return sendJson(res, 401, { error: 'Wrong admin username or password.' });
    const token = createAdminToken();
    return sendJson(res, 200, { token, expiresIn: 43200 });
  }
  const protectedRoute = (req.method === 'GET' && pathname === '/api/orders')
    || (req.method === 'POST' && pathname === '/api/settings')
    || (req.method === 'PUT' && ['/api/admin/menu', '/api/admin/gallery'].includes(pathname))
    || (req.method === 'PATCH' && /^\/api\/orders\/[^/]+\/payment$/.test(pathname))
    || (req.method === 'PATCH' && /^\/api\/orders\/[^/]+\/status$/.test(pathname));
  if (protectedRoute) {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!isValidAdminToken(token)) return sendJson(res, 401, { error: 'Kitchen admin sign-in is required.' });
  }
  if (req.method === 'PUT' && pathname === '/api/admin/menu') {
    const input = await readBody(req);
    if (!Array.isArray(input) || input.length > 60 || input.some((c) => !c || typeof c.id !== 'string' || typeof c.name !== 'string' || !Array.isArray(c.dishes))) return sendJson(res, 400, { error: 'Menu data is invalid.' });
    const ids = new Set();
    for (const category of input) {
      category.id = cleanText(category.id, 80); category.name = cleanText(category.name, 100);
      for (const dish of category.dishes) {
        if (!dish || !cleanText(dish.id, 100) || !cleanText(dish.name, 160) || !Number.isFinite(Number(dish.price)) || Number(dish.price) < 0) return sendJson(res, 400, { error: 'Every item needs a name and valid price.' });
        dish.id = cleanText(dish.id, 100); dish.name = cleanText(dish.name, 160); dish.price = Number(dish.price); dish.desc = cleanText(dish.desc, 500); dish.img = cleanText(dish.img, 1000);
        if (ids.has(dish.id)) return sendJson(res, 400, { error: 'Menu item IDs must be unique.' });
        ids.add(dish.id);
      }
    }
    return sendJson(res, 200, await storage.setMenu(input));
  }
  if (req.method === 'PUT' && pathname === '/api/admin/gallery') {
    const input = await readBody(req);
    if (!Array.isArray(input) || input.length > 100 || input.some((item) => !item || typeof item.title !== 'string' || typeof item.img !== 'string' || !/^(assets\/|https:\/\/)/.test(item.img))) return sendJson(res, 400, { error: 'Gallery items need a title and a local asset or HTTPS image URL.' });
    const gallery = input.map((item) => ({ title: cleanText(item.title, 160), img: cleanText(item.img, 1000), category: 'ambience' }));
    return sendJson(res, 200, await storage.setGallery(gallery));
  }
  if (req.method === 'POST' && pathname === '/api/settings') {
    const input = await readBody(req);
    const settings = {
      whatsapp: cleanText(input.whatsapp, 20).replace(/\D/g, '') || DEFAULT_SETTINGS.whatsapp,
      deliveryFee: Math.max(0, Number(input.deliveryFee) || 0),
      owners: DEFAULT_SETTINGS.owners,
      contactPhones: DEFAULT_SETTINGS.contactPhones
    };
    return sendJson(res, 200, await storage.setSettings(settings));
  }
  if (req.method === 'GET' && pathname === '/api/orders') return sendJson(res, 200, await storage.listOrders());

  if (req.method === 'POST' && pathname === '/api/orders') {
    const input = await readBody(req);
    const name = cleanText(input.name, 100);
    const phone = cleanText(input.phone, 24);
    const dineIn = input.orderMode === 'Dine In';
    const fulfillType = input.fulfillType === 'Delivery' ? 'Delivery' : 'Pickup';
    const tableNo = dineIn ? cleanText(input.tableNo, 8).toUpperCase() : '';
    const guests = dineIn ? Math.max(1, Math.min(25, Number(input.guests) || 1)) : 0;
    const address = !dineIn && fulfillType === 'Delivery' ? cleanText(input.address, 500) : '';
    if (name.length < 2) return sendJson(res, 400, { error: 'Enter a valid customer name.' });
    if (phone.replace(/\D/g, '').length < 10) return sendJson(res, 400, { error: 'Enter a valid phone number.' });
    if (dineIn && !/^T(?:[1-9]|10)$/.test(tableNo)) return sendJson(res, 400, { error: 'Choose a valid table number.' });
    if (address.length && address.length < 5) return sendJson(res, 400, { error: 'Enter the full delivery address.' });
    if (!Array.isArray(input.items) || !input.items.length || input.items.length > 100) return sendJson(res, 400, { error: 'Add menu items before checkout.' });

    const items = [];
    const currentMenu = await storage.getMenu();
    const DISHES = new Map(currentMenu.flatMap((category) => category.dishes.map((dish) => [dish.id, { ...dish, catId: category.id, catName: category.name }])));
    for (const line of input.items) {
      const dish = DISHES.get(cleanText(line.id, 100));
      const qty = Number(line.qty);
      if (!dish || !Number.isInteger(qty) || qty < 1 || qty > 99) return sendJson(res, 400, { error: 'One or more order items are invalid.' });
      items.push({ id: dish.id, name: dish.name, price: dish.price, qty, catId: dish.catId, catName: dish.catName });
    }

    const settings = await storage.getSettings();
    const mode = dineIn ? 'Dine In (Table)' : `Takeaway (${fulfillType})`;
    const bill = calcBill(items, dineIn ? mode : `Takeaway (${fulfillType})`, settings);
    const paymentMethod = !dineIn && input.paymentMethod === 'online' ? 'Online' : (!dineIn ? 'COD' : 'At Restaurant');
    const order = {
      id: randomUUID(), code: `BT-${Date.now().toString().slice(-6)}`,
      mode, tableNo, guests, name, phone, address,
      notes: cleanText(input.notes, 500), items, ...bill, paymentMethod,
      paymentStatus: paymentMethod === 'Online' ? 'Awaiting Payment' : (paymentMethod === 'COD' ? 'Cash on Delivery' : 'Pay at Restaurant'),
      status: paymentMethod === 'Online' ? 'Awaiting Payment' : 'Pending', createdAt: new Date().toISOString(),
      time: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
    };
    return sendJson(res, 201, await storage.createOrder(order));
  }

  const paymentMatch = pathname.match(/^\/api\/orders\/([^/]+)\/payment$/);
  if (req.method === 'PATCH' && paymentMatch) {
    const { paymentStatus } = await readBody(req);
    if (!['Paid', 'Cash on Delivery', 'Awaiting Payment', 'Failed', 'Refunded'].includes(paymentStatus)) return sendJson(res, 400, { error: 'Invalid payment status.' });
    const order = await storage.getOrder(paymentMatch[1]);
    if (!order) return sendJson(res, 404, { error: 'Order not found.' });
    const updates = { paymentStatus };
    if (paymentStatus === 'Paid') updates.paidAt = new Date().toISOString();
    return sendJson(res, 200, await storage.updateOrder(order.id, updates));
  }

  if (req.method === 'POST' && pathname === '/api/payments/create-order') {
    const { orderId } = await readBody(req);
    const order = await storage.getOrder(cleanText(orderId, 100));
    if (!order || order.paymentMethod !== 'Online') return sendJson(res, 404, { error: 'Online payment order not found.' });
    if (order.paymentStatus === 'Paid') return sendJson(res, 409, { error: 'This order is already paid.' });
    const keyId = process.env.RAZORPAY_KEY_ID, keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) return sendJson(res, 503, { error: 'Online payment is not configured yet. Choose COD or contact the restaurant.' });
    try {
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Math.round(order.total * 100), currency: 'INR', receipt: order.code, notes: { blue_taj_order_id: order.id } }), signal: AbortSignal.timeout(15000)
      });
      const gatewayOrder = await response.json().catch(() => ({}));
      if (!response.ok) return sendJson(res, 502, { error: cleanText(gatewayOrder.error?.description || 'Could not create payment. Please retry or use COD.', 250) });
      await storage.updateOrder(order.id, { gatewayOrderId: gatewayOrder.id });
      return sendJson(res, 200, { key: keyId, orderId: gatewayOrder.id, amount: gatewayOrder.amount, currency: gatewayOrder.currency, name: order.name, phone: order.phone, description: `BLUE TAJ ${order.code}` });
    } catch { return sendJson(res, 502, { error: 'Payment gateway is unreachable. Please retry or use COD.' }); }
  }

  if (req.method === 'POST' && pathname === '/api/payments/verify') {
    const input = await readBody(req);
    const order = await storage.getOrder(cleanText(input.orderId, 100));
    if (!order || !order.gatewayOrderId || order.gatewayOrderId !== input.razorpay_order_id) return sendJson(res, 400, { error: 'Payment does not match this order.' });
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) return sendJson(res, 503, { error: 'Payment verification is not configured.' });
    const expected = createHmac('sha256', secret).update(`${order.gatewayOrderId}|${String(input.razorpay_payment_id || '')}`).digest('hex');
    if (!constantTimeHexEqual(expected, String(input.razorpay_signature || ''))) return sendJson(res, 400, { error: 'Payment verification failed.' });
    try {
      const paymentResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(input.razorpay_payment_id)}`, {
        headers: { Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${secret}`).toString('base64')}` }, signal: AbortSignal.timeout(12000)
      });
      const payment = await paymentResponse.json().catch(() => ({}));
      if (!paymentResponse.ok || payment.order_id !== order.gatewayOrderId || payment.status !== 'captured' || Number(payment.amount) !== Math.round(order.total * 100)) return sendJson(res, 409, { error: 'Payment has not been captured yet. Please wait a moment or contact the restaurant.' });
    } catch { return sendJson(res, 502, { error: 'Could not confirm payment status. The gateway will retry confirmation; contact the restaurant if needed.' }); }
    return sendJson(res, 200, await storage.updateOrder(order.id, {
      gatewayPaymentId: cleanText(input.razorpay_payment_id, 100),
      paymentStatus: 'Paid', status: 'Pending', paidAt: new Date().toISOString()
    }));
  }

  const statusMatch = pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
  if (req.method === 'PATCH' && statusMatch) {
    const { status } = await readBody(req);
    const allowed = ['Awaiting Payment', 'Pending', 'Preparing', 'Ready', 'Served / Completed', 'Cancelled'];
    if (!allowed.includes(status)) return sendJson(res, 400, { error: 'Invalid order status.' });
    const order = await storage.getOrder(statusMatch[1]);
    if (!order) return sendJson(res, 404, { error: 'Order not found.' });
    if (order.paymentMethod === 'Online' && order.paymentStatus !== 'Paid' && status !== 'Cancelled') return sendJson(res, 409, { error: 'Confirm payment before moving this order to the kitchen.' });
    const updates = { status };
    if (status === 'Served / Completed' && order.whatsappReceipt?.status !== 'sent') updates.whatsappReceipt = await sendOrderReceipt(order);
    return sendJson(res, 200, await storage.updateOrder(order.id, updates));
  }

  const qrMatch = pathname.match(/^\/api\/qr\/(T(?:[1-9]|10))$/i);
  if (req.method === 'GET' && qrMatch) {
    const table = qrMatch[1].toUpperCase();
    const configuredBase = cleanText(url.searchParams.get('base'), 1000);
    const base = configuredBase || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host || `localhost:${PORT}`}/`;
    let target;
    try { target = new URL(base); } catch { return sendJson(res, 400, { error: 'Enter a valid website URL for the QR code.' }); }
    if (!['http:', 'https:'].includes(target.protocol)) return sendJson(res, 400, { error: 'QR website URL must use HTTP or HTTPS.' });
    target.searchParams.set('table', table);
    const png = await QRCode.toBuffer(target.toString(), { type: 'png', width: 320, margin: 2, errorCorrectionLevel: 'H' });
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
    return res.end(png);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 404, { error: 'Route not found.' });
  const requestedPath = pathname === '/' ? '/indux.html' : pathname;
  const filename = path.resolve(ROOT, `.${requestedPath}`);
  if (!filename.startsWith(`${ROOT}${path.sep}`)) return sendJson(res, 403, { error: 'Forbidden.' });
  let stat;
  try { stat = fs.statSync(filename); } catch { return sendJson(res, 404, { error: 'Not found.' }); }
  if (!stat.isFile()) return sendJson(res, 404, { error: 'Not found.' });
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filename).toLowerCase()] || 'application/octet-stream', 'Content-Length': stat.size, 'X-Content-Type-Options': 'nosniff' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filename).pipe(res);
}

const handler = (req, res) => {
  route(req, res).catch((error) => {
    if (error instanceof storage.StorageError) {
      if (!res.headersSent) sendJson(res, error.statusCode, { error: error.message });
      return;
    }
    console.error(error);
    if (!res.headersSent) sendJson(res, 500, { error: 'The server could not complete this request.' });
    else res.destroy();
  });
};

module.exports = handler;

// Keep the existing local development server, but do not open a port when this
// module is loaded by a Vercel Function.
if (require.main === module) {
  const server = http.createServer(handler);
  server.listen(PORT, process.env.HOST || '127.0.0.1', () => {
    console.log(`Blue Taj server running on http://localhost:${PORT}`);
    if (!process.env.ADMIN_PASSWORD) console.log(`Temporary kitchen admin password: ${ADMIN_PASSWORD}`);
    if (!process.env.VERCEL && !process.env.SUPABASE_URL) console.log('Using local JSON storage. Configure Supabase for durable shared data.');
  });
}
