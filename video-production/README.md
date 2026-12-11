# Scentrix — 60s Product Film (video-production)

A premium 60-second product film built with the **brag** + HyperFrames workflow, entirely from genuine product footage. No app code was changed.

## Deliverables
| File | What |
|---|---|
| `renders/master/scentrix-product-film-60s-1080p.mp4` | **Master** — 1920×1080, 30fps, 60.0s, h264 + AAC 48kHz |
| `renders/social/scentrix-product-film-60s-vertical-1080x1920.mp4` | **Vertical** — true recomposed 1080×1920 layout (not a crop) |
| `renders/previews/scentrix-product-film-60s-preview-960x540.mp4` | Preview — 960×540 |
| `renders/previews/scentrix-product-film-poster.jpg` | Poster frame (hook at 1.5s) |
| `renders/previews/scentrix-film-loop-preview.webp` | Looping animated preview embedded in the root README (autoplays/loops on GitHub; click through to the master MP4) |
| `subtitles/scentrix-product-film-60s.srt` / `.vtt` | Scene-timed captions |
| `qa/contact-sheet-10frames.jpg`, `qa/qa-report.md` | QA evidence |
| `manifests/asset-manifest.json`, `licenses.md`, `decisions.md` | Provenance, credits, decision log |

## Story (10 scenes)
1. Hook — fragrance b-roll, "shouldn't be guesswork" · 2. Discover around your taste (live home) · 3. 18 fragrance families · 4. Quiz: rate 1–10 (8 highlighted) · 5. Adaptive discovery — honest note (8 answers → High confidence, no extension needed in this session) · 6. Personalized recommendations (live cards) · 7. Three strategies: Popular / Graph-based / Feature-based (dispatcher.py) · 8. Live feedback re-ranking (real Love click) · 9. Fragrance detail — soleil-blanc notes · 10. Logo card — "No account required to begin"

## How it was made
- **Capture:** live deployment `https://scentrix.iamsujoy004.workers.dev` via Chrome DevTools (local backend was missing `pydantic_settings`; frontend deps absent). Real quiz completion, real recommendations, real re-ranking, real detail page.
- **Compositions:** `composition/index.html` (1920×1080) and `composition-vertical/index.html` (1080×1920, stacked layout, larger type). HyperFrames check: **0 errors** on both.
- **Voiceover:** Kokoro-ONNX `af_heart`, 10 lines, each inside its scene window.
- **Music:** "Happy Beats" by Sascha Ende (ende.app), CC BY 4.0 — credited in `manifests/licenses.md`.

## Re-render
Use the cached HyperFrames CLI 0.10.33 from `video-production/composition/` (see `manifests/asset-manifest.json`); set `HYPERFRAMES_PYTHON` to the venv python with kokoro-onnx installed. Run `hyperframes check`, then `hyperframes snapshot --at ...` to review frames, then `hyperframes render --quality high`.

## Honesty notes
Stale hero stats/testimonials and the superseded Aethera subtitle were deliberately cropped out and never appear. No statistics, features, or outcomes were invented; every claim maps to verified repo truth or the live session (see `manifests/decisions.md`).
