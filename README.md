# DPV POS & DPV StockList — 100% Offline Retail Suite

**Powered by DPV Digital Solutions • © 2026**  
Developed by **Dave Villaruel**

A complete, zero-internet, browser-based Point of Sale (**DPV POS**) and Grocery Restock Companion (**DPV StockList**) built specifically for Philippine sari-sari stores, mini-marts, and retail shops.

---

## Included Files (All 100% Offline)

### 1. DPV POS (Point of Sale & Inventory)
* `index.html` — Splash screen, Cashier POS, Barcode Scanner modal, Inventory, Built-in AI Sorter, Sales History, and Settings.
* `style.css` — Dark emerald & forest green UI with 58mm/80mm thermal receipt print styles.
* `app.js` — Offline POS engine using `localStorage`, Camera/USB barcode scanning, CSV sync, AI Food/Non-Food classifier, and full JSON backup/restore.
* `manifest.json` & `icon-512.png` — Installable Progressive Web App (PWA) configuration & app icon.

### 2. DPV StockList (Grocery Ordering & Restock Companion)
* `stocklist.html` — Interactive Restock Checklist, Master Grocery List, Built-in AI Sorter, Supplier Order Summary, and CSV Reset Settings.
* `stocklist-style.css` — Matching dark emerald UI with `WAG KUMUHA` and `PAKI CHECK NG EXPIRATION` reminder badges.
* `stocklist-app.js` — Auto-syncs low-stock items from `DPV POS`, sorts Food vs Non-Food, exports `.CSV` / `.TXT`, and launches `mailto:` supplier orders.
* `stocklist-manifest.json` & `icon-stocklist-512.png` — Installable PWA configuration & app icon.

### 3. Shared Offline Service Worker & Standalone AI Sorter
* `sw.js` — Caches all application files locally so both apps run **100% offline** after the first load.
* `ai-csv-sorter.html` — Standalone offline AI Food vs Non-Food CSV generator.

---

## How to Deploy on GitHub Pages

1. Create a new repository on GitHub (e.g., `dpv-pos-suite`).
2. Upload all files from this folder into the root of your repository.
3. Go to **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / `root`)**.
4. Open your live GitHub Pages URL once on your phone, tablet, or POS terminal—then tap **Install App / Add to Home Screen** to run it **100% offline**.

---

*Powered by DPV Digital Solutions • © 2026*
