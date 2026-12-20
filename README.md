# Blue Taj restaurant site and backend

The front end reads its catalog from `menu-data.js`. The Node server uses the same file for menu data, verified order prices, billing totals, printable table QR codes and kitchen orders.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Copy `.env.example` to `.env`; set a private `ADMIN_PASSWORD` (username defaults to `THE_BLUE_TAJ`).
4. Run `npm start`.
5. Open `http://localhost:3000`.

## Deploy to Vercel

`index.html` is the Vercel entry page and `api/[...path].js` adapts the existing Node routes to Vercel Functions. Set `ADMIN_PASSWORD`, `SUPABASE_URL`, and the server-only `SUPABASE_SECRET_KEY` as Vercel Secrets in Production before accepting orders. A legacy `SUPABASE_SERVICE_ROLE_KEY` is also accepted. Never add database secrets to browser-prefixed variables or commit them. `ADMIN_USERNAME` defaults to `THE_BLUE_TAJ`. Add the WhatsApp and Razorpay variables there only if those integrations are configured.

Orders, menu edits, gallery edits, and restaurant settings use Supabase when configured. The migration in `supabase/migrations/202612200001_restaurant_schema.sql` creates the tables, grants access only to the server role, enables RLS, and creates the atomic order-write RPC. Apply it to the Blue Taj Supabase project, then add the project URL and a server-side secret key to Vercel Production. `/api/health` reports whether durable storage is connected; the hosted app refuses order writes when Supabase is missing or unreachable instead of saving orders to ephemeral serverless disk. Local development without Supabase continues to use `data/*.json` files.

Kitchen admin username is `ADMIN_USERNAME` (default `THE_BLUE_TAJ`); its password is the private `ADMIN_PASSWORD` value in `.env`. Admin sessions are stateless HMAC-signed tokens so they work across serverless function instances. If the password is unset locally, the server creates and prints a random temporary password each time it starts. The server listens on this computer only by default. Set `HOST=0.0.0.0` only when you want other devices on your local network to connect, and choose a strong `ADMIN_PASSWORD` first.

## Included backend

- `GET /api/menu` returns the restaurant catalog.
- `GET /api/health` reports whether the durable data store is ready.
- `POST /api/orders` checks dish IDs and prices on the server, calculates subtotal, optional delivery and total, then saves the order and its lines atomically.
- `GET /api/orders` and `PATCH /api/orders/:id/status` require a kitchen admin session.
- `GET /api/qr/:table?base=https://your-site/` creates a printable PNG QR for tables T1 through T10.
- `GET /api/settings` and `POST /api/settings` provide the delivery charge and WhatsApp contact. Updating settings requires a kitchen admin session.
- Takeaway checkout supports Cash on Delivery or Razorpay online payment. Payment orders are created and signatures verified on the Node server.
- The admin panel includes order/payment confirmation, table QR codes, menu item management, and the ambience gallery editor.
- Menu, gallery, restaurant settings, orders, payment updates, and receipt state persist in Supabase when deployed. Local development without Supabase uses `data/*.json`.

## Online payments

Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env` using Razorpay test keys first. The server creates an INR order, sends the public key and amount to Checkout, verifies the returned payment signature and confirms the captured amount before marking it paid. Razorpay requires a server-created order and signature verification before fulfilment ([Standard Checkout guide](https://razorpay.com/docs/payments/international-payments/accept-international-payments-from-indian-customers/standard-integration/saas)). Set `RAZORPAY_WEBHOOK_SECRET` and configure the Razorpay webhook URL as `https://your-domain/api/webhooks/razorpay` for payment event reconciliation. Use live credentials only after completing account activation and test transactions.

## Automatic WhatsApp bill

When the kitchen marks an order `Served / Completed`, the server sends an itemized thank-you bill to the customer's order phone using Meta's WhatsApp Cloud API. Copy `.env.example` to `.env` and set `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` from the connected WhatsApp Business app. The Cloud API message endpoint uses `/{Phone-Number-ID}/messages`.

For a completion message initiated outside WhatsApp's customer-service window, configure `WHATSAPP_RECEIPT_TEMPLATE` to an approved utility template in the selected language. Its body must have four text variables in this order: customer name, order code, itemized lines with subtotal/delivery, and total. Without a template, the server sends a text message (which requires an open customer-service window). The kitchen dashboard reports whether the receipt was sent, could not be configured, or failed. Keep the access token private in `.env`; never put it in browser code.

Orders and settings are kept as JSON files on this machine. Keep the server process running while taking orders. For a hosted site, deploy the Node server and HTTPS URL together, set the QR manager's website URL to that public URL, and use persistent storage with backups.
