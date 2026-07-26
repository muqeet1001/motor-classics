# MOTOR — Rediscover the Classics

An award-style motorcycle landing page: scroll down and the cover is pulled off
the machine, frame by frame, like a hand dragging silk off steel.

**Live:** https://muqeet1001.github.io/motor-classics/

## How it works

- **Scroll-scrubbed unveil** — the hero pins for ~4 screens while GSAP
  ScrollTrigger scrubs a 121-frame sequence on a `<canvas>`; Lenis provides the
  buttery scroll. Scroll speed *is* the playhead.
- **AI-upscaled footage** — the 540p source video was upscaled 4× with
  Real-ESRGAN, supersampled down to 2048×1184, and delivered as WebP
  (the whole sequence is ~7 MB).
- **Real preloader** — frames are streamed with `fetch`, progress is measured
  from actual bytes on the wire, and every frame is decoded to an
  `ImageBitmap` before the START ENGINE gate unlocks.
- **Speedometer HUD** — a 240° SVG gauge around the bike: tick hierarchy,
  amber redline, rim-riding needle, lit arc, digital km/h readout, and a gear
  indicator (N → 6) — all wired to scroll progress.
- **Depth** — the scene shifts and tilts against the mouse; UI layers parallax
  at their own depths.
- **Ignition audio** — `sound.mp3` fires once at 90% load (subject to browser
  autoplay policy).

## Run locally

```bash
python -m http.server 8734
# open http://localhost:8734
```

No build step — plain HTML/CSS/JS. GSAP and Lenis load from CDN.

## Structure

```
index.html        markup
css/style.css     styling
js/main.js        loader, canvas sequence, GSAP timelines, speedo
frames_hd/        121 × 2048px WebP frames (used by the site)
frames/           original 540p extraction (source backup, unused)
sound.mp3         ignition audio
```
