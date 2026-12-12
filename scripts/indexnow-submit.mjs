/**
 * IndexNow: tell Bing (which also feeds ChatGPT search), Yandex, Seznam,
 * Naver and Yep that pages on homequotenet.com are new or changed, so they
 * crawl them within hours instead of waiting to find them. Google does not use
 * IndexNow; submit the sitemap in Google Search Console for Google.
 *
 *   node scripts/indexnow-submit.mjs                          # every URL in the live sitemap
 *   node scripts/indexnow-submit.mjs https://homequotenet.com/roofing ...   # just these URLs
 *   node scripts/indexnow-submit.mjs --sitemap=http://localhost:3000/sitemap.xml   # sitemap from a local build
 *
 * Run it after deploying new or changed marketing pages. The key file
 * public/<KEY>.txt must be live on the site (it proves we own the domain).
 * Submitting unchanged pages again is harmless but pointless; prefer passing
 * just the URLs that changed.
 */
const HOST = 'homequotenet.com';
const KEY = '938d95fbd85743a473d401f2e09ae2c5';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';

const args = process.argv.slice(2);
const sitemapArg = args.find((a) => a.startsWith('--sitemap='))?.slice('--sitemap='.length);
let urls = args.filter((a) => /^https?:\/\//.test(a));

if (urls.length === 0) {
  const sitemap = sitemapArg ?? `https://${HOST}/sitemap.xml`;
  const res = await fetch(sitemap);
  const xml = await res.text();
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  if (urls.length === 0) {
    console.error(`No <loc> entries in ${sitemap} (HTTP ${res.status}). If it returned a bot-check page, pass --sitemap= from a local build.`);
    process.exit(1);
  }
}

// IndexNow only accepts URLs on the host the key belongs to.
const own = urls.filter((u) => new URL(u).host === HOST);
if (own.length !== urls.length) console.warn(`Skipping ${urls.length - own.length} URL(s) not on ${HOST}.`);

const res = await fetch(ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: own.slice(0, 10000) }),
});
// 200 = accepted, 202 = accepted while the key is being verified. 403 = key file not found or wrong.
console.log(`IndexNow: HTTP ${res.status} for ${own.length} URL(s)`);
if (res.status >= 300) {
  console.error(await res.text().catch(() => ''));
  process.exit(1);
}
