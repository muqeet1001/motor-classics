/* ═══════════════════════════════════════════
   MOTOR — Rediscover the Classics
   Scroll-driven frame sequence + GSAP + depth
   ═══════════════════════════════════════════ */

gsap.registerPlugin(ScrollTrigger);

const FRAME_COUNT = 121;
const framePath = (i) => `frames_hd/frame_${String(i + 1).padStart(4, "0")}.webp`;

const canvas = document.getElementById("sequence");
const ctx = canvas.getContext("2d");
const images = new Array(FRAME_COUNT);
const playhead = { frame: 0 };

const isTouch = matchMedia("(hover: none)").matches;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ─── Canvas: retina-sharp, cover-fit ─── */
function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  render();
}

function render() {
  const img = images[Math.round(playhead.frame)];
  if (!img) return;
  const cw = canvas.width, ch = canvas.height;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const scale = Math.max(cw / iw, ch / ih);
  const dw = iw * scale, dh = ih * scale;
  ctx.clearRect(0, 0, cw, ch);
  ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
}

/* ─── Real loader: streamed bytes, decoded frames, gated entry ───
   Progress is measured from actual network chunks (per-file
   loaded/total), and a frame only counts as done after the image
   is fully DECODED — the site cannot be entered before that. */
const counterEl = document.getElementById("loadCounter");
const barEl = document.getElementById("loadBar");

const CONCURRENCY = 8;
const fileProgress = new Float32Array(FRAME_COUNT); // 0..1 each
let framesDone = 0;
let bytesLoaded = 0;
let loadingDone = false;

function updateLoaderUI() {
  let sum = 0;
  for (let i = 0; i < FRAME_COUNT; i++) sum += fileProgress[i];
  const pct = Math.floor((sum / FRAME_COUNT) * 100);
  counterEl.textContent = pct;
  barEl.style.width = pct + "%";
  if (pct >= 90) playIgnitionOnce(); // the one sound moment
}

async function loadFrame(i, attempt = 0) {
  try {
    const res = await fetch(framePath(i));
    if (!res.ok) throw new Error("HTTP " + res.status);

    const total = +res.headers.get("Content-Length") || 0;
    let blob;
    if (res.body && total) {
      // stream chunks so progress reflects real bytes on the wire
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        bytesLoaded += value.length;
        fileProgress[i] = Math.min(received / total, 0.99);
        updateLoaderUI();
      }
      blob = new Blob(chunks, { type: "image/webp" });
    } else {
      blob = await res.blob();
      bytesLoaded += blob.size;
    }

    // decode before counting the frame as ready
    if ("createImageBitmap" in window) {
      images[i] = await createImageBitmap(blob);
    } else {
      const img = new Image();
      img.src = URL.createObjectURL(blob);
      await img.decode();
      images[i] = img;
    }

    fileProgress[i] = 1;
    framesDone++;
    updateLoaderUI();
  } catch (err) {
    if (attempt < 2) {
      fileProgress[i] = 0;
      return loadFrame(i, attempt + 1);
    }
    console.warn("frame failed after retries:", framePath(i), err);
    fileProgress[i] = 1; // don't wedge the loader on one dead frame
    framesDone++;
    updateLoaderUI();
  }
}

(async function preload() {
  let next = 0;
  async function worker() {
    while (next < FRAME_COUNT) {
      const i = next++;
      await loadFrame(i);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  loadingDone = true;
  boot();
})();

/* ─── Ignition sound: plays exactly once on START ENGINE ─── */
const AUDIO_CANDIDATES = [
  "sound.mp3", "sound.mp4", "sound.wav",
  "audio/loading.mp3", "audio/loading.mp4", "audio/loading.wav",
  "audio/engine.mp3", "audio/engine.mp4", "audio/engine.wav",
  "loading.mp3", "engine.mp3", "engine.mp4", "engine.wav",
];

const ignitionAudioSrc = (async () => {
  for (const p of AUDIO_CANDIDATES) {
    try {
      const r = await fetch(p, { method: "HEAD" });
      if (r.ok) return p;
    } catch (_) { /* keep trying */ }
  }
  return null;
})();

let ignitionPlayed = false;
async function playIgnitionOnce() {
  if (ignitionPlayed) return;
  ignitionPlayed = true;
  const src = await ignitionAudioSrc;
  if (!src) return;
  const a = new Audio(src);
  a.volume = 0.85;
  a.play().catch(() => {
    // browsers refuse audio before the first user gesture; retry on a
    // click only while loading is still running — never afterwards
    if (!loadingDone) {
      const retry = () => { if (!loadingDone && a.paused) a.play().catch(() => {}); };
      window.addEventListener("pointerdown", retry, { once: true });
    }
  });
}

/* ─── Boot: intro + scroll story + depth ─── */
function boot() {
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  // centering lives in GSAP percentages so parallax x/y composes
  // with it instead of clobbering a CSS translate()
  gsap.set(".hero__ring", { xPercent: -50, yPercent: -50 });
  gsap.set(".hero__cta", { yPercent: -50 });
  gsap.set(".finale", { xPercent: -50 });

  buildSpeedo();

  /* Lenis smooth scroll, driven by GSAP's ticker */
  const lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  /* gate entry behind a user gesture so the engine can start */
  lenis.stop();
  const pre = document.getElementById("preloader");
  const enterBtn = document.getElementById("enterBtn");
  pre.classList.add("is-ready");
  enterBtn.disabled = false;
  enterBtn.addEventListener("click", () => {
    lenis.start();
    introTimeline();
  }, { once: true });

  scrollStory();
  if (!reducedMotion) ringAnimations();
  if (!isTouch && !reducedMotion) depthSystem();
  specsReveals();
  marquee();

  // anchor links through Lenis
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const target = document.querySelector(a.getAttribute("href"));
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { duration: 1.6 });
    });
  });
}

/* ─── Intro: curtain up, nav + headline in ─── */
function introTimeline() {
  const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

  tl.to("#preloader", {
    yPercent: -100,
    duration: 1.1,
    ease: "power4.inOut",
    delay: 0.35,
    onComplete: () => document.getElementById("preloader").remove(),
  })
    .from("#nav", { y: -40, opacity: 0, duration: 1 }, "-=0.45")
    .from(".headline__top .headline__mask", { yPercent: 110, duration: 1.2, ease: "power4.out" }, "-=0.7")
    .from(".headline__bottom .headline__mask", { yPercent: 110, duration: 1.2, ease: "power4.out" }, "-=1.0")
    .from(".hero__ring svg", { scale: 0.85, opacity: 0, duration: 1.4, ease: "power2.out" }, "-=1.0")
    .from(".hero__cta", { x: 30, opacity: 0, duration: 0.9 }, "-=1.0")
    .from(".hero__caption", { y: 16, opacity: 0, duration: 0.9 }, "-=0.8")
    .from(".hero__share", { y: 16, opacity: 0, duration: 0.9 }, "-=0.8");
}

/* ─── Speedometer ring ───
   240° scale (gap at the bottom), 0–280 km/h, amber redline,
   rim-riding needle so the bike stays visible through the ring. */
const SPEEDO = {
  max: 280,          // top of the scale
  redline: 240,      // redline zone start
  startAngle: -120,  // degrees from 12 o'clock, scale start
  sweep: 240,        // total scale sweep in degrees
};

function speedoPoint(angleDeg, radius) {
  const a = (angleDeg * Math.PI) / 180;
  return { x: 300 + radius * Math.sin(a), y: 300 - radius * Math.cos(a) };
}

function buildSpeedo() {
  const NS = "http://www.w3.org/2000/svg";
  const ticks = document.querySelector(".speedo__ticks");
  const labels = document.querySelector(".speedo__labels");
  const angleOf = (v) => SPEEDO.startAngle + (v / SPEEDO.max) * SPEEDO.sweep;

  for (let v = 0; v <= SPEEDO.max; v += 10) {
    const major = v % 40 === 0;
    const half = !major && v % 20 === 0; // mid ticks between numbers
    const ang = angleOf(v);
    const o = speedoPoint(ang, 296);
    const i = speedoPoint(ang, major ? 276 : half ? 283 : 288);
    const line = document.createElementNS(NS, "line");
    line.setAttribute("x1", o.x); line.setAttribute("y1", o.y);
    line.setAttribute("x2", i.x); line.setAttribute("y2", i.y);
    line.setAttribute("stroke-width", major ? 2.2 : half ? 1.2 : 0.7);
    line.setAttribute("opacity", major ? 0.8 : half ? 0.45 : 0.28);
    if (v >= SPEEDO.redline) line.setAttribute("stroke", "var(--accent)");
    ticks.appendChild(line);

    if (major) {
      const p = speedoPoint(ang, 250);
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", p.x); t.setAttribute("y", p.y + 5);
      t.setAttribute("text-anchor", "middle");
      if (v >= SPEEDO.redline) t.setAttribute("class", "is-red");
      t.textContent = v;
      labels.appendChild(t);
    }
  }

  // arc geometry shared by the track, the lit fill, and the redline
  const arcPath = (v0, v1, r) => {
    const p0 = speedoPoint(angleOf(v0), r), p1 = speedoPoint(angleOf(v1), r);
    const large = ((v1 - v0) / SPEEDO.max) * SPEEDO.sweep > 180 ? 1 : 0;
    return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
  };

  document.querySelector(".speedo__arc-track").setAttribute("d", arcPath(0, SPEEDO.max, 302));
  document.querySelector(".speedo__redline").setAttribute("d", arcPath(SPEEDO.redline, SPEEDO.max, 296));

  // lit arc starts fully hidden via dash offset, revealed by scroll
  const lit = document.querySelector(".speedo__arc-lit");
  lit.setAttribute("d", arcPath(0, SPEEDO.max, 302));
  const litLen = lit.getTotalLength();
  lit.style.strokeDasharray = litLen;
  lit.style.strokeDashoffset = litLen;

  // needle rests at zero
  gsap.set(".speedo__needle", { rotation: SPEEDO.startAngle, svgOrigin: "300 300" });
}

function ringAnimations() {
  gsap.to(".hero__ring svg", {
    scale: 1.018,
    duration: 3.2,
    yoyo: true,
    repeat: -1,
    ease: "sine.inOut",
  });
}

/* ─── The scroll story: pin hero, scrub frames ─── */
function scrollStory() {
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: "#hero",
      start: "top top",
      end: "+=380%",
      pin: true,
      scrub: 0.6,
      anticipatePin: 1,
    },
  });

  // frame scrub across the whole pin
  tl.to(playhead, {
    frame: FRAME_COUNT - 1,
    ease: "none",
    duration: 1,
    onUpdate: render,
  }, 0);

  // speedometer: needle sweeps 0 → 280 km/h with the unveil
  tl.to(".speedo__needle", {
    rotation: SPEEDO.startAngle + SPEEDO.sweep,
    ease: "none",
    duration: 0.85,
    svgOrigin: "300 300",
  }, 0);
  // lit arc chases the needle
  const lit = document.querySelector(".speedo__arc-lit");
  tl.to(lit.style, {
    strokeDashoffset: 0,
    ease: "none",
    duration: 0.85,
  }, 0);

  const speed = { v: 0 };
  const speedText = document.querySelector(".speedo__value");
  const gearText = document.querySelector(".speedo__gear");
  const speedoSvg = document.getElementById("speedo");
  const GEARS = [[0, "N"], [1, "1"], [40, "2"], [85, "3"], [130, "4"], [180, "5"], [230, "6"]];
  tl.to(speed, {
    v: SPEEDO.max,
    ease: "none",
    duration: 0.85,
    onUpdate: () => {
      const v = Math.round(speed.v);
      speedText.textContent = String(v).padStart(3, "0");
      let g = "N";
      for (const [min, label] of GEARS) if (v >= min) g = label;
      gearText.textContent = g === "N" ? "N" : "GEAR " + g;
      speedoSvg.classList.toggle("is-redline", v >= SPEEDO.redline);
    },
  }, 0);

  // scroll cta dies immediately
  tl.to(".hero__cta", { opacity: 0, x: 24, duration: 0.08 }, 0.02);

  // headline splits apart as the cloth lifts
  tl.to(".headline__top .headline__mask", { yPercent: -120, ease: "power2.in", duration: 0.22 }, 0.10);
  tl.to(".headline__bottom .headline__mask", { yPercent: 120, ease: "power2.in", duration: 0.22 }, 0.12);
  tl.to(".hero__caption", { opacity: 0, y: 20, duration: 0.15 }, 0.10);

  // ring dissolves once the cloth is off
  tl.to(".hero__ring", { opacity: 0, scale: 1.12, transformOrigin: "50% 50%", duration: 0.15 }, 0.68);

  // finale line fades up over the revealed machine
  tl.fromTo(".finale",
    { opacity: 0, y: 46 },
    { opacity: 1, y: 0, ease: "power2.out", duration: 0.18 }, 0.80);
}

/* ─── Depth: mouse parallax + scene tilt ───
   The scene (canvas) and each data-depth UI layer move at
   different rates, so the flat footage reads as a 3D set. */
let mouseNX = 0, mouseNY = 0; // normalized -0.5 … 0.5, read by dust too

function depthSystem() {
  const scene = document.getElementById("scene");

  const sceneX = gsap.quickTo(scene, "x", { duration: 1.0, ease: "power3.out" });
  const sceneY = gsap.quickTo(scene, "y", { duration: 1.0, ease: "power3.out" });
  const sceneRX = gsap.quickTo(scene, "rotationX", { duration: 1.2, ease: "power3.out" });
  const sceneRY = gsap.quickTo(scene, "rotationY", { duration: 1.2, ease: "power3.out" });

  const layers = [...document.querySelectorAll("[data-depth]")].map((el) => ({
    depth: parseFloat(el.dataset.depth),
    x: gsap.quickTo(el, "x", { duration: 1.1, ease: "power3.out" }),
    y: gsap.quickTo(el, "y", { duration: 1.1, ease: "power3.out" }),
  }));

  window.addEventListener("mousemove", (e) => {
    mouseNX = e.clientX / window.innerWidth - 0.5;
    mouseNY = e.clientY / window.innerHeight - 0.5;

    // the set itself: shift + a whisper of tilt
    sceneX(mouseNX * -22);
    sceneY(mouseNY * -14);
    sceneRY(mouseNX * 2.2);
    sceneRX(mouseNY * -1.6);

    // UI layers at their own depths
    for (const l of layers) {
      l.x(mouseNX * l.depth);
      l.y(mouseNY * l.depth * 0.6);
    }
  });
}

/* ─── Specs section reveals + counters ─── */
function specsReveals() {
  document.querySelectorAll(".reveal").forEach((el) => {
    gsap.to(el, {
      opacity: 1,
      y: 0,
      duration: 1.1,
      ease: "power3.out",
      scrollTrigger: { trigger: el, start: "top 85%" },
    });
  });

  document.querySelectorAll(".spec__value").forEach((el) => {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(el.dataset.decimals || "0", 10);
    const obj = { v: 0 };
    gsap.to(obj, {
      v: target,
      duration: 1.8,
      ease: "power2.out",
      scrollTrigger: { trigger: el, start: "top 85%" },
      onUpdate: () => { el.textContent = obj.v.toFixed(decimals); },
    });
  });
}

/* ─── Footer marquee ─── */
function marquee() {
  gsap.to(".marquee__track", {
    xPercent: -50,
    ease: "none",
    duration: 22,
    repeat: -1,
  });
}
