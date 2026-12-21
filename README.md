# Cinescope (CS)

Cinescope (shown as **CS** in the app) is a personal anime rating diary in the spirit of Letterboxd/Podiums: log what you watched, rate it 1.0–10.0, write a review, share a card to your Instagram Story, and turn a long review into a TikTok photo carousel. Installable PWA, all data stays on your device (IndexedDB), anime data from [AniList](https://anilist.co).

**App:** https://postfoxes.github.io/media-notelist/ (deployed from `app/` by `.github/workflows/deploy.yml` on every push to `main`).

## Run locally

Requires Node.js 20+ (only for tests and the local server; the app itself has no build step and no dependencies).

```powershell
npm test
npm run dev
```

Then open http://127.0.0.1:5173/. The service worker is off on the local server; add `?sw=1` to test offline mode, `?sw=0` to turn it off again.

## Release

1. Bump `APP_VERSION` in `app/version.js`, then run `node scripts/gen-sw-manifest.mjs`.
2. Update `CHANGELOG.md`.
3. `npm test` and `node scripts/check-security.mjs`, then push to `main`.

## Layout

- `app/` — the deployed app (static files only)
- `tests/` — `node --test` unit tests
- `scripts/` — dev server, security check, manual test scripts
- `docs/` — system design (phase 1) and implementation plan/logs (phase 2); see `docs/README.md`
- `tools/docs-viewer/` — builds the single-page docs viewer
