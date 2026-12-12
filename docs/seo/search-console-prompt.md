# Prompt: Google Search Console via Claude in Chrome

Paste into a Claude session on the owner's computer with the Claude in Chrome extension connected and Chrome signed in to the Google account that owns Search Console. Edit the URL list in step 3 to the pages that are new or changed.

```
Use the Claude in Chrome extension to do the following in my Google Search Console. I'm already signed in to Google in Chrome.

1. Open https://search.google.com/search-console and select the property for homequotenet.com (use the Domain property if there is one, otherwise https://homequotenet.com/). If I don't have a verified property for homequotenet.com, stop and tell me.

2. Go to Sitemaps. Submit "sitemap.xml" (full URL https://homequotenet.com/sitemap.xml). Tell me the status it shows and how many URLs it discovered.

3. Go to URL Inspection. For each URL below, inspect it, then click "Request indexing" and wait for it to confirm. If Google says the daily quota is reached, stop and tell me which ones are left.
   - https://homequotenet.com/
   - https://homequotenet.com/adu-builders
   - https://homequotenet.com/pool-contractors
   - https://homequotenet.com/roofing
   - https://homequotenet.com/kitchen-bath-remodelers
   - https://homequotenet.com/pool-contractors/los-angeles
   - https://homequotenet.com/roofing/los-angeles
   - https://homequotenet.com/adu-builders/los-angeles
   - https://homequotenet.com/guides
   - https://homequotenet.com/guides/pool-remodeling-leads

4. On https://homequotenet.com/adu-builders, click "Test live URL", then "View tested page" → Screenshot. Tell me whether the screenshot shows the real page (heading about ADU builders) or a "Vercel Security Checkpoint" / "We're verifying your browser" page. If it's the checkpoint, tell me right away; that means Google can't read the site.

5. Check Pages (Indexing report) and tell me how many pages are indexed vs not indexed, and list the top reasons for "not indexed".

Rules: don't change any settings, remove anything, or add users or owners. Don't click anything that deletes or removes. Open a new tab for this and close it when you're done. At the end, give me a short summary: sitemap status, which URLs were submitted for indexing, the live-test result, and the indexing numbers.
```
