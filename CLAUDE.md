# Instructions for Claude Code / Codex / future AI sessions

Before making any significant change to this repository, read
**`HOMEQUOTE_CONTEXT.md`** at the repo root. It is the current technical
source of truth (routes, roles/RLS, database, workflows, integrations,
billing, known issues) — verified against the actual code, not just old docs.

After any meaningful architectural, feature, integration, route, role,
database, or workflow change, update `HOMEQUOTE_CONTEXT.md` to match.

## SEO and the public marketing site

Before changing public pages (`app/(marketing)/`, `content/industries`,
`content/locations`, `content/guides`), read **`docs/seo/README.md`**: copy
rules (flat monthly fee, no guarantees, never name the ad platform), title and
description limits, and where the sitemap and `/llms.txt` get their lists.

After new or changed public pages are live in production, ping IndexNow with
those URLs: `node scripts/indexnow-submit.mjs <url> …` (details in
`docs/seo/README.md`). For Google, point the owner to
`docs/seo/search-console-prompt.md`.
