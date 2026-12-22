// kaiju-sfx.js - one-shot and "stretched to fit" sound effects for the kaiju city (Web Audio, no dependencies).
// Round 21 (MAX): the two AI-generated sounds (monster growl, dorsal charge). Written for papercraft-lab; it shares the AudioContext
// that the kit's PaperSound creates on the first user gesture (getCtx), and it never creates or resumes a context of its own, so the
// existing paper sound and its unlock pattern are untouched.
//
//   const sfx = createSfx({ getCtx: () => H.audioCtx(), volume: 0.8 });
//   sfx.load('growl', url); sfx.load('charge', url);        // fetches now, decodes once the context is running (first gesture)
//   sfx.poll();                                              // call every step: finishes the decoding
//   sfx.playOnce('growl', { gain: 0.5, fadeIn: 0.03, fadeOut: 0.6 });
//   sfx.playExtended('charge', { gain: 0.4, length: 9.9, tail: 0.35 });   // see planExtended
//   sfx.stopAll(0.15);                                       // fold / tab hidden / lock screen: fade out and cut, never resume
//
// Nothing here queues sound for later: a sound is started only while the context is 'running' and the page is visible, and every
// sound that is still playing is faded out by stopAll(), so coming back from another tab or a locked screen can never replay or burst.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Time (s) at which a decoded buffer first reaches `frac` of its loudest smoothed level (50 ms RMS windows): "the climax arrives". */
export function analyzePeak(buffer, frac = 0.92) {
  const sr = buffer.sampleRate, win = Math.max(1, Math.round(sr * 0.05)), hop = Math.max(1, Math.round(win / 2)), ch = buffer.numberOfChannels, n = buffer.length;
  const data = []; for (let c = 0; c < ch; c++) data.push(buffer.getChannelData(c));
  const env = [];
  for (let i = 0; i + win <= n; i += hop) { let s = 0; for (let k = 0; k < win; k++) { let v = 0; for (let c = 0; c < ch; c++) v += data[c][i + k]; v /= ch; s += v * v; } env.push(Math.sqrt(s / win)); }
  if (!env.length) return buffer.duration * 0.8;
  const sm = env.map((_, i) => { let a = 0, m = 0; for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < env.length) { a += env[j]; m++; } } return a / m; });
  const mx = Math.max(...sm); if (mx <= 1e-6) return buffer.duration * 0.8;
  const idx = sm.findIndex((v) => v >= frac * mx);
  return clamp((idx * hop + win / 2) / sr, 0.6, buffer.duration - 0.05);
}

/**
 * Plan for stretching a sound of length D whose climax is at P so that the climax lands exactly T seconds after the start, WITHOUT changing
 * speed or pitch: play the intro [0, a], repeat the middle part [a, b] k times with linear cross-fades, then play on from b to the end.
 * Every joint is a cross-fade of IDENTICAL material (intro/loop, loop/loop use the same samples at the seam, loop/outro too), so the gains
 * always sum to 1. Returns segments { when, bufStart, len, fadeIn, fadeOut } (times relative to the start), or a single delayed segment
 * when the gap T - P is too small to be worth a loop.
 */
export function planExtended({ D, P, T, introFrac = 0.30, loopEndFrac = 0.75, minFade = 0.2 }) {
  const X = T - P;                                   // extra time to fill before the climax
  if (X <= 0.02) return [{ when: 0, bufStart: 0, len: D, fadeIn: 0.015, fadeOut: 0.05 }];
  const a = introFrac * P, b = loopEndFrac * P, Lg = b - a, fMin = Math.min(minFade, 0.3 * Lg);
  let k = 0;
  if (Lg > 0.2) for (k = 1; k <= 64; k++) if (X / k <= Lg - fMin) break;
  const s = k ? X / k : 0;
  if (!k || k > 64 || s < 0.5 * Lg) return [{ when: X, bufStart: 0, len: D, fadeIn: 0.015, fadeOut: 0.05 }];   // too little to loop: just start later
  const f = Lg - s, n = k + 1, seg = [];
  seg.push({ when: 0, bufStart: 0, len: a + f, fadeIn: 0.015, fadeOut: f });
  for (let i = 0; i < n; i++) seg.push({ when: a + i * s, bufStart: a, len: Lg, fadeIn: f, fadeOut: f });
  seg.push({ when: a + n * s, bufStart: b - f, len: D - (b - f), fadeIn: f, fadeOut: 0.05 });
  return seg;
}

export function createSfx({ getCtx, volume = 0.8 } = {}) {
  const items = new Map();        // name -> { url, raw: Promise<ArrayBuffer>, buf: AudioBuffer|null, peak, failed }
  const active = new Set();       // { env, sources[] }
  const log = [];                 // { name, kind, at } for tests / diagnosis (latest 40)
  let bus = null, busCtx = null, decoding = false;

  const ctxReady = () => { const c = getCtx && getCtx(); return c && c.state === 'running' ? c : null; };
  const out = (ctx) => { if (!bus || busCtx !== ctx) { bus = ctx.createGain(); bus.gain.value = volume; bus.connect(ctx.destination); busCtx = ctx; } return bus; };
  const note = (name, kind, at) => { log.push({ name, kind, at }); if (log.length > 40) log.shift(); };

  const load = (name, url) => {
    const it = { url, buf: null, peak: 0, failed: false, raw: null };
    it.raw = fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => { it.failed = true; console.warn('[kaiju-sfx] could not load', url); return null; });
    items.set(name, it);
  };
  // Decoding needs a context, which only exists after the first gesture; the fetch above already ran, so this is quick.
  const poll = () => {
    if (decoding) return; const ctx = ctxReady(); if (!ctx) return;
    const todo = [...items.values()].filter((it) => !it.buf && !it.failed); if (!todo.length) return;
    decoding = true;
    Promise.all(todo.map(async (it) => { const raw = await it.raw; if (!raw) return; try { it.buf = await ctx.decodeAudioData(raw.slice(0)); it.peak = analyzePeak(it.buf); } catch (e) { it.failed = true; console.warn('[kaiju-sfx] could not decode', it.url); } })).finally(() => { decoding = false; });
  };

  const track = (env, sources) => { const h = { env, sources }; active.add(h); const last = sources[sources.length - 1]; if (last) last.onended = () => active.delete(h); return h; };
  const playable = (name) => { const it = items.get(name), ctx = ctxReady(); return it && it.buf && ctx && !(typeof document !== 'undefined' && document.hidden) ? { it, ctx } : null; };

  /** Play a whole sound once, at its natural speed. fadeIn / fadeOut in seconds (the fade-out ends at the file's end). */
  const playOnce = (name, { gain = 0.5, fadeIn = 0.03, fadeOut = 0.5 } = {}) => {
    const p = playable(name); if (!p) return false;
    const { it, ctx } = p, t = ctx.currentTime + 0.02, D = it.buf.duration;
    const env = ctx.createGain(); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gain, t + fadeIn);
    const fo = Math.min(fadeOut, D - fadeIn - 0.01); env.gain.setValueAtTime(gain, t + D - fo); env.gain.linearRampToValueAtTime(0, t + D);
    env.connect(out(ctx));
    const src = ctx.createBufferSource(); src.buffer = it.buf; src.connect(env); src.start(t); src.stop(t + D + 0.05);
    track(env, [src]); note(name, 'once', ctx.currentTime); return true;
  };

  /** Play a sound stretched (loop in the middle, no speed change) so its climax lands `length` seconds from now, then fade out `tail` s after it. */
  const playExtended = (name, { gain = 0.4, length = 9.9, tail = 0.35, introFrac, loopEndFrac, minFade } = {}) => {
    const p = playable(name); if (!p) return false;
    const { it, ctx } = p, t0 = ctx.currentTime + 0.02, D = it.buf.duration;
    const plan = planExtended({ D, P: it.peak, T: length, introFrac, loopEndFrac, minFade });
    const env = ctx.createGain(); env.gain.setValueAtTime(gain, t0); env.gain.setValueAtTime(gain, t0 + length); env.gain.linearRampToValueAtTime(0, t0 + length + tail);   // whatever follows the climax is cut short: it must not run into the roar / breath
    env.connect(out(ctx));
    const sources = [];
    for (const sg of plan) {
      const t = t0 + sg.when, g = ctx.createGain();
      g.gain.setValueAtTime(sg.fadeIn > 0 ? 0 : 1, t); if (sg.fadeIn > 0) g.gain.linearRampToValueAtTime(1, t + sg.fadeIn);
      if (sg.fadeOut > 0) { g.gain.setValueAtTime(1, t + sg.len - sg.fadeOut); g.gain.linearRampToValueAtTime(0, t + sg.len); }
      g.connect(env);
      const src = ctx.createBufferSource(); src.buffer = it.buf; src.connect(g); src.start(t, sg.bufStart, sg.len); sources.push(src);
    }
    track(env, sources); note(name, 'extended', ctx.currentTime); return true;
  };

  /** Fade everything that is playing out and cut it (fold, hidden tab, lock screen). Nothing is ever resumed. */
  const stopAll = (fade = 0.15) => {
    const ctx = getCtx && getCtx(); if (!ctx || !active.size) { active.clear(); return; }
    const now = ctx.currentTime;
    for (const h of active) {
      try { h.env.gain.cancelScheduledValues(now); h.env.gain.setValueAtTime(h.env.gain.value, now); h.env.gain.linearRampToValueAtTime(0, now + fade); } catch (e) { /* context already closed */ }
      for (const s of h.sources) { try { s.stop(now + fade + 0.02); } catch (e) { /* never started / already stopped */ } }
    }
    active.clear(); note('*', 'stopAll', now);
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopAll(0.05); });
    addEventListener('pagehide', () => stopAll(0.02));
  }
  return { load, poll, playOnce, playExtended, stopAll, log, items, isPlaying: () => active.size > 0 };
}
