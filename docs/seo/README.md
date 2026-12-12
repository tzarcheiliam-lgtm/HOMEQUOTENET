# SEO: how the public site is set up and what to do after changing it

Background and full history: `HOMEQUOTE_CONTEXT.md` §51.

## Where pages and lists live

- Trade pages: `content/industries/*.ts` (+ a route folder in `app/(marketing)/`). Register in `content/industries/index.ts`; the menu, footer, homepage cards, sitemap and `/llms.txt` pick it up.
- City pages: `content/locations/**`, routes `app/(marketing)/{trade}/[city]/`. Listed via `locationPages`.
- Guides: `content/guides/**`, routes `app/(marketing)/guides/`. Listed via `guides`.
- `app/sitemap.ts` and `app/llms.txt/route.ts` are built from those three lists. A new public page outside them must be added to both by hand.
- Structured data helpers: `components/marketing/json-ld.tsx` (`JsonLd`, `breadcrumbList`, `webPage`). The company itself (`#organization`) is declared once, on the homepage.

## Rules for marketing copy and metadata

- The offer is a **flat monthly management fee**; ad spend is paid separately, directly to the ad platforms; pricing is confirmed before launch. Never write pay-per-lead / pay-per-appointment / "no retainer", never quote a price.
- No guarantees, close rates, "N% more", response-time numbers or unmeasured results; never "exclusive"; never name the ad platform (Meta, Facebook, Instagram, Ads Manager). `tests/industries.test.ts`, `tests/locations.test.ts` and `tests/guides.test.ts` enforce this.
- Page titles: the marketing layout appends " · HomeQuote Network", so a page's own title stays ≤ 40 characters (≤ 60 in total). Descriptions 140–160 characters. One H1 per page, a canonical URL, and JSON-LD.
- City pages need real local substance, not the city name swapped into a template (doorway pages get penalised).

## After publishing new or changed public pages

1. Merge and confirm the production deploy is READY.
2. **Ping IndexNow** (Bing, which also feeds ChatGPT search, plus Yandex, Seznam, Naver, Yep) with only the URLs that are new or changed:

   ```bash
   node scripts/indexnow-submit.mjs https://homequotenet.com/new-page https://homequotenet.com/changed-page
   ```

   With no arguments it submits every URL in the live sitemap. If the live sitemap returns Vercel's "Security Checkpoint" page (automated requests from cloud IPs sometimes do), build and `next start` locally and pass `--sitemap=http://localhost:<port>/sitemap.xml`. Expect HTTP 200 or 202. A 403 means the key file `public/938d95fbd85743a473d401f2e09ae2c5.txt` is missing or not served.
3. **Google** does not use IndexNow. Ask the owner to submit the sitemap / request indexing in Google Search Console, or give them the ready prompt in `docs/seo/search-console-prompt.md` to run in a Claude session that has the Claude in Chrome extension connected.
