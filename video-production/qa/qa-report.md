# QA report — Scentrix 60s film

## Render probes (ffprobe)
- Master: h264 1920x1080 30fps, nb_frames=1800, duration=60.000s, aac 48kHz 2ch. PASS
- Vertical (recomposed): h264 1080x1920 30fps, nb_frames=1800, duration=60.000s. PASS (see manifest)
- Preview: h264 960x540 30fps, 1800 frames, 60.000s. PASS

## Visual review
- All 10 scenes snapshotted and viewed (master + vertical): hook clean (watermark cropped out), home crop avoids stale Aethera headline/stats, quiz scale highlights 8 matching screenshot, recommendations cards legible, feedback before/after legible, detail notes (Pistachio/Bergamot/Cardamom/Pink Pepper; Tuberose/Ylang-Ylang/Jasmine; Coconut/Amber/Tonka/Benzoin) readable, closing logo card correct.
- Contact sheet: video-production/qa/contact-sheet-10frames.jpg
- HyperFrames check: 0 errors (master and vertical). Remaining warnings: dead_stretch holds + small-text advisories — accepted, motion is scene-paced with VO.

## Claims audit
- No invented statistics, testimonials, or features shown.
- Adaptive quiz copy matches observed live behavior (8 answers -> High confidence, no extension needed in this session).
- Three-strategy copy matches dispatcher.py states.
- 18 families matches frontend/src/lib/families.ts.

## Audio
- VO lines 01-10 generated (af_heart), each within its scene window.
- Music bed 60s, credited CC BY 4.0 (Sascha Ende).
- Subtitles: video-production/subtitles/*.srt + *.vtt, timed to scene boundaries.
