# Pharmacy orders

Suppliers type their discounts into a chat-like page. The pharmacy sees the best discount for each medicine, fills in how many, and gets a WhatsApp message ready to paste.

## Put it online (free Cloudflare account)

1. Put this folder in a GitHub repository.
2. In the Cloudflare dashboard, open **Workers & Pages**, create an application and import that repository. Keep the suggested settings (deploy command `npx wrangler deploy`). The database is created on the first deploy.
3. Open the web address Cloudflare gives you **straight away** and set the pharmacy name and password. The first person to open it sets the password.
4. Add your suppliers, then your medicines (paste a column from Excel).

Or from a computer with Node.js 22: `npm install`, then `npx wrangler login`, then `npm run deploy`.

## Daily use

1. **Orders > Start a new order.**
2. Send the photos in WhatsApp as usual, then **Send link on WhatsApp**.
3. When suppliers reply, their discounts appear under **Best discounts**. Answer any "Please check" question about names.
4. Put how many you need, tap **Send order to ...**, then **Copy message** and paste it in WhatsApp.

## Good to know

- Suppliers give either a discount (12.5% or 12,5%) or a price for one box/strip/bottle (230rb, 230.000, 1,5jt).
- Among discounts the highest wins; among prices for the same unit the cheapest wins. If a medicine gets both kinds, it waits in a yellow box and goes to no supplier until you choose.
- The app is in Indonesian. Change it to English in **Settings (Pengaturan) > Language (Bahasa)**.
- With `Rp` as the currency sign, `12.500` means twelve thousand five hundred.
- The price is optional. Reports only include money for items with a price. It is the normal price for one box/strip/bottle, before discount, and is remembered for next time.
- If two suppliers give the same discount, the one who replied first is shown. Tap **Others** to choose someone else.
- Anyone with an order's link can pick any supplier name, but cannot see anyone's discounts. Each order has its own link; close the order to switch the link off.
- Forgotten password: in Cloudflare, open the D1 database console, run `DELETE FROM settings WHERE key='pw'`, then open the site and set a new one. No records are lost.
- Backup: `npx wrangler d1 export pharmacy-orders --remote --output backup.sql`

## For developers

`npm run dev` runs it locally, `npm test` runs the tests, `npm run demo` builds a sample-data demo in `demo/dist`.
Server: `src/worker.js`. Supplier page: `public/supplier.js`. Dashboard: `public/admin.js`, `public/reports.js`. Name matching: `public/names.js`.
