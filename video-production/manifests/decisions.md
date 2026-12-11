# Decision log

## Capture source
Local backend failed (ModuleNotFoundError pydantic_settings, backend/app/main.py:16) and frontend/node_modules absent. Used the live deployment https://scentrix.iamsujoy004.workers.dev via Chrome DevTools MCP instead — genuine product, real quiz completion, real re-ranking after a Love rating. No app code changed.

## Honesty constraints honored
- Stale marketing stats (5,130+ / 91.5% / 50K+), fake testimonials, and the superseded Aethera subtitle were never shown; home screenshot cropped below the hero fold.
- Quiz adaptivity: live session reached High confidence in 8 answers, no extension shown. Scene 05 states this honestly instead of implying an extension occurred.
- Dispatcher states verified in backend/app/services/dispatcher.py (popularity -> GraphSAGE KNN -> feature Jaccard, WARM_THRESHOLD=3); film describes strategies, not internals.

## Frame fixes (after snapshot review)
- S1: hero b-roll scaled/offset to crop out the Veo watermark (final: left:-210px top:-135px 2304x1296 master; vertical portrait crop).
- S4: scale highlight corrected 5 -> 8 to match the 8.0/10 screenshot.
- S6: switched to rec-cards.png, margin-top:-230px so cards + notes are visible.
- S8: panels enlarged to 850x404.
- Check warnings remaining are dead_stretch/text-size advisories only (0 errors).

## Vertical
First attempts (center-crop, pillarbox) rejected: crop cut titles/cards, pillarbox was too small. Final: dedicated recomposed 1080x1920 HyperFrames composition (stacked layouts, larger type, captions raised).

## Narration
Kokoro voice af_heart; all 10 lines fit their scenes. Music bed CC BY 4.0 credited in manifests/licenses.md.
