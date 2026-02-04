import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Runaway "No" Valentine App (React)
 * ---------------------------------
 * Single-file component intended to be easy to copy/paste into any Vite + React project.
 *
 * How it works:
 * - User sees a BIG "YES" and a smaller "no"
 * - Any attempt to approach/click "no" causes it to evade and show playful banter
 * - Each failed "no" attempt grows the YES button and shrinks the no button
 * - Clicking YES triggers confetti and (optionally) a cinematic fade into a video (YouTube embed)
 */

/* ============================================================
   ✅ EDIT THESE: Project personalization / behavior tuning
   ============================================================ */

// 0-indexed month: Jan=0, Feb=1, ... May=4
const WEDDING_DATE = new Date(2021, 4, 7, 17, 0, 0);

/**
 * Banter shown in the bubble. Functions optionally receive "years married".
 * Add/edit these to match your inside jokes and tone.
 */
const BANTER_TEMPLATES = [
  (y) => `We’ve been married ${y} years and you think you can say “no”? 😏`,
  () => `I respectfully decline your decline.`,
  () => `If I let you say no, we wouldn’t be here today… and I like “today.” 💘`,
  () => `Be honest — you’re just clicking “no” to see what happens 😂`,
  () => `Think of our kids… they wouldnt be here if you voted no 🥹`,
  () => `California is in the plan. So is you being my Valentine 🌴❤️`,
  () => `That 'YES' will continue to grow the more you fight this. `,
  () => `I love you. Now stop trying to press “no.” 😌`,
];

const SUBLINES = [
  "Nice try.",
  "Not today.",
  "This is a YES-only situation.",
  "I can do this all day.",
];

// Growth/shrink tuning (feel free to tweak)
const YES_GROWTH_STEP = 0.09;
const YES_MAX_SCALE = 7;
const YES_BOUNCE_OVERSHOOT = 1.03; // subtle overshoot on growth

const NO_SHRINK_STEP = 0.03;
const NO_MIN_SCALE = 0.5;

// Prevent repeated banter from multiple hover/proximity triggers during animations
const EVADE_COOLDOWN_MS = 180;

// Cinematic fade + video timing
const CINEMATIC_DELAY_MS = 3500; // delay after YES before fade/video
const FADE_DURATION_MS = 700; // blackout fade duration

// Video: YouTube option (recommended for easy hosting)
const YOUTUBE_VIDEO_ID = "Gu-g8FRG4Zs";
const YOUTUBE_EMBED_URL = `https://www.youtube.com/embed/${YOUTUBE_VIDEO_ID}?autoplay=1&mute=1&controls=0&rel=0&playsinline=1`;
const YOUTUBE_WATCH_URL = `https://www.youtube.com/watch?v=${YOUTUBE_VIDEO_ID}`;

/* ============================================================
   Helpers (pure functions)
   ============================================================ */

function yearsSince(date) {
  const now = new Date();
  let y = now.getFullYear() - date.getFullYear();
  const m = now.getMonth() - date.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < date.getDate())) y--;
  return Math.max(0, y);
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/* ============================================================
   Component
   ============================================================ */

export default function ValentineApp() {
  // DOM refs used for positioning and collision checks
  const stageRef = useRef(null);
  const yesRef = useRef(null);
  const noRef = useRef(null);
  const bubbleRef = useRef(null);
  const confettiRef = useRef(null);

  // Prevent repeated triggers while the "no" button is animating
  const evadeLockRef = useRef(false);

  // Derived data (stable)
  const years = useMemo(() => yearsSince(WEDDING_DATE), []);

  // UI state
  const [banterIndex, setBanterIndex] = useState(0);
  const [text, setText] = useState("I have a question for you 👀");
  const [sub, setSub] = useState("Hover “no” if you dare.");

  // Button positions/scales
  const [noPos, setNoPos] = useState({ x: 40, y: 180 });
  const [yesScale, setYesScale] = useState(1);
  const [noScale, setNoScale] = useState(1);

  // YES interaction animations
  const [yesGrowBump, setYesGrowBump] = useState(false);
  const [yesPulse, setYesPulse] = useState(false);
  const [yesHover, setYesHover] = useState(false);
  const [yesDown, setYesDown] = useState(false);

  // Success + cinematic overlay
  const [success, setSuccess] = useState(false);
  const [fadeToBlack, setFadeToBlack] = useState(false);
  const [showCinematic, setShowCinematic] = useState(false);

  /* ----------------------------
     Banter / messaging
     ---------------------------- */

  function nextBanter() {
    const fn = BANTER_TEMPLATES[banterIndex % BANTER_TEMPLATES.length];
    setText(fn(years));
    setSub(SUBLINES[Math.floor(Math.random() * SUBLINES.length)]);
    setBanterIndex((i) => i + 1);
  }

  /* ----------------------------
     Positioning: choose a new "no" position inside stage,
     avoiding overlap with YES and the banter bubble.
     ---------------------------- */

  function moveNoAwayFrom(cursorX, cursorY) {
    const stage = stageRef.current;
    const noBtn = noRef.current;
    const yesBtn = yesRef.current;
    const bubble = bubbleRef.current;

    if (!stage || !noBtn || !yesBtn || !bubble) return;

    const s = stage.getBoundingClientRect();
    const b = noBtn.getBoundingClientRect();
    const yb = yesBtn.getBoundingClientRect();
    const bb = bubble.getBoundingClientRect();

    // Extra spacing around forbidden regions (YES + bubble)
    const pad = 12;

    // AABB overlap test in viewport coordinates
    function overlaps(aLeft, aTop, aW, aH, r) {
      const aRight = aLeft + aW;
      const aBottom = aTop + aH;
      return (
        aLeft < r.right + pad &&
        aRight > r.left - pad &&
        aTop < r.bottom + pad &&
        aBottom > r.top - pad
      );
    }

    // Pick the candidate that is farthest from cursor, with constraints
    let best = null;

    for (let i = 0; i < 35; i++) {
      // Candidate in stage-local coords
      const nx = randInt(20, s.width - b.width - 20);
      const ny = randInt(20, s.height - b.height - 20);

      // Convert candidate to viewport coords for collision checks
      const vx = s.left + nx;
      const vy = s.top + ny;

      const dist = Math.hypot(vx - cursorX, vy - cursorY);
      const hitsYes = overlaps(vx, vy, b.width, b.height, yb);
      const hitsBubble = overlaps(vx, vy, b.width, b.height, bb);

      if (hitsYes || hitsBubble) continue;

      if (!best || dist > best.score) best = { x: nx, y: ny, score: dist };
    }

    // Fallback if somehow boxed in: pick a safe spot under the bubble
    if (!best) {
      const safeY = clamp(bb.bottom - s.top + 20, 20, s.height - b.height - 20);
      const safeX = clamp(s.width - b.width - 20, 20, s.width - b.width - 20);
      best = { x: safeX, y: safeY, score: 0 };
    }

    setNoPos({ x: best.x, y: best.y });
  }

  /* ----------------------------
     Evade: called when user approaches/clicks "no"
     ---------------------------- */

  function evade(e) {
    if (success) return;

    // Avoid multiple triggers while button is animating/hovering
    if (evadeLockRef.current) return;
    evadeLockRef.current = true;
    window.setTimeout(() => {
      evadeLockRef.current = false;
    }, EVADE_COOLDOWN_MS);

    moveNoAwayFrom(e.clientX, e.clientY);
    nextBanter();

    // YES grows each "no" attempt; NO shrinks each attempt
    setYesScale((s) => Math.min(YES_MAX_SCALE, s + YES_GROWTH_STEP));
    setNoScale((s) => Math.max(NO_MIN_SCALE, s - NO_SHRINK_STEP));

    // Tiny bounce on growth (brief overshoot)
    setYesGrowBump(true);
    window.setTimeout(() => setYesGrowBump(false), 130);
  }

  /* ----------------------------
     Stage proximity: if the pointer gets near "no", evade
     (Pointer events = works on mobile too)
     ---------------------------- */

  function onStagePointerMove(e) {
    if (success) return;

    const btn = noRef.current;
    if (!btn) return;

    const r = btn.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;

    if (Math.hypot(e.clientX - cx, e.clientY - cy) < 90) {
      evade(e);
    }
  }

  /* ----------------------------
     Prevent "no" from ever being clicked.
     Use pointerdown (fires before click) and cancel it.
     ---------------------------- */

  function onNoPointerDown(e) {
    e.preventDefault();
    e.stopPropagation();
    evade(e);
  }

  /* ----------------------------
     YES: Success flow
     ---------------------------- */

  function onYes() {
    setSuccess(true);
    setText("Naturally you'd say yes.");
    setSub("Happy Valentine’s Day ❤️");

    // brief pulse on YES
    setYesPulse(true);
    setTimeout(() => setYesPulse(false), 450);

    burstConfetti();

    // Cinematic: delay, fade to black, then show video overlay
    setTimeout(() => {
      setFadeToBlack(true);

      setTimeout(() => {
        setShowCinematic(true);
      }, Math.floor(FADE_DURATION_MS * 0.6));
    }, CINEMATIC_DELAY_MS);
  }

  /* ----------------------------
     Confetti: simple canvas burst (clean, not cheesy)
     ---------------------------- */

  function burstConfetti() {
    const canvas = confettiRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = 90;
    const colors = ["#ff4d7d", "#ff2e6a", "#ffd1dc", "#ffffff"];

    const originX = w * 0.25;
    const originY = h * 0.78;

    const particles = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 0.9 + Math.PI * 1.05;
      const speed = 6 + Math.random() * 6;
      return {
        x: originX + (Math.random() * 20 - 10),
        y: originY + (Math.random() * 10 - 5),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        g: 0.22 + Math.random() * 0.08,
        size: 5 + Math.random() * 4,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.22,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 55 + Math.floor(Math.random() * 25),
      };
    });

    let raf = 0;

    function frame() {
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        p.life -= 1;
        p.vy += p.g;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;

        // subtle drag
        p.vx *= 0.993;
        p.vy *= 0.993;

        // fade out near end
        const alpha = p.life < 18 ? p.life / 18 : 1;
        if (p.life <= 0) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);

        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);

        ctx.restore();
      }

      if (particles.some((p) => p.life > 0)) {
        raf = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
        cancelAnimationFrame(raf);
      }
    }

    frame();
  }

  /* ----------------------------
     Effects
     ---------------------------- */

  // On mount: place "no" somewhere reasonable
  useEffect(() => {
    moveNoAwayFrom(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resize: clear confetti canvas to prevent weird scaling artifacts
  useEffect(() => {
    function onResize() {
      const canvas = confettiRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  /* ----------------------------
     Render
     ---------------------------- */

  return (
    <div style={styles.page}>
      {/* Confetti canvas lives above the UI but below blackout/video overlays */}
      <canvas ref={confettiRef} style={styles.confettiCanvas} aria-hidden="true" />

      <div style={styles.card}>
        <h1 style={styles.h1}>Will you be my Valentine? 💘</h1>
        <p style={styles.p}>Choose wisely…</p>

        <div
          ref={stageRef}
          style={styles.stage}
          onPointerMove={onStagePointerMove}
        >
          {/* Banter bubble */}
          <div ref={bubbleRef} style={styles.bubble}>
            <strong>{text}</strong>
            <div style={styles.sub}>{sub}</div>
          </div>

          {/* YES button */}
          <button
            ref={yesRef}
            onPointerEnter={() => setYesHover(true)}
            onPointerLeave={() => {
              setYesHover(false);
              setYesDown(false);
            }}
            onPointerDown={() => setYesDown(true)}
            onPointerUp={() => setYesDown(false)}
            style={{
              ...styles.yes,
              transform: (() => {
                const base = yesScale;
                const bump = yesGrowBump ? YES_BOUNCE_OVERSHOOT : 1;

                if (yesPulse) return `scale(${base * bump * 1.04})`;
                if (yesDown) return `scale(${base * 0.98})`;
                if (yesHover) return `scale(${base * bump * 1.02})`;
                return `scale(${base * bump})`;
              })(),
              filter: yesHover || yesPulse ? "brightness(1.05)" : "none",
            }}
            onClick={onYes}
          >
            YES ❤️
          </button>

          {/* NO button (unclickable; it evades on hover/proximity/pointerdown) */}
          <button
            ref={noRef}
            style={{
              ...styles.no,
              left: noPos.x,
              top: noPos.y,
              transform: `scale(${noScale})`,
              transformOrigin: "center",
              opacity: success ? 0.3 : 1,
            }}
            onPointerEnter={evade}
            onPointerDown={onNoPointerDown}
          >
            no
          </button>
        </div>

        {success && (
          <div style={styles.success}>
            <h2 style={{ marginTop: 0 }}>I thought so. 😌💖</h2>
            <p>I choose you too. Every day.</p>
          </div>
        )}
      </div>

      {/* Fade-to-black layer */}
      <div
        style={{
          ...styles.blackout,
          opacity: fadeToBlack ? 1 : 0,
          transition: `opacity ${FADE_DURATION_MS}ms ease`,
        }}
      />

      {/* Cinematic video overlay (YouTube embed, muted autoplay) */}
      {showCinematic && (
        <div style={styles.cinematic}>
          <iframe
            src={YOUTUBE_EMBED_URL}
            title="Our Story"
            allow="autoplay; encrypted-media"
            allowFullScreen
            style={styles.cinematicVideo}
          />

          {/* Sound note: YouTube embeds can’t be unmuted programmatically reliably.
              This link opens the normal watch page with sound. */}
          <div style={styles.cinematicControls}>
            <a
              href={YOUTUBE_WATCH_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={styles.soundBtn}
            >
              Tap for sound 🔊
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   Styles (inline object for easy copy/paste)
   ============================================================ */

const styles = {
  page: {
    minHeight: "100svh",
    height: "100%",
    display: "grid",
    placeItems: "center",
    background: "linear-gradient(135deg, #0f1226, #2a1135)",
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont",
    color: "white",
  },
  card: {
    background: "rgba(255,255,255,0.08)",
    borderRadius: 24,
    padding: "clamp(16px, 4vw, 32px)",
    width: "min(900px, 90vw)",
    boxShadow: "0 20px 60px rgba(0,0,0,0.4)",
  },
  h1: {
    marginBottom: 8,
    fontSize: "clamp(24px, 6vw, 36px)",
  },
  p: {
    opacity: 0.8,
    marginBottom: 16,
  },
  stage: {
    position: "relative",
    height: "clamp(360px, 55vh, 520px)",
    borderRadius: 16,
    background: "rgba(0,0,0,0.2)",
    overflow: "hidden",
  },
  bubble: {
    position: "absolute",
    top: 16,
    left: 16,
    right: 16,
    background: "rgba(255,255,255,0.12)",
    padding: 14,
    borderRadius: 14,
  },
  confettiCanvas: {
    position: "fixed",
    inset: 0,
    pointerEvents: "none",
    zIndex: 50,
  },
  sub: {
    marginTop: 6,
    fontSize: 13,
    opacity: 0.7,
  },
  yes: {
    position: "absolute",
    bottom: 20,
    left: 20,
    fontSize: 22,
    padding: "16px 26px",
    borderRadius: 16,
    border: "none",
    cursor: "pointer",
    background: "linear-gradient(#ff4d7d, #ff2e6a)",
    color: "white",
    fontWeight: 700,
    transition:
      "transform 170ms cubic-bezier(0.2, 0.9, 0.2, 1.25), filter 140ms ease",
    transformOrigin: "left bottom",
  },
  no: {
    position: "absolute",
    padding: "16px 26px",
    fontSize: 22,
    borderRadius: 16,
    border: "1px solid rgba(255,255,255,0.2)",
    background: "rgba(255,255,255,0.15)",
    color: "white",
    cursor: "pointer",
    transition:
      "left 80ms ease, top 80ms ease, transform 160ms ease, opacity 200ms ease",
  },
  success: {
    marginTop: 16,
    background: "rgba(255,77,125,0.15)",
    padding: 16,
    borderRadius: 16,
  },

  blackout: {
    position: "fixed",
    inset: 0,
    background: "black",
    pointerEvents: "none",
    zIndex: 80,
  },
  cinematic: {
    position: "fixed",
    inset: 0,
    zIndex: 90,
    display: "grid",
    placeItems: "center",
    background: "black",
  },
  cinematicVideo: {
    width: "min(980px, 96vw)",
    aspectRatio: "16 / 9",
    borderRadius: 18,
    border: "none",
    boxShadow: "0 20px 80px rgba(0,0,0,0.65)",
    background: "black",
  },
  cinematicControls: {
    position: "fixed",
    bottom: 18,
    left: 0,
    right: 0,
    display: "flex",
    justifyContent: "center",
    zIndex: 100,
  },
  soundBtn: {
    border: "1px solid rgba(255,255,255,0.25)",
    background: "rgba(255,255,255,0.10)",
    color: "white",
    padding: "10px 14px",
    borderRadius: 999,
    cursor: "pointer",
    backdropFilter: "blur(8px)",
    textDecoration: "none",
  },
};
