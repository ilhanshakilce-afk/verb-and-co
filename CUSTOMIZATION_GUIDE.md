# VERB AND CO — Owner Customization & Brand Swap Guide

This standalone workspace mirrors the complete URBAIN enterprise architecture (Storefront, Product Atelier, Checkout, Customer Portal `/account`, RBAC/MFA Admin Portal `/admin`, AI Concierge, Nonce CSP, PostgreSQL + RLS, Redis rate-limiting, SSLCommerz v4, and 34 Automated Security & E2E Tests) cleanly rebranded for **VERB AND CO**.

Because the site uses starter leathercraft catalog slots so every flow runs immediately today, update the 4 areas below whenever you receive VERB AND CO's final brand assets:

## 1. Swap Official Logo, Hero Wordmark & Favicons
- **Hero Center Logo:** Replace [extracted_assets/verb_wordmark_hero.svg](extracted_assets/verb_wordmark_hero.svg) with your final transparent white logo SVG/PNG (update `src` in [verbandco.html](verbandco.html) if you use PNG).
- **Header Monogram & Footer Crests:** Replace [extracted_assets/verb_monogram_icon.svg](extracted_assets/verb_monogram_icon.svg), [verb_crest_forest.svg](verb_crest_forest.svg), and [verb_crest_gold.svg](verb_crest_gold.svg).
- **Browser Tab & Apple Touch Icons:** Replace `verb_favicon.svg`, `verb_favicon_{32,48,180,192}.png`, and `favicon.ico`.

## 2. Swap Official Products, Photos, SKUs & Pricing
- **Master Product Database (Single Source of Truth):** Edit [products_data.js](products_data.js) (`VERB_PRODUCTS_REGISTRY`). Both backend server pricing (`verb_server.py` / `verb_db.py`), Search (`verb_search.js`), Cart (`verb_cart.js`), PDP (`verb_product_page.js`), and Checkout read directly from this registry.
- **Product & Video Media:** Put product photography inside [extracted_assets/store/](extracted_assets/store/) and brand hero/editorial videos inside [extracted_assets/video/](extracted_assets/video/).
- **Storefront Showcase Carousels & Collection Pages:** Update the cards/navigation titles in [verbandco.html](verbandco.html), [bags.html](bags.html), [backpacks.html](backpacks.html), [accessories.html](accessories.html), [professionals.html](professionals.html), [women.html](women.html), [women-accessories.html](women-accessories.html), [jackets.html](jackets.html), [wallets.html](wallets.html), and [bestsellers.html](bestsellers.html).

## 3. Update Official Domain, Email, Phone & Flagship Address
- **Contact Details:** Update placeholder values (`concierge@verbandco.com.bd`, `https://verbandco.com.bd`, `@verbandco_bd`, `+8801774041984`, and Dhaka salon address) across:
  - [verb_server.py](verb_server.py), [verb_chat.py](verb_chat.py), [verb_sslcommerz.py](verb_sslcommerz.py)
  - [verb_account.js](verb_account.js) (`SENDER_EMAIL`)
  - [.well-known/brand-origins.json](.well-known/brand-origins.json), [.well-known/security.txt](.well-known/security.txt), [DNS_SECURITY_RECORDS.md](DNS_SECURITY_RECORDS.md)
  - Footer contact lines across `.html` pages.

## 4. Pick Brand Color Palette (Optional)
- Open [palettes.html](palettes.html) locally to preview all 15 luxury colorway options and apply your chosen `--forest` / `--gold` hex variables across CSS.
