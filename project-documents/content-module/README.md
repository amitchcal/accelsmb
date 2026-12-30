# Content module

- `joined-trial-1acf714.bundle` holds the branch `trial-join`: the finished main app (growth-and-roles, 8a9ffb1) with the content module joined. It needs commit 785c00c to be present. **Use this one.** `git fetch <path>/joined-trial-1acf714.bundle trial-join:trial-join`
- `joined-trial-3a62a15.bundle` is the earlier joining, without the three fixes of 8a9ffb1. Do not use it.
- `content-module.bundle` holds the content module alone, before joining. Kept only as a record.
- Do not put the joined version in the folder Amit is testing until that testing is finished. Later fixes on growth-and-roles are merged into `trial-join` first.

## What changed in joining
- Switches: `content`, `content_social`, `content_google_posts`, `content_articles`, `content_areas`, `content_search_results`; off for new clients; not offered to clinics, pharmacies and labs until `HEALTH_RULES.confirmedOn` is set.
- New permission `content.prepare`: the agency, and managers who may send offers. The owner reads and approves only. To let owners prepare posts, change the owner line in `can` (`packages/core/src/rbac.ts`); owners would then also see unfinished drafts.
- `POST /site/:site/visit` counts the source of a visit and the reads of a page in one call.
- Visitors from Gmail, Docs and similar Google products no longer count as Google searches.
- Migrations 0010 to 0015. 0012 leaves the list of sources to 0006; 0015 closes the figures to shop staff. All were also applied to a sample database made by the main app.
- The phone app has a new part, `expo-image-picker`, so it needs a new build. Run `npm ci` after joining.

## Before real use
- Articles and area pages need the client's own domain and `CUSTOM_DOMAINS=1`.
- `tenant_secrets.meta_token` is shared by the Facebook Page and Instagram; split it when the Meta sign-in is built.
- Instagram calls, and Facebook posts with several photos, were not checked against Meta's current documents.
- Waiting for others: ORG-11 (Meta), ORG-13 (Search Console), ORG-15 (lawyer and reviewer).
