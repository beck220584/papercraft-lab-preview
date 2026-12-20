import { FLAP_PRESETS, PaperSound } from './paper-sound.js';

const warm = { ...FLAP_PRESETS.warm, gain: .64, downGainDb: -3 };
const crisp = { ...FLAP_PRESETS.crisp, gain: .58, downGainDb: -3, lpHz: 4100, pitchMin: .72, pitchMax: 1.04 };
const heavy = { ...warm, gain: .76, thump: .85, lowGain: 3, durMax: .29 };
const soft = { ...FLAP_PRESETS.soft, gain: .48, downGainDb: -3 };
const storageKey = 'kaiju-city.audio';

// Half-gain radii in scene units [major popup, detail].
const radii = { D1: [130, 66], D2: [160, 45], D3: [105, 32] };
export function attenuation(mode, kind, distance, zoom) {
  if (kind === 'cover') return 1;
  const radius = radii[mode][kind === 'detail' ? 1 : 0];
  const ratio = distance / radius * (.72 + .28 * zoom / 100);
  return 1 / (1 + ratio ** (mode === 'D3' ? 6 : 4));
}

export function cityAudio(camera, view, hinges, original, spatialFor) {
  const sound = new PaperSound({ flap: original, spacingJitter: 0 });
  const settings = { tone: 'P3', mode: 'D2' };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Number.isFinite(saved?.volume)) sound.setVolume(saved.volume);
    sound.setMuted(saved?.muted === true);
  } catch { /* Storage may be disabled. */ }

  let epoch = 0;
  function stop() { epoch++; sound.stop(); }
  addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  const unlock = () => sound.unlock().catch(() => false);
  for (const event of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(event, unlock, true);

  const point = camera.position.clone();
  const sources = new Map(hinges.map(h => [h, {
    kind: h.paperKind || (h.size >= .35 ? 'building' : 'detail'),
    gain: 1,
  }]));
  let previous = 0;
  function update(reset = false) {
    const now = performance.now();
    // Reach 95% in 390 ms, independent of frame rate. Keep history between short flaps.
    const blend = reset ? 1 : 1 - Math.exp(-(now - previous) / 130);
    previous = now;
    if (settings.mode === 'D0') return;
    for (const [h, source] of sources) {
      h.group.getWorldPosition(point);
      const distance = camera.position.distanceTo(point);
      const gain = attenuation(settings.mode, source.kind, distance, view.dist);
      source.gain += (gain - source.gain) * blend;
    }
    for (const v of sound.voices) {
      if (v.spatial) v.gain.setTargetAtTime(v.level * v.spatial.gain, sound.ctx.currentTime, .025);
    }
  }
  update(true);

  function play(event, h) {
    const source = sources.get(h);
    const kind = source?.kind || 'cover';
    const mixed = kind === 'building' ? crisp : kind === 'detail' ? soft : heavy;
    const voicing = { P0: original, P1: warm, P2: crisp, P3: mixed }[settings.tone];
    const spatial = settings.mode === 'D0' ? null : source;
    // Feed equivalent kit distance into the existing high-frequency rolloff.
    const distance = spatial ? sound.falloff * (1 / spatial.gain - 1) ** .25 : event.distance;
    return sound.flap({ ...event, voicing, spatial, distance });
  }

  // A touch can release before Safari finishes resuming the context.
  async function cover(up) {
    if (!sound.ctx || document.hidden) return;
    const start = performance.now(), generation = epoch;
    if (sound.ctx.state !== 'running' && !await unlock()) return;
    if (generation === epoch && performance.now() - start < 150) play({ key: 'cover', size: 1, up });
  }

  if (new URLSearchParams(location.search).get('audiolab') === '1') {
    mountLab(settings, sound, () => update(true), async (kind, up) => {
      const start = performance.now(), generation = epoch;
      if (!await unlock() || generation !== epoch || performance.now() - start > 500) return false;
      // Ignore pending scene hinges while auditioning a single isolated sound.
      epoch++;
      const h = hinges.find(h => sources.get(h).kind === kind);
      return play({ ...spatialFor(h?.group), up, size: h?.size ?? 1, key: 'lab-' + kind, seed: 42 }, h);
    });
  }
  return { sound, play, cover, update, get epoch() { return epoch; } };
}

function mountLab(settings, sound, refresh, audition) {
  const lab = document.createElement('details');
  lab.id = 'audio-lab';
  lab.open = true;
  lab.innerHTML = `
    <summary>Audio Lab</summary>
    <label>紙聲 <select name="tone"><option>P0 原版</option><option>P1 柔暖</option><option>P2 清脆</option><option>P3 混合</option></select></label>
    <label>距離 <select name="mode"><option>D0 原版</option><option>D1 自然</option><option>D2 探索</option><option>D3 強烈</option></select></label>
    <label>總音量 <input type="range" min="0" max="100"><output></output></label>
    <label><input type="checkbox"> 靜音</label>
    <div><button data-kind="cover">封面掀開</button><button data-kind="cover" data-down>封面闔上</button>
    <button data-kind="building">建築立起</button><button data-kind="monster">怪獸立起</button></div>
    <button id="copy-audio">複製目前選擇</button>
    <small role="status"></small>`;
  document.body.append(lab);
  const get = selector => lab.querySelector(selector);
  const range = get('[type=range]'), mute = get('[type=checkbox]'), status = get('small');
  for (const select of lab.querySelectorAll('select')) {
    for (const option of select.options) option.value = option.text.slice(0, 2);
    select.value = settings[select.name];
    select.onchange = () => { settings[select.name] = select.value; refresh(); status.textContent = ''; };
  }
  range.value = Math.round(sound.volume * 100);
  mute.checked = sound.muted;
  get('output').value = range.value + '%';
  range.oninput = mute.onchange = () => {
    sound.setVolume(range.value / 100);
    sound.setMuted(mute.checked);
    get('output').value = range.value + '%';
    status.textContent = '';
    try { localStorage.setItem(storageKey, JSON.stringify({ volume: sound.volume, muted: sound.muted })); } catch {}
  };
  for (const button of lab.querySelectorAll('[data-kind]')) {
    button.onclick = async () => {
      const played = await audition(button.dataset.kind, !button.hasAttribute('data-down'));
      status.textContent = sound.muted || !sound.volume ? '目前無聲' : played ? button.textContent : '請稍候再點';
    };
  }
  get('#copy-audio').onclick = async () => {
    const text = `Kaiju City · ${settings.tone} ${settings.mode} · ${range.value}% · ${mute.checked ? '靜音' : '開聲'}`;
    try { await navigator.clipboard.writeText(text); status.textContent = '已複製'; }
    catch { status.textContent = text; }
  };
}
