# Cinescope (CS)

Cinescope (shown as **CS** in the app) is a personal anime rating diary in the spirit of Letterboxd/Podiums: log what you watched, rate it in half stars, write a review, and share a card to your Instagram Story. Installable PWA, all data stays on your device (IndexedDB), anime data from [AniList](https://anilist.co).

## Run locally

Requires Node.js 20+ (only for tests and the local server; the app itself has no build step and no dependencies).

```powershell
npm test
npm run dev
```

Then open http://127.0.0.1:5173/.

## Layout

- `app/` — the deployed app (static files only)
- `tests/` — `node --test` unit tests
- `scripts/` — dev server, security check, manual test scripts
- `docs/` — system design (phase 1) and implementation plan/logs (phase 2); see `docs/README.md`
- `tools/docs-viewer/` — builds the single-page docs viewer
