# Changelog

## Evidence console

- Made the scanner the home view and gave each workspace tool a deep link so users can reach the editor without navigating past launch cards.
- Introduced paper and ink themes with a neutral accent. The severity scale uses text labels and risk-specific colors. Green identifies a scan without rule matches.
- Put evidence next to results, with keyboard-focusable source links. Kept findings visible when the original span cannot be verified.
- Added separate upload result views with filters, rows that expand on demand, and CSV export. Documents show extracted evidence beside matched findings.
- Added a saved-score timeline and saved decision and indicator summaries. History detail reconstructs mitigation guidance from stored detector IDs without keeping submitted text.
- Added an explicit API request timeout indicator, local output review, and separate public and synthetic evaluation results so their limitations stay visible.

### Verification

| Phase | Evidence |
| --- | --- |
| Audit | Baseline at 360/768/1440 px in both themes, source review, and local API smoke checks in [AUDIT.md](AUDIT.md). |
| Design system | [Six console screenshots](docs/console-screenshots/) cover 360/768/1440 px in both themes. Analyze is in the initial 900 px viewport, and neither theme scrolls horizontally at those widths. |
| Screens | Headless Chromium checked direct and legacy routes, keyboard scanning, evidence focus, PDF export, upload filtering, CSV export, and document evidence. |
| Project improvements | ESLint, TypeScript/Vite, frontend tests, pytest, and a local PostgreSQL ownership regression. The [evaluation report](docs/EVALUATION.md) describes both measured baselines. A local Lighthouse mobile run scored 100 in each of the four requested categories. |

The production database migration, OAuth smoke test and release are pending. See [known limitations](docs/KNOWN_LIMITATIONS.md).
