# SceneVAU-Bench website

Static, dependency-free website source for SceneVAU-Bench. It contains an Overview, interactive Leaderboard and Analytics pages, truthful Coming Soon pages for Datasets and Library & Docs, and a draft Method Submission page describing the planned Docker-based, maintainer-run evaluation (its input, output, runtime and manifest formats are placeholders until defined). Pushes to `main` validate and publish the site through GitHub Actions.

## Run locally

Use Node.js 22 or newer (Node.js 24 is used in CI).

```sh
npm ci
npm run check
npm run dev
```

Open `http://127.0.0.1:4321/`. `npm run dev` builds once and serves `dist/`; after editing source, rerun `npm run build` and reload the browser. `npm run preview` serves an existing build. `PORT=... npm run preview` changes the local port.

## Source layout

- `src/site.mjs`: all six static page templates and shared shell.
- `src/site.css`, `src/site.js`, `src/leaderboard-core.mjs`: styling, browser interactions and ranking logic.
- `data/`: one canonical public presentation dataset. `results-primary.json` has 75 rows (15 configurations × five scopes) and nine nullable metrics per row. `release.json` records precision and provenance.
- `public/figures/motivation.png`: a rendered, publication-sized copy of manuscript Figure 1 for the local preview. The original PDF is not published.
- `scripts/`: deterministic paper import, static build, local server and deployment allowlist checks.
- `tests/`: coverage, landmark score and ranking checks.
- `.github/workflows/site.yml`: validation on pushes and pull requests; automatic Pages deployment after successful `main` pushes.

The supplied `starter.zip`, `docs/`, `paper/`, and `private/` remain local and ignored. The original starter README was retained at `private/starter-README.md`. `dist/` is generated from an explicit file allowlist; it cannot inherit private source files through a blanket copy. Do not force-add ignored source material.

## Results and scientific scope

`npm run import:paper` extracts Table 3 from local `paper/latex/main_table.tex` and the authoritative published four-dataset means in Table 20 from local `paper/latex/X_suppl.tex`. It writes the canonical `data/results-primary.json`, including source hashes. `npm run verify:paper` checks the committed data against those local TeX sources; it requires the ignored starter materials and is therefore a local maintainer check, not a CI dependency. Run `npm run check` after any data update. Review new source/PDF differences before replacing a release. For a new release, create an immutable result artifact and update the release manifest rather than silently changing historical scores.

The site reports published values to their three-decimal source precision. It does not infer missing values, pool four datasets into a new global score, or assign a composite rank. LAVAD and VADTree lack extracted verdicts; their Seg@0.5, Assert and False cells are null in all scopes. A JSON export preserves null; CSV exports use blank cells. Global means come directly from Table 20 and can differ from means recomputed from rounded Table 3 cells.

Metric interpretation follows paper Section 4 and Appendix C. AUROC/AP pool frames within each dataset; semantic captions are selected using reference event intervals; Judge metrics are text-only reference agreement; Assert uses events while False uses normal prediction windows. The site labels all rows as paper evaluations. It has no container-verified submissions, spatial scores, event-level artifacts, downloads, evaluator, package or upload service.

## Deployment

The Git remote points to `scenevaubench/scenevaubench.github.io`, matching the root Pages URL. Pages uses **GitHub Actions** as its publishing source. Every push to `main` runs validation, builds and checks an allowlisted `dist/` artifact, then deploys it to the `github-pages` environment. Pull requests validate without deploying. A failed validation or build blocks publication.

Content details still to confirm before adding them to the site:

1. Public paper URL or permission to host the PDF, and citation metadata (venue/year/identifier).
2. Contact display and verified method code links. No paper PDF or unverified link is in the public build.

The manuscript introduction mentions 16 configurations, while Table 3, Table 20 and Appendix B.1 define 15 distinct configurations after excluding a duplicate and smoothed variants. The site uses those 15. The four-dataset inventory and table values were checked against the compiled manuscript; this wording discrepancy remains for maintainer review.

The implementation uses a small Node static generator and native SVG charts instead of the proposed Astro/React/charting stack. This keeps the launch build free of third-party runtime and package dependencies; its public data and routes remain separate from the future annotation and evaluator contracts.

After each push, verify the six direct routes, assets, charts, exports and 404 page at the HTTPS site. To roll back, revert the problematic commit and push the revert so the previous content is rebuilt and deployed. Keep Pages on GitHub Actions rather than branch-based publishing of the source tree.
