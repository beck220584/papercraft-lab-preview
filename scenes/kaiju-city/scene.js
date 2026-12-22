// papercraft: kaiju city - a giant monster vs the army in a paper city (diorama, no hero)
// Same kit as the harbour scene: harness.js as-is (plus the local pinch patch), all pieces drawn for this brief.
// BRIEF  a paper waterfront city under attack: a huge dark monster with glowing blue back spines roars at centre,
//        towers burn and lean, tanks fire from the avenue, missiles streak in, tiny people flee.
// DIRECTOR'S CUT (Roar's pass, MAX approved trying it 2026-12-18): the 16 s cycle is staged in four acts -
//        0-5 quiet (breathing, searchlights, patrol only), 5-9 the volley (missiles + shells, scheduled shots),
//        9-13 the answer (raise, roar, breath), 13-16 embers (ground fires linger). Plus a scorched clearing
//        printed on the ground in front of the monster: nothing stands there.
// PALETTE concrete #b3a58c, asphalt #4c463f, river #39657f, skin #4c5548 / belly #cfc4a5,
//        spine #37b6ff core #dff4ff, flame #e8641e / #f59a23 / #ffd94d, olive #5a6136, rubble #8d8578
import * as THREE from 'three';
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import * as P3 from 'papercraft/lib/paperkit-3d.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { createHarness } from './harness.js';
import { createSfx } from 'papercraft/lib/kaiju-sfx.js';

const C = {
  concrete: '#b3a58c', concrete2: '#aa9c80', walk: '#cbbd9d', asphalt: '#4c463f', asphalt2: '#575046',
  river: '#39657f', riverDeep: '#2c5069', skin: '#55614d', skinDark: '#424a38', belly: '#cfc4a5',
  spine: '#37b6ff', spineCore: '#dff4ff', towerA: '#9aa0a4', towerB: '#8b9096', towerC: '#a8a9a0',
  glass: '#5d7d8c', lit: '#ffd98a', olive: '#5a6136', oliveDark: '#454b2a', rubble: '#8d8578', ink: '#2e2a24',
};
const PORTRAIT = typeof window !== 'undefined' && window.innerWidth < window.innerHeight;
const ASPECT = typeof window !== 'undefined' ? window.innerWidth / Math.max(1, window.innerHeight) : 16 / 9;
// round 13 (MAX): on screens WIDER than the authored 16:9 (his phone in landscape is ~2.17:1) the city sat in a
// band across the middle with a big empty sky above it. The default camera now pulls in (and tips down 2 deg) as
// the frame widens past 16:9, so the city fills the frame; 16:9 and narrower - portrait included - keep the
// authored framing exactly. At 2.17:1 the factor is 0.84 (dist 96 -> 80.9); it is clamped at 0.72.
const WIDE_K = !PORTRAIT && ASPECT > 16 / 9 ? Math.max(0.72, Math.pow((16 / 9) / ASPECT, 0.85)) : 1;
const VIEW0 = { pitch: PORTRAIT ? 46 : (WIDE_K < 1 ? 45 : 43), dist: (PORTRAIT ? 106 : 96) * WIDE_K, target: [0, PORTRAIT ? 8 : 7, PORTRAIT ? -2 : -4] };
const H = createHarness({ ground: C.concrete, mood: 'night', lens: { taps: 24 }, light: { mapSize: 2048 }, view: { pitch: VIEW0.pitch, dist: VIEW0.dist, target: VIEW0.target, subjectY: -0.12 }, bounds: { x0: -48, x1: 48, z0: -42, z1: 30 }, subject: [0, -3] });   // portrait: dist 106/target per Claude's prototype; subjectY -0.12 is the real portrait framing control (harness recomputes target z in portrait, Claude round-2 find)
const { flags } = H;
const focusFx = () => {
  const fx = new Set(), add = (o) => { if (o) fx.add(o); };
  for (const o of [anim.beam, anim.mouth, anim.roar, anim.smokeMound, ...(anim.rings || []), ...(anim.flameVis || []), ...(anim.groundFires || []), ...(anim.trailFires || []), ...(anim.spread || []), ...(anim.flashes || []), ...(anim.clouds || []), ...(anim.chargeCards || []), ...(anim.searchlights || []).map((q) => q.g), ...(anim.sideFires || []).map((q) => q.node), ...(anim.truck ? [...anim.truck.ribbons, ...anim.truck.splash] : []), H.scene.getObjectByName('life')]) add(o);
  return fx;
};
const focusInScene = (o) => { for (let q = o; q; q = q.parent) { if (!q.visible) return false; if (q === H.scene) return true; } return false; };
const focusSolid = (o, fx) => { if (!o.isMesh || o.isPoints || o.isSprite) return false; for (let q = o; q; q = q.parent) if (fx.has(q)) return false; const m = o.material; for (const mt of Array.isArray(m) ? m : [m]) if (mt && (mt.transparent || mt.depthWrite === false)) return false; return focusInScene(o); };
const _fm = new THREE.Matrix4(), _fv = new THREE.Vector3();
const focusWorld = (sel, out) => {   // world point of a stored pick, or false when it is gone (hidden, folded flat, removed)
  if (sel.ground) { out.copy(sel.ground); return true; }
  if (!focusInScene(sel.obj) || (H.openness ?? 1) < 0.5) return false;
  sel.obj.updateWorldMatrix(true, false); out.copy(sel.local);
  if (sel.inst != null) { sel.obj.getMatrixAt(sel.inst, _fm); if (Math.abs(_fm.elements[0]) + Math.abs(_fm.elements[5]) + Math.abs(_fm.elements[10]) < 1e-4) return false; out.applyMatrix4(_fm); }
  sel.obj.localToWorld(out); return true;
};
function pickFocus(cx, cy) {
  const canvas = H.renderer.domElement, rc = canvas.getBoundingClientRect(), cam = H.camera, ray = new THREE.Raycaster(), ndc = new THREE.Vector2((cx - rc.left) / rc.width * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1);
  cam.updateMatrixWorld(); H.scene.updateMatrixWorld(); ray.setFromCamera(ndc, cam);
  const fx = focusFx(); let sel = null;
  for (const h of ray.intersectObject(H.scene, true)) {
    if (!focusSolid(h.object, fx)) continue;
    const o = h.object; let local = o.worldToLocal(h.point.clone());
    if (h.instanceId != null && o.isInstancedMesh) { o.getMatrixAt(h.instanceId, _fm); local.applyMatrix4(_fm.invert()); }
    sel = { obj: o, inst: h.instanceId != null && o.isInstancedMesh ? h.instanceId : null, local }; break;
  }
  if (!sel) { const g = H.groundAt(ndc.x, ndc.y); if (g) sel = { ground: new THREE.Vector3(g.x, g.y, g.z) }; }
  if (!sel) return;   // nothing under the fingers: keep the last focus
  if (!FOCUS.active) FOCUS.cur.copy(FOCUS.last);
  FOCUS.from.copy(FOCUS.cur); FOCUS.t = 0; FOCUS.sel = sel; FOCUS.active = true;
}
// ---------- round 13 (MAX): pinch zooms toward the fingers; double-tap returns to the default view ----------
// The kit's pinch only changes view.dist round a fixed target, so zooming always centred on the monster. Here the
// camera TARGET is slid toward the ground point under the pinch midpoint (or the wheel cursor) by the same factor
// the distance just changed by - the whole camera rig scales about that point, so the spot under your fingers
// stays put on screen while everything else grows round it. Round 20 re-maps the drags (map-app style): see MAP-APP GESTURES below. A double tap restores the
// opening view (position, angle, zoom) in one go; because a single tap is the kit's fold gesture, the second tap
// first re-asserts the fold state the first tap found, cancelling its toggle before the hinges have moved far.
{
  const DEF_DIST = H.view.dist;
  const DEF = { yaw: H.view.yaw, pitch: H.view.pitch, dist: H.view.dist, tx: H.target.x, ty: H.target.y, tz: H.target.z };
  const canvas = H.renderer.domElement, myPtrs = new Map();
  let pinchPt = null, pinchT = -1e4, wheelPt = null, wheelT = -1e4, lastDist = H.view.dist;
  let lastTapT = -1e4, lastTapXY = null, pairOpen = true, pendingReset = false, two = null;   // two = the live two-finger gesture state (see twoFingerStep below), null with fewer than two fingers
  // ---- round 20 (MAX): MAP-APP GESTURES.   one finger drag = PAN (camera target slides across the screen plane; distance, yaw, pitch untouched; the round-19 pan, PAN_LIMIT unchanged)
  //                                         two fingers: pinch (distance) = ZOOM (round 13/18: zoom-to-point + pickFocus + DOF), twist (angle of the finger line) = YAW, both fingers sliding up/down (midpoint) = PITCH
  //                                         the midpoint's horizontal motion does nothing.   desktop: left drag = pan, right drag or Shift + left drag = orbit, wheel = zoom.
  // The kit's single-pointer orbit and two-finger pinch are bypassed: two fingers are stopped in the capture phase (twoFingerStep evaluates them once per step from BOTH fingers' latest positions),
  // and a single finger's orbit is undone every step (restoreOrbit) while the kit still sees the move, so its own tap test (a tap folds / unfolds) keeps working unchanged.
  const PAN_LIMIT = { x: 25, z: 25, y0: 2, y1: 30 };   /* target limits while panning: |x| <= 25, |z| <= 25 (ground plane), 2 <= y <= 30. A target already outside (zoom-to-point can reach +-60) is never pulled in, only not pushed further out */
  const TAP_PX = 6;                                     /* a single finger / left button that has moved this far (cumulative) is a drag = pan, not a tap: the kit's own tap threshold */
  const TWIST_YAW_K = 1.0;                              /* yaw degrees per degree of rotation of the line between the two fingers (clockwise twist -> the scene turns clockwise); negative flips the direction */
  const ORBIT = { yawK: 0.15, pitchK: 0.12, pitchMin: 40, pitchMax: 55 };   /* the kit's orbit feel and pitch range: deg per px; used by the two-finger slide (pitch) and the desktop orbit (both) */
  const ZOOM_DEADBAND = 0.04;                           /* two-finger distance change (natural-log units, ~4 %) that must be passed before the pinch counts as a zoom */
  const TWIST_DEADBAND = 0.06;                          /* finger-line rotation (rad, ~3.4 deg) that must be passed before the twist counts as a yaw */
  const PITCH_DEADBAND_PX = 8;                          /* midpoint vertical travel (px) that must be passed before the slide counts as a pitch */
  const MIX_RATIO = 0.6;                                /* a component only starts when its motion (px: |distance change|, finger-line arc d*|angle|, midpoint vertical travel) is > 0.6 x the sum of the other two: a pure twist, pinch or slide cannot leak into the others (a one-finger-dominant pinch moves the midpoint by half of its distance change) */
  const DIST_MIN = 24, DIST_MAX = 200;                  /* same clamp as the kit's pinch / wheel */
  const releaseFocus = () => { if (FOCUS.active && FOCUS.sel) { FOCUS.sel = null; FOCUS.from.copy(FOCUS.cur); FOCUS.t = 0; } };   // drop a locked surface pick: the lens focus eases back to the camera target
  const _pr = new THREE.Vector3(), _pu = new THREE.Vector3();
  const panBy = (dx, dy) => {   // screen pixels -> target move in the camera's screen plane (OrbitControls screenSpacePanning): the content follows the finger
    const cam = H.camera; cam.updateMatrixWorld();
    const wpp = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.position.distanceTo(H.target) / Math.max(1, canvas.clientHeight);
    _pr.setFromMatrixColumn(cam.matrixWorld, 0); _pu.setFromMatrixColumn(cam.matrixWorld, 1);
    const T = H.target, nx = T.x - _pr.x * dx * wpp + _pu.x * dy * wpp, ny = T.y - _pr.y * dx * wpp + _pu.y * dy * wpp, nz = T.z - _pr.z * dx * wpp + _pu.z * dy * wpp;
    T.x = softClamp(nx, T.x, -PAN_LIMIT.x, PAN_LIMIT.x); T.y = softClamp(ny, T.y, PAN_LIMIT.y0, PAN_LIMIT.y1); T.z = softClamp(nz, T.z, -PAN_LIMIT.z, PAN_LIMIT.z);
  };
  const softClamp = (nv, old, lo, hi) => (nv >= lo && nv <= hi) ? nv : (nv > hi ? Math.max(hi, Math.min(nv, old)) : Math.min(lo, Math.max(nv, old)));   // inside: free; outside: may stay or move back toward the box, never further out
  const orbitBy = (dx, dy) => { H.view.tyaw -= dx * ORBIT.yawK; H.view.tpitch = THREE.MathUtils.clamp(H.view.tpitch + dy * ORBIT.pitchK, ORBIT.pitchMin, ORBIT.pitchMax); };   // the kit's orbit: drag right = yaw down, drag down = pitch up
  let one = null;   // the live single-finger / left-button drag: { id, x0, y0, prev, tyaw0, tpitch0, armed, ending }
  H.onStep(function restoreOrbit() {   // the kit orbits on every single-pointer move; put yaw / pitch back (this hook runs before the camera eases to them). `ending`: one last restore after the finger left
    if (!one) return;
    H.view.tyaw = one.tyaw0; H.view.tpitch = one.tpitch0; if (one.ending) one = null;
  });
  const twoFingerStep = () => {   // one step of the two-finger gesture: three components split with deadbands and mutual guards, from the fingers' latest positions
    const g = two; if (!g || myPtrs.size !== 2) return;
    const [a, b] = [...myPtrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), th = Math.atan2(b.y - a.y, b.x - a.x);
    let dth = th - g.thLast; dth -= Math.round(dth / (2 * Math.PI)) * 2 * Math.PI; g.thAcc += dth; g.thLast = th;   // unwrapped finger-line angle since the gesture began
    pinchPt = [mx, my]; pinchT = performance.now();
    const Z = Math.abs(d - g.d0), T = d * Math.abs(g.thAcc), V = Math.abs(my - g.my0);   // the three motions in px
    if (!g.zoomOn && Math.abs(Math.log(d / g.d0)) > ZOOM_DEADBAND && Z > MIX_RATIO * (T + V)) { g.zoomOn = true; g.dRef = d; if (!g.picked) { g.picked = true; pickFocus(mx, my); } }   // the surface under the fingers takes the lens focus once per zoom gesture (round 18)
    if (!g.twistOn && Math.abs(g.thAcc) > TWIST_DEADBAND && T > MIX_RATIO * (Z + V)) { g.twistOn = true; g.thRef = g.thAcc; }
    if (!g.pitchOn && V > PITCH_DEADBAND_PX && V > MIX_RATIO * (Z + T)) { g.pitchOn = true; g.myRef = my; }
    if (g.zoomOn) { H.view.dist = THREE.MathUtils.clamp(H.view.dist * g.dRef / d, DIST_MIN, DIST_MAX); g.dRef = d; }
    if (g.twistOn) { H.view.tyaw += TWIST_YAW_K * THREE.MathUtils.radToDeg(g.thAcc - g.thRef); g.thRef = g.thAcc; }
    if (g.pitchOn) { H.view.tpitch = THREE.MathUtils.clamp(H.view.tpitch + (my - g.myRef) * ORBIT.pitchK, ORBIT.pitchMin, ORBIT.pitchMax); g.myRef = my; }
  };
  H.onStep(twoFingerStep);
  // desktop: right button or Shift + left button = orbit (mouse only). Registered before `stamp`, so these events never reach the kit (its tap would fold) or the tap logic. Plain left drag is the single-pointer pan below.
  let mouseOrbit = null;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.target !== canvas || !(e.button === 2 || (e.button === 0 && e.shiftKey))) return;
    mouseOrbit = { id: e.pointerId, x: e.clientX, y: e.clientY }; cancelPair(); e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* no capture: the move events still arrive over the page */ }
  }, true);
  addEventListener('pointermove', (e) => { if (!mouseOrbit || e.pointerId !== mouseOrbit.id) return; orbitBy(e.clientX - mouseOrbit.x, e.clientY - mouseOrbit.y); mouseOrbit.x = e.clientX; mouseOrbit.y = e.clientY; e.stopImmediatePropagation(); e.stopPropagation(); }, true);
  const endMouseOrbit = (e) => { if (mouseOrbit && e.pointerId === mouseOrbit.id) { mouseOrbit = null; e.stopImmediatePropagation(); e.stopPropagation(); } };
  addEventListener('pointerup', endMouseOrbit, true); addEventListener('pointercancel', endMouseOrbit, true);
  const cancelPair = () => { lastTapT = -1e4; lastTapXY = null; };
  const invalidate = () => { cancelPair(); for (const p of myPtrs.values()) p.invalid = true; };
  const stamp = (e) => {
    if (e.type === 'pointerdown') {
      if (e.target !== canvas || (e.pointerType === 'mouse' && e.button !== 0)) { invalidate(); return; }
      myPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0, invalid: false });
      if (myPtrs.size !== 1 || !e.isPrimary) invalidate();
      if (myPtrs.size === 1 && e.isPrimary) one = { id: e.pointerId, x0: e.clientX, y0: e.clientY, prev: [e.clientX, e.clientY], tyaw0: H.view.tyaw, tpitch0: H.view.tpitch, armed: false, ending: false };   // round 20: a single finger / left button = pan once it moves past the tap threshold
      else if (one) one.ending = true;   // a second finger joins: the single-finger drag is over
    } else {
      const p = myPtrs.get(e.pointerId); if (!p) return;
      p.moved += Math.max(Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0), Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y));
      p.x = e.clientX; p.y = e.clientY;
      if (p.moved >= TAP_PX) { p.invalid = true; cancelPair(); }
      if (one && one.id === e.pointerId && !one.ending && myPtrs.size === 1 && p.moved >= TAP_PX) {   // single-finger pan: from the touch-down point once past the tap threshold (the content follows the finger)
        if (!one.armed) { one.armed = true; releaseFocus(); }   // pan starts: free a locked surface first, the focus falls back to the target
        panBy(e.clientX - one.prev[0], e.clientY - one.prev[1]); one.prev = [e.clientX, e.clientY];
      }
    }
    if (myPtrs.size === 2) {
      const [a, b] = [...myPtrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
      pinchPt = [mx, my]; pinchT = performance.now();
      if (e.type === 'pointerdown' || !two) two = { d0: Math.max(1, d), dRef: d, th0: Math.atan2(b.y - a.y, b.x - a.x), thLast: Math.atan2(b.y - a.y, b.x - a.x), thAcc: 0, thRef: 0, my0: my, myRef: my, zoomOn: false, twistOn: false, pitchOn: false, picked: false };   /* gesture start; pickFocus waits for the zoom to really start */
      else e.stopPropagation();   // the kit's own pinch never sees a two-finger move; the gesture itself is evaluated once per step from the latest finger positions (twoFingerStep)
    }
  };
  addEventListener('pointerdown', stamp, true); addEventListener('pointermove', stamp, true);
  const drop = (e) => {
    const p = myPtrs.get(e.pointerId), single = myPtrs.size === 1;
    myPtrs.delete(e.pointerId); if (myPtrs.size < 2) { pinchPt = null; two = null; }
    if (one && one.id === e.pointerId) one.ending = true;
    if (!p || !single || p.invalid || e.type !== 'pointerup' || e.target !== canvas || p.moved + Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) >= 6) { cancelPair(); return; }
    const now = performance.now();
    if (lastTapXY && now - lastTapT < 320 && Math.hypot(e.clientX - lastTapXY[0], e.clientY - lastTapXY[1]) < 48) { pendingReset = true; cancelPair(); }
    else { lastTapT = now; lastTapXY = [e.clientX, e.clientY]; pairOpen = (H.openness ?? 1) > 0.5; }
  };
  addEventListener('pointerup', drop, true); addEventListener('pointercancel', drop, true);
  addEventListener('blur', () => { invalidate(); myPtrs.clear(); pinchPt = null; two = null; mouseOrbit = null; if (one) one.ending = true; });
  canvas.addEventListener('wheel', (e) => { cancelPair(); const nw = performance.now(); if (nw - wheelT > 350) pickFocus(e.clientX, e.clientY); wheelPt = [e.clientX, e.clientY]; wheelT = nw; }, true);
  H.onStep(() => {   // step hooks run before the camera is placed, so the shifted target is used by this very frame
    if (pendingReset) {   // a double tap was seen since the last step: undo the fold toggle it caused, then reset the camera (see below)
      pendingReset = false; one = null; two = null; H.setOpen(pairOpen);
      H.view.yaw = H.view.tyaw = DEF.yaw; H.view.pitch = H.view.tpitch = DEF.pitch; H.view.dist = lastDist = DEF.dist;
      H.target.set(DEF.tx, DEF.ty, DEF.tz); focusReset(); return;   /* round 18: the reset also restores the default focus and lens and drops the picked surface; round 19: the target (so any pan) goes back to the default as well; round 20: yaw, pitch and distance above cover the twist / slide / pinch, and a leftover single-finger restore is dropped */
    }
    const d = H.view.dist, k = d / lastDist; lastDist = d;
    if (Math.abs(k - 1) < 1e-4) return;
    const now = performance.now(), pt = now - pinchT < 500 && pinchPt ? pinchPt : now - wheelT < 500 ? wheelPt : null;
    if (!pt) return;
    const g = H.groundAt(pt[0] / innerWidth * 2 - 1, -(pt[1] / innerHeight) * 2 + 1); if (!g) return;
    H.target.set(g.x + (H.target.x - g.x) * k, g.y + (H.target.y - g.y) * k, g.z + (H.target.z - g.z) * k);
    H.target.x = THREE.MathUtils.clamp(H.target.x, -60, 60); H.target.z = THREE.MathUtils.clamp(H.target.z, -55, 42); H.target.y = THREE.MathUtils.clamp(H.target.y, 0, 30);
  });
  H.onStep((t, dt) => {   // round 18: hand the lens focus over smoothly, follow the picked surface, and ease the depth of field with the zoom
  const k = 1 - Math.exp(-dt / DOF_TAU), [mb, mm] = dofMul(DEF_DIST / H.view.dist); FOCUS.ratio = DEF_DIST / H.view.dist;
  FOCUS.mulB += (mb - FOCUS.mulB) * k; FOCUS.mulM += (mm - FOCUS.mulM) * k;
  if (!FOCUS.active) return;
  let want = _fv;
  if (FOCUS.sel && !focusWorld(FOCUS.sel, _fv)) { FOCUS.sel = null; FOCUS.from.copy(FOCUS.cur); FOCUS.t = 0; }
  if (!FOCUS.sel) want = H.target; else want = _fv;
  FOCUS.t = Math.min(1, FOCUS.t + dt / FOCUS_TAU); const e = FOCUS.t * FOCUS.t * (3 - 2 * FOCUS.t);
  FOCUS.cur.lerpVectors(FOCUS.from, want, e);
});
H.renderHook = (post) => {
  FOCUS.last.copy(post.focus);   // the harness's own choice this frame (the default the next pick blends from)
  if (FOCUS.active) post.focus.copy(FOCUS.cur);
  const o = post.o; if (!FOCUS.base) FOCUS.base = { fb: o.focusBand, mb: o.maxBlur };
  if (FOCUS.wrote) { if (o.focusBand !== FOCUS.wrote.fb) FOCUS.base.fb = o.focusBand; if (o.maxBlur !== FOCUS.wrote.mb) FOCUS.base.mb = o.maxBlur; }
  o.focusBand = FOCUS.base.fb * FOCUS.mulB; o.maxBlur = FOCUS.base.mb * FOCUS.mulM; FOCUS.wrote = { fb: o.focusBand, mb: o.maxBlur };
};
// The reset itself is deferred to the next step hook (pendingReset above): the kit registers its own tap
  // handler at H.start(), AFTER this scene code, so its fold toggle lands after anything done inside the event
  // itself - the step hook is the first moment guaranteed to have the last word. pairOpen is the fold state the
  // FIRST tap of the pair found (openness has not moved yet at that instant, whichever handler ran first).
}
// ---------- round 18 (MAX): the lens focus follows the surface under the pinch / wheel, and the depth of field narrows with zoom ----------
// The camera target stays where it was (the kit's view.dist + the zoom-to-point shift above); only post.focus is separated from it:
// it is set in H.renderHook (harness.js, right before post.render) and the lens band / blur radius follow zoomRatio = default distance / current distance.
// Selection happens ONCE per gesture (second finger down, or the first wheel tick after >350 ms of quiet), by a ray through the pinch midpoint / cursor that
// skips every effect (smoke, flames, beam, mouth glow, rings, searchlights, water, clouds, charge cards) and takes the first solid surface (or the ground point).
// The pick is stored as a point in that mesh's local frame (instance-local for the runners), so a moving object keeps its focus and orbiting never moves it.
const FOCUS = H.focusState = { sel: null, active: false, cur: new THREE.Vector3(), from: new THREE.Vector3(), t: 1, last: new THREE.Vector3(), mulB: 1, mulM: 1, base: null, wrote: null, ratio: 1 };
const FOCUS_TAU = 0.2, DOF_TAU = 0.12;   /* focus hand-over time (s) and the smoothing of the lens change */
const DOF_ZOOM = [[1.0, 0.30, 18], [1.5, 0.38, 13.3], [2.0, 0.47, 8.7], [2.5, 0.55, 4.0]];   /* zoomRatio, focusBand, maxBlur (Round-17 reference 0.30 / 18); applied as ratios to the lens values actually in effect */
const dofMul = (ratio) => {
  const r = Math.min(DOF_ZOOM[DOF_ZOOM.length - 1][0], Math.max(1, ratio)); let i = 0; while (i < DOF_ZOOM.length - 2 && r > DOF_ZOOM[i + 1][0]) i++;
  const a = DOF_ZOOM[i], b = DOF_ZOOM[i + 1], u = (r - a[0]) / (b[0] - a[0]), e = u * u * (3 - 2 * u);
  return [THREE.MathUtils.lerp(a[1], b[1], e) / DOF_ZOOM[0][1], THREE.MathUtils.lerp(a[2], b[2], e) / DOF_ZOOM[0][2]];
};
const focusReset = () => { FOCUS.sel = null; FOCUS.active = false; FOCUS.t = 1; FOCUS.mulB = FOCUS.mulM = 1; };
const D = P2.draw2;
let rnd = P2.rng(4242);
const between = (a, b) => a + rnd() * (b - a);
const mound = (w, h, lobes = 7, depth = 0.18) => P2.shape.mound(rnd, { w, h, lobes, depth });
const popup = (pts, paint, o = {}) => H.popup(pts, paint, o);
const cardOpts = () => ({ paper: H.paper });

// a centred block (prismFold box): origin at footprint centre, base y=0, front faces +z
const block = (w, d, h, paints, seed = 1) => {
  const inner = P3.prismFold([[0, 0], [w, 0], [w, -d], [0, -d]], { h, roof: 'flat', paper: H.paper, seed, paints, print: { pxPerUnit: 40 } });   // perf: boxes print at 40 px/unit (Claude's measured fix)
  const g = new THREE.Group(); inner.position.z = d / 2; g.add(inner); return g;
};
const place = (node, height, x, z, yaw = 0, extra = {}) => popup(null, null, { node, height, x, z, yaw, ...extra });
// Claude's flatten hookup (box-unfold research, 2026-12-18; MAX: buildings try this first): prismFold
// already squashes a box flat via userData.follow, but hinge() only calls follow on the DIRECT child,
// and block() wraps the prismFold in a Group, so it was never called. foldable() adds a recursive
// follow to a wrapper: it forwards p to every child's follow AND eases each part's z/rotation back
// to zero as p -> 0 (parts would otherwise end up sunk or floating once the group tips over).
const foldable = (root) => {
  if (root.userData.follow) return root;        // prismFold / boxFold fold themselves
  const base = [...root.children]
    .sort((a, b) => a.position.z - b.position.z)
    .map((o, i) => ({ o, z: o.position.z, rx: o.rotation.x, ry: o.rotation.y, layer: i * 0.02 }));
  base.forEach(({ o }) => { if (!o.isMesh) foldable(o); });
  root.userData.follow = (p) => {
    const e = THREE.MathUtils.smoothstep(p, 0, 0.35);
    for (const b of base) {
      b.o.position.z = THREE.MathUtils.lerp(b.layer, b.z, e);
      b.o.rotation.x = b.rx * e;
      b.o.rotation.y = b.ry * e;
      b.o.userData.follow?.(p);
    }
  };
  return root;
};

// ---------- printed ground: river, streets, plaza rubble ----------
H.printGround(({ g, ppu, X, Z, rnd, washes, torn, drifts }) => {
  washes([C.concrete, C.concrete2, '#bcb096', C.concrete]);
  const rect = (x0, z0, x1, z1, col, edge = 'rgba(0,0,0,0)') => torn([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], col, edge);
  // river across the back, with a lighter torn bank
  rect(-48, -42, 48, -27.5, C.riverDeep);
  rect(-48, -40.5, 48, -29, C.river, 'rgba(240,246,250,0.25)');
  for (let k = 0, n = 130; k < n; k++) {
    const x = -46 + rnd() * 92, z = -39.5 + rnd() * 9.5, l = (0.6 + rnd() * 1.3) * ppu;
    g.strokeStyle = P2.rgba('#cfe4ee', 0.5); g.lineWidth = 0.09 * ppu;
    g.beginPath(); g.moveTo(X(x) - l / 2, Z(z)); g.quadraticCurveTo(X(x), Z(z) - 0.1 * ppu, X(x) + l / 2, Z(z)); g.stroke();
  }
  rect(-48, -27.5, 48, -26.2, C.walk);   // far bank promenade
  // streets: foreground avenue, two side streets, one mid street behind the plaza
  rect(-48, 9, 48, 17, C.asphalt);
  rect(-20, -26, -14, 17, C.asphalt2);
  rect(13, -26, 19, 17, C.asphalt2);
  rect(-48, -14, 48, -8, C.asphalt);
  rect(-48, 8.2, 48, 9, C.walk); rect(-48, 17, 48, 17.8, C.walk);   // avenue sidewalks
  // lane dashes on the avenue
  g.fillStyle = P2.rgba('#e8dfc2', 0.75);
  for (let x = -46; x < 47; x += 4.2) { if (Math.abs(x + 17) < 3.4 || Math.abs(x - 16) < 3.4) continue; g.fillRect(X(x), Z(13.1), 1.7 * ppu, 0.16 * ppu); }
  // crosswalks at both intersections
  for (const cx of [-17, 16]) for (let i = 0; i < 5; i++) g.fillRect(X(cx - 1.9 + i * 0.85), Z(16.6), 0.45 * ppu, 6.6 * ppu);
  // the smashed plaza under the monster: grey rubble wash + cracks
  torn([[ -13, 6], [11, 6], [14, -7], [4, -12], [-10, -11], [-14, -3]], '#9a917f', 'rgba(60,50,35,0.25)');
  g.strokeStyle = P2.rgba('#4a4234', 0.55); g.lineWidth = 0.07 * ppu;
  for (let k = 0; k < 14; k++) { const a = rnd() * Math.PI * 2, r0 = 1.5 + rnd() * 3; g.beginPath(); g.moveTo(X(Math.cos(a) * r0), Z(-2 + Math.sin(a) * r0)); g.lineTo(X(Math.cos(a) * (r0 + 3 + rnd() * 5)), Z(-2 + Math.sin(a) * (r0 + 3 + rnd() * 5))); g.stroke(); }
  // destruction radiating from the monster (MAX, 2026-12-18: he likes the black patch, but it must read
  // as damage - worst at the monster's feet, fading outward - not as three stacked stickers)
  const scorchBlob = (cx, cz, rx, rz, n) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = 0.72 + rnd() * 0.38; pts.push([cx + Math.cos(a) * rx * rr, cz + Math.sin(a) * rz * rr]); } return pts; };
  torn(scorchBlob(2.0, 1.5, 10.5, 7.5, 17), 'rgba(52,45,36,0.34)', 'rgba(30,26,20,0.22)');   // wide faint damage field
  torn(scorchBlob(4.8, 5.6, 7.6, 5.2, 15), 'rgba(50,43,34,0.42)', 'rgba(28,24,18,0.25)');     // breath-landing fan, mid char
  torn(scorchBlob(1.2, 0.2, 5.2, 3.8, 13), 'rgba(36,31,24,0.55)', 'rgba(0,0,0,0)');           // black core at the feet (the patch MAX likes)
  // debris speckle: dense and dark near the monster, sparse and pale further out
  for (let k = 0; k < 130; k++) { const a = rnd() * Math.PI * 2, rr = Math.pow(rnd(), 1.6) * 11; const dx = Math.cos(a) * rr, dz = -1 + Math.sin(a) * rr * 0.78; const near = 1 - rr / 11;
    g.fillStyle = P2.rgba(near > 0.55 ? '#241f18' : '#5c5342', 0.16 + near * 0.4);
    g.beginPath(); g.ellipse(X(dx), Z(dz), (0.1 + rnd() * 0.3 * (0.5 + near)) * ppu, (0.07 + rnd() * 0.2) * ppu, rnd() * 3, 0, 7); g.fill(); }
  for (const [fx, fz] of [[9, 9.5], [13, 10.8], [6.5, 12.6]]) { g.fillStyle = 'rgba(30,26,21,0.3)'; g.beginPath(); g.ellipse(X(fx), Z(fz), 1.9 * ppu, 1.35 * ppu, 0, 0, 7); g.fill(); }
  for (let k = 0, n = 42; k < n; k++) {   // a few dim ember flecks in the char (centred on the NEW breath-landing spots, Claude round-2)
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
    const ex = 9.5 + Math.cos(a) * rr * 6.4, ez = 11 + Math.sin(a) * rr * 4;
    g.fillStyle = P2.rgba(rnd() < 0.25 ? '#e8641e' : '#7a5a34', 0.12 + rnd() * 0.2);
    g.beginPath(); g.ellipse(X(ex), Z(ez), (0.08 + rnd() * 0.15) * ppu, (0.05 + rnd() * 0.1) * ppu, rnd() * 3, 0, 7); g.fill();
  }
  drifts((x, y) => { g.fillStyle = P2.rgba(rnd() < 0.5 ? '#8d8578' : '#c9bda2', 0.5); g.beginPath(); g.ellipse(x, y, 1.8, 1.2, rnd() * 3, 0, 7); g.fill(); });
});

// ---------- shared paints ----------
const skinPaint = (base = C.skin, belly = false) => (P) => {
  P.fill(base);
  P.marks('dot', { color: P2.shade(base, -0.4), alpha: 0.5, size: 0.05, density: 0.85 });
  P.marks('tick', { color: P2.shade(base, 0.22), alpha: 0.4, size: 0.06, angle: 0.5 });
  if (belly) P.draw(() => { const { box, g } = P; g.fillStyle = P2.rgba(C.belly, 0.92); const rows = 6; for (let i = 0; i < rows; i++) g.fillRect(box.x0 - 1, box.y0 + box.h * (0.06 + i * 0.15), box.w + 2, box.h * 0.085); });
  P.innerShade(P2.shade(base, -0.55), { alpha: 0.4, blurPx: 7 });
};
const towerPaint = (base, seed, { broken = false } = {}) => (P) => {
  const r = P2.rng(seed);
  P.fill(base);
  P.draw(() => { const { box, g } = P; const cw = box.w / Math.max(3, Math.round(box.w / 1.35)), ch = box.h / Math.max(4, Math.round(box.h / 1.7));
    for (let y = box.y0 + ch * 0.6; y < box.y1 - ch * 0.4; y += ch) for (let x = box.x0 + cw * 0.5; x < box.x1 - cw * 0.4; x += cw) {
      const t = r(); g.fillStyle = t < 0.22 ? P2.rgba(C.lit, 0.55) : t < 0.55 ? P2.rgba(C.glass, 0.8) : P2.rgba('#3c4147', 0.9);
      g.fillRect(x, y, cw * 0.62, ch * 0.58);
    }
    if (broken) { g.fillStyle = P2.rgba('#33302b', 0.85); g.beginPath(); g.moveTo(box.x0 - 1, box.y1); g.lineTo(box.x0 + box.w * 0.3, box.y1 - box.h * 0.1); g.lineTo(box.x0 + box.w * 0.52, box.y1 - box.h * 0.02); g.lineTo(box.x0 + box.w * 0.78, box.y1 - box.h * 0.13); g.lineTo(box.x1 + 1, box.y1); g.closePath(); g.fill(); }
    g.fillStyle = P2.rgba(P2.shade(base, -0.3), 0.9); g.fillRect(box.x0 - 1, box.y1 - box.h * 0.05, box.w + 2, box.h * 0.05);   // roofline band: crossed-card towers have no top face
  });
  P.innerShade(P2.shade(base, -0.5), { alpha: 0.35, blurPx: 6 });
};
const roofPaint = (base) => (P) => { P.fill(P2.shade(base, -0.25)); P.marks('dot', { color: P2.shade(base, -0.5), alpha: 0.4, size: 0.05, density: 0.5 }); };
const rubblePaint = (P) => { P.gradient(P2.shade(C.rubble, 0.1), P2.shade(C.rubble, -0.18), 0.5); P.marks('dot', { color: P2.shade(C.rubble, -0.45), alpha: 0.5, size: 0.05, density: 0.7 }); P.innerShade(P2.shade(C.rubble, -0.55), { alpha: 0.4, blurPx: 6 }); };
const rubble = () => [P2.roughen(mound(between(3, 5), between(1.4, 2.4), 5, 0.12), rnd), rubblePaint];

// ---------- the monster ----------
const anim = { flashes: [], missiles: [], cars: [], flames: [], flameVis: [], head: null, jaw: null, beam: null };
const monster = new THREE.Group();
{
  const skin = skinPaint(), skinBelly = skinPaint(C.skin, true), dark = skinPaint(C.skinDark);
  const add = (node, x, y, z, rx = 0, ry = 0, rz = 0) => { node.position.set(x, y, z); node.rotation.set(rx, ry, rz); monster.add(node); return node; };
  // round 7 (MAX): the body blocks fold flat like the buildings. fb() hooks a block's prismFold to the hinge (foldable, same as towers/tanks);
  // the monster's own follow (below) forwards p to them. The tail, the spines and the small cards stay rigid (tail: MAX said leave it).
  const flatBits = [], easeRx = [];
  const fb = (b) => { flatBits.push(foldable(b)); return b; };
  // legs + feet (front = +z)
  for (const s of [1, -1]) {
    add(fb(block(3.6, 4.0, 6.5, { wall: skin, roof: dark }, 11 + s)), s * 2.7, 0, 0);
    add(fb(block(4.0, 5.6, 1.3, { wall: dark, roof: dark }, 21 + s)), s * 2.7, 0, 0.9);
    for (let t = 0; t < 3; t++) {   // toe claws: small white triangles at the foot front
      const claw = P3.makeCard([[-0.42, 0], [0.42, 0], [0, 1.15]], { ...cardOpts(), seed: 31 + t, paint: (P) => { P.fill('#e9e2cf'); P.innerShade('#8a7c5c', { alpha: 0.4, blurPx: 3 }); } });
      claw.position.set(s * 2.7 + (t - 1) * 1.25, 0.1, 3.75); claw.rotation.x = -0.5; monster.add(claw);
    }
  }
  const groundKids = new Set(monster.children);   // legs, feet, toe claws: grounded forever (GPT R04-2) - the crouch/breath pitch is applied to an upper-body pivot, never to these
  add(fb(block(8.2, 5.6, 5.0, { wall: skin, roof: skin }, 41)), 0, 6.5, -0.3);                       // hips
  const torso = add(fb(block(9.2, 6.2, 7.5, { wall: [skinBelly, skin, skin, skin], roof: skin }, 43)), 0, 11.5, 0); torso.rotation.x = 0.07; easeRx.push([torso, 0.07]);  // torso, belly plates on the front wall
  // arms hanging at the sides
  for (const s of [1, -1]) {
    const arm = new THREE.Group(); arm.position.set(s * 5.1, 17.6, 0.4); arm.rotation.z = s * 0.16; monster.add(arm);
    const up = fb(block(1.9, 2.1, 4.6, { wall: skin, roof: dark }, 51 + s)); up.position.y = -4.6; arm.add(up);
    const fore = fb(block(1.5, 1.7, 3.6, { wall: skin, roof: dark }, 53 + s)); fore.position.set(0, -8.0, 0.5); fore.rotation.x = 0.25; easeRx.push([fore, 0.25]); arm.add(fore);
    for (let t = 0; t < 3; t++) { const claw = P3.makeCard([[-0.3, 0], [0.3, 0], [0, 0.95]], { ...cardOpts(), seed: 57 + t, paint: (P) => P.fill('#ded5bd') }); claw.position.set((t - 1) * 0.55, -9.6, 0.9); claw.rotation.x = 0.9; arm.add(claw); }
  }
  // head + open jaw
  const headSide = (P) => { P.fill(C.skin); P.marks('dot', { color: P2.shade(C.skin, -0.4), alpha: 0.5, size: 0.05, density: 0.7 }); P.draw(() => { const { box, g } = P; g.fillStyle = '#ffd94d'; g.beginPath(); g.arc(box.x0 + box.w * 0.55, box.y0 + box.h * 0.58, box.w * 0.05, 0, 7); g.fill(); g.fillStyle = '#14120e'; g.beginPath(); g.arc(box.x0 + box.w * 0.55, box.y0 + box.h * 0.58, box.w * 0.022, 0, 7); g.fill(); g.fillStyle = P2.rgba(C.skinDark, 0.8); g.fillRect(box.x0 + box.w * 0.3, box.y0 + box.h * 0.68, box.w * 0.5, box.h * 0.09); }); P.innerShade('#20241a', { alpha: 0.4, blurPx: 5 }); };
  const headPaints = {
    wall: [
      (P) => { P.fill(C.skin); P.marks('dot', { color: P2.shade(C.skin, -0.4), alpha: 0.5, size: 0.05, density: 0.7 }); P.draw(() => { const { box, g } = P; g.fillStyle = '#e9e2cf'; const n = 7; for (let i = 0; i < n; i++) { const x = box.x0 + box.w * (0.1 + i * 0.125); g.beginPath(); g.moveTo(x, box.y0); g.lineTo(x + box.w * 0.055, box.y0); g.lineTo(x + box.w * 0.027, box.y0 + box.h * 0.2); g.closePath(); g.fill(); } g.fillStyle = P2.rgba('#1e1c16', 0.9); g.beginPath(); g.arc(box.x0 + box.w * 0.3, box.y0 + box.h * 0.68, box.w * 0.045, 0, 7); g.arc(box.x0 + box.w * 0.7, box.y0 + box.h * 0.68, box.w * 0.045, 0, 7); g.fill(); }); P.innerShade('#20241a', { alpha: 0.4, blurPx: 5 }); },
      headSide, skin, headSide,
    ],
    roof: dark,
  };
  const headNode = add(fb(block(5.0, 5.4, 3.4, headPaints, 61)), 0, 19.2, 1.3);   // round 19: back at the Round-17 height (the round-18 HEAD_UP / neck card are gone)
  // ROUND 19 (MAX's design): LID-STYLE MOUTH. The lower jaw is fixed (never rotates); the upper head (the head box = `lid`: its walls with the painted upper teeth, the roof, the crown spines and their slots)
  // swings up about a hinge at the REAR-BOTTOM edge of the head (HEAD_HINGE, head frame), like lifting the lid of a box. `lid` sits at the head origin, so its children keep their old head-frame
  // coordinates; the swing is applied as rotation.x = -angle plus a position that makes it turn about HEAD_HINGE (anim.setLid). Opening angle = HEAD_OPEN_MAX x the old jaw timing (jawK).
  const HEAD_OPEN_MAX = 0.55;   /* rad: how far the upper head lifts at full open; MAX tunes this on the preview (bigger = wider mouth) */
  const HEAD_HINGE = { y: 0, z: -2.7 };   /* head frame: bottom edge of the head's rear face */
  const lid = new THREE.Group(); headNode.add(lid); lid.add(headNode.children[0]);   // the head box itself (block -> prismFold) moves under the lid group; foldable() keeps driving it by reference
  anim.lid = lid; anim.HEAD_OPEN_MAX = HEAD_OPEN_MAX; anim.HEAD_HINGE = HEAD_HINGE;
  anim.setLid = (ang) => {   // turn the lid about HEAD_HINGE (rotation about the x axis, front goes UP for ang > 0); ang = 0 puts it exactly back at the origin
    const a = -ang, c = Math.cos(a), sn = Math.sin(a), hy = HEAD_HINGE.y, hz = HEAD_HINGE.z;
    lid.rotation.x = a; lid.position.set(0, hy - (hy * c - hz * sn), hz - (hy * sn + hz * c));
  };
  const jawPaint = (P) => { P.fill(C.skinDark); P.draw(() => { const { box, g } = P; g.fillStyle = '#a04a3a'; g.fillRect(box.x0 + 2, box.y0 + 2, box.w - 4, box.h - 4); g.fillStyle = '#e9e2cf'; const n = 6; for (let i = 0; i < n; i++) { const x = box.x0 + box.w * (0.12 + i * 0.13); g.beginPath(); g.moveTo(x, box.y1); g.lineTo(x + box.w * 0.05, box.y1); g.lineTo(x + box.w * 0.025, box.y1 - box.h * 0.3); g.closePath(); g.fill(); } }); };
  // R16: lower jaw hinges at the rear of the mouth, in the head's frame.
  // The beam stays a sibling of the hinge, with its original transform.
  const JAW = { py: -0.6, pz: -1.6, d: 4.2, h: 0.9, front: 2.7 };   /* round 19: lower jaw is FIXED; its pivot group is kept only as the jaw's mount (no rotation). py/pz = mount in the head frame, d/h = block depth/height, front = head front face z */
  anim.JAW = JAW;
  const jawPivot = new THREE.Group(); jawPivot.position.set(0, JAW.py, JAW.pz); headNode.add(jawPivot);
  const jaw = fb(block(3.8, 4.2, 0.9, { wall: jawPaint, roof: jawPaint }, 63));
  jaw.position.set(0, 0, 2.1); jawPivot.add(jaw);
  anim.head = headNode; anim.jaw = jawPivot;
  anim.jawFollow = p => {
    const k = THREE.MathUtils.smoothstep(p, 0, 0.35);
    jawPivot.position.z = THREE.MathUtils.lerp(0.04, JAW.pz, k);
    jaw.position.z = THREE.MathUtils.lerp(0.04, 2.1, k);
    jawPivot.rotation.x = 0;
  };
  // A die-cut paper charge, not a light or halo. Its centre stays inside the mouth gap.
  const mouthAnchor = new THREE.Object3D(); mouthAnchor.position.set(0, 0.15, 2.65); headNode.add(mouthAnchor); anim.mouthAnchor = mouthAnchor;   /* ONE mouth point = centre of the opening between the fixed jaw's top front edge and the lifted lid's bottom front edge (set every frame in the breath driver); the glow card and the jet origin both hang off it. This is only the closed default */
  const mouth = new THREE.Group(); mouthAnchor.add(mouth);
  const mouthCard = P3.makeCard([[-1.25,0],[-1.05,-0.44],[0,-0.60],[1.05,-0.44],[1.25,0],[0.9,0.42],[0,0.56],[-0.9,0.42]], {
    ...cardOpts(), seed: 1660, back: 'mirror', paint: P => {
      P.gradient('#9fdcff', '#0f6fd0', 0.5); P.draw(() => { const {box,g}=P; g.fillStyle='#eaf7ff'; g.beginPath(); g.ellipse(box.x0+box.w*0.5,box.y0+box.h*0.5,box.w*0.23,box.h*0.28,0,0,2*Math.PI); g.fill(); });
      P.glow(g => { const b=P.box; g.fillRect(b.x0,b.y0,b.w,b.h); });
    }, glowColor: '#7fd4ff', glow: 0.55
  });
  mouthCard.material[2]=mouthCard.material[0]; // same blue print/emissive on both paper lids
  mouth.add(mouthCard); mouth.visible=false; anim.mouth=mouth; anim.mouthCard=mouthCard;
  // fire breath: crossed flame cards in front of the mouth, grown/flickered by the step hook
  {
    const beamPts = (len, wid) => [[0, -wid * 0.28], [len * 0.62, -wid * 0.62], [len * 0.97, -wid], [len, 0], [len * 0.97, wid], [len * 0.62, wid * 0.62], [0, wid * 0.28]];
    // curled paper-ribbon tongue outline (MAX round 4, from the reference images): the centre line sways in an S,
    // the width swells then tapers, and the edges are notched like torn flame tongues - still ONE flat card
    const tonguePts = (len, wid, seed, bend) => {
      const r = P2.rng(seed), n = 9, up = [], dn = [];
      const cl = (u) => bend * u * Math.sin(u * Math.PI * 1.5 + seed * 0.37);
      const hw = (u) => wid * (0.3 + 0.7 * Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.62)) * (1 - 0.85 * u ** 4);
      for (let i = 0; i <= n; i++) {
        const u = i / n; up.push([len * u * 0.985, cl(u) + hw(u) * (0.8 + 0.4 * r())]); dn.push([len * u * 0.985, cl(u) - hw(u) * (0.8 + 0.4 * r())]);
        if (i < n) { const um = (i + 0.5) / n; up.push([len * um, cl(um) + hw(um) * (0.5 + 0.2 * r())]); dn.push([len * um, cl(um) - hw(um) * (0.5 + 0.2 * r())]); }
      }
      return [...up, [len, cl(1) + 0.3 * bend], ...dn.reverse()];
    };
    const beamCard = (len, wid, col, seed, pts) => P3.makeCard(pts || beamPts(len, wid), { ...cardOpts(), seed, paint: (P) => { P.fill(col); P.innerShade(P2.shade(col, -0.35), { alpha: 0.3, blurPx: 4 }); } });
    const beam = new THREE.Group();
    anim.beamParts = [];
    // three-stage breath (MAX, 2026-12-18, from the reviewers' note: the old beam read as a laser) -
    // a steady bright CORE, two ROLLING layers pulsing out of phase around it, and a ground-spread disc
    // where it lands (built with the monster below, at scene level)
    for (const [len, wid, col, sd, kind, bend] of [[23, 2.6, '#0f6fd0', 401, 'roll', 1.3], [19, 1.9, '#37b6ff', 403, 'roll2', -1.1], [21, 1.6, '#55c8ff', 407, 'tongue', 1.7], [16.5, 1.3, '#9fdcff', 415, 'tongue2', -1.5], [14, 1.2, '#eaf7ff', 405, 'core', 0]]) {
      const pair = new THREE.Group(), tp = kind === 'core' ? null : tonguePts(len, wid, sd, bend), tq = kind === 'core' ? null : tonguePts(len, wid, sd + 1, bend);
      const a = beamCard(len, wid, col, sd, tp); a.rotation.y = -Math.PI / 2; pair.add(a);
      const wrap = new THREE.Group(); wrap.rotation.z = Math.PI / 2; const b = beamCard(len, wid, col, sd + 1, tq); b.rotation.y = -Math.PI / 2; wrap.add(b); pair.add(wrap);
      beam.add(pair); anim.beamParts.push({ g: pair, kind });
    }
    beam.position.set(0, 0.9, 2.6); beam.visible = false; headNode.add(beam); anim.beam = beam;   /* position is driven from mouthAnchor every frame (+BEAM_DZ), this is only the folded default */
  }
  // glowing back spines: big on the torso, shrinking down the tail
  const spinePaint = (P) => { P.gradient('#9fdcff', '#0f6fd0', 0.5); P.draw(() => { const { box, g } = P; g.fillStyle = P2.rgba('#eaf7ff', 0.85); g.beginPath(); g.moveTo(box.x0 + box.w * 0.45, box.y0); g.lineTo(box.x0 + box.w * 0.55, box.y0); g.lineTo(box.x0 + box.w * 0.5, box.y1 - box.h * 0.08); g.closePath(); g.fill(); }); P.innerShade('#0b4f86', { alpha: 0.4, blurPx: 4 }); P.glow((g) => { const b = P.box; g.fillRect(b.x0, b.y0, b.w, b.h); }); };
  anim.spines = [];
  const SP_S = 1.15;   // round 9 (MAX): spine cards 15% bigger; the real gain is the longer reach (see the growth line in the driver)
  // a dark slit card lying at each spine's base (MAX, 2026-12-18): the box reads as cut open there,
  // so the spine has somewhere to sit while retracted and somewhere to poke out of when it grows
  const slotPaint = (P) => { P.fill('#12161d'); P.innerShade('#05070a', { alpha: 0.7, blurPx: 3 }); };
  const slot = (w, x, y, z, yaw) => { const pts = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; pts.push([Math.cos(a) * w / 2, Math.sin(a) * w * 0.13]); } const m = P3.makeCard(pts, { ...cardOpts(), seed: 67 + Math.round(x * 7 + y * 3 - z * 5), paint: slotPaint }); m.rotation.order = 'YXZ'; m.rotation.y = yaw; m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); monster.add(m); return m; };
  const spine = (w, h, x, y, z, tilt = 0) => { w *= SP_S; h *= SP_S; const m = P3.makeCard([[-w / 2, 0], [w / 2, 0], [w * 0.08, h], [-w * 0.22, h * 0.72]], { ...cardOpts(), seed: 71 + Math.round(x * 10 + y), paint: spinePaint, glowColor: '#7fd4ff', glow: 0.55 }); m.position.set(x, y, z); m.rotation.y = Math.PI / 2; m.rotation.z = tilt; monster.add(m); anim.spines.push({ node: m, key: (19 - y) + (-z - 3.3) * 0.55 }); slot(w * 1.05, x, y + 0.05, z, Math.PI / 2); };
  // round 6 (MAX): the centre-line spines now stab out toward the BACK (BACK_LEAN rad from vertical, in the card plane, so the
  // growth scale - along the card's own height axis - follows). The two lowest moved up so they clear the raised tail root.
  const BACK_LEAN = -0.75;
  spine(2.6, 4.8, 0, 17.6, -3.8, BACK_LEAN); spine(2.4, 4.2, 0, 15.2, -3.85, BACK_LEAN); spine(2.1, 3.6, 0, 13.0, -3.8, BACK_LEAN);
  spine(1.9, 3.0, 0, 11.2, -3.6, BACK_LEAN); spine(1.6, 2.4, 0, 10.0, -3.4, BACK_LEAN);
  // side rows angled outward, so the blue fan reads from the front too
  const spineSide = (w, h, sx, y, z) => { w *= SP_S; h *= SP_S; const m = P3.makeCard([[-w / 2, 0], [w / 2, 0], [w * 0.08, h], [-w * 0.22, h * 0.72]], { ...cardOpts(), seed: 75 + Math.round(y * 3 + sx), paint: spinePaint, glowColor: '#7fd4ff', glow: 0.55 }); m.position.set(sx, y, z); m.rotation.y = Math.PI / 2 - Math.sign(sx) * 0.85; monster.add(m); anim.spines.push({ node: m, key: (19 - y) + (-z - 3.3) * 0.55 }); slot(w * 1.05, sx, y + 0.05, z, Math.PI / 2 - Math.sign(sx) * 0.85); };
  spineSide(2.4, 5.2, 3.4, 17.6, -3.6); spineSide(2.4, 5.2, -3.4, 17.6, -3.6);
  spineSide(2.1, 4.4, 3.5, 14.4, -3.65); spineSide(2.1, 4.4, -3.5, 14.4, -3.65);
  spineSide(1.8, 3.6, 3.5, 11.2, -3.6); spineSide(1.8, 3.6, -3.5, 11.2, -3.6);
  // tail: shrinking segments curving away to the left-back, spines on top
  const tailSegs = [[0, -5.5, 0, 3.4, 4.6], [-2.6, -9.3, 0.5, 2.9, 4.0], [-6.2, -12.2, 0.9, 2.4, 3.4], [-10.6, -13.8, 1.25, 1.9, 2.8], [-15.2, -14.4, 1.5, 1.4, 2.2]];
  // round 6 (MAX): the tail grows from the upper rear of the hips and arcs back and DOWN. Each segment is a group (box + its spine + its slit)
  // pitched along the arc; its open-pose height/pitch fade to the old flat-on-the-ground pose as the world folds (tailK), so a folded
  // tail lies flat on the ground exactly as before.
  const tailNodes = [], tailSegRecs = [];
  const tailY = [6.0, 4.3, 2.7, 1.2, 0];   // open-pose base height of each segment
  tailSegs.forEach(([tx, tz, tyaw, th, ts], i) => {
    const pitch = i < tailSegs.length - 1 ? Math.atan2(tailY[i] - tailY[i + 1], Math.hypot(tailSegs[i + 1][0] - tx, tailSegs[i + 1][1] - tz)) : 0;
    const tg = new THREE.Group(); tg.rotation.order = 'YXZ'; tg.position.set(tx, tailY[i], tz); tg.rotation.y = tyaw; tg.rotation.x = -pitch;
    const seg = block(ts, ts + 0.7, th, { wall: skin, roof: skin }, 81 + Math.round(-tz)); tg.add(seg);
    const sm = P3.makeCard([[-ts * 0.26 * SP_S, 0], [ts * 0.26 * SP_S, 0], [0, th * 0.52 * SP_S]], { ...cardOpts(), seed: 91 + Math.round(-tz), paint: spinePaint, glowColor: '#7fd4ff', glow: 0.55 });
    sm.position.set(0, th - 0.1, 0); sm.rotation.y = Math.PI / 2; tg.add(sm); anim.spines.push({ node: sm, key: (19 - (th - 0.1)) + (-tz - 3.3) * 0.55 });
    const sl = slot(ts * 0.68, 0, th + 0.04, 0, Math.PI / 2); tg.add(sl);
    monster.add(tg); groundKids.add(tg); tailNodes.push(tg); tailSegRecs.push({ node: tg, i, y0: tailY[i], pitch });
  });
  // tail pivot at the root joint (upper rear of the hips): the stance/breath driver lifts the whole tail from here
  monster.updateMatrixWorld(true);
  const tailPivot = new THREE.Group(); tailPivot.position.set(0, 7.7, -3.1); monster.add(tailPivot); groundKids.add(tailPivot);
  for (const n of tailNodes) tailPivot.attach(n);
  anim.tailPivot = tailPivot; anim.tailSegs = tailSegRecs;
  // HEAD SPINES (MAX round 5): three more spines on the crown of the head, children of the head so they nod and sweep with it.
  // Same logic as the body: a dark slit card on the head top, the spine retracted in it, growing last (lowest key = after the neck).
  for (const [hz, hw0, hh0] of [[-1.7, 1.5, 2.7], [-0.4, 1.4, 2.3], [0.9, 1.2, 1.8]]) {
    const hw = hw0 * SP_S, hh = hh0 * SP_S;
    const hm = P3.makeCard([[-hw / 2, 0], [hw / 2, 0], [hw * 0.08, hh], [-hw * 0.22, hh * 0.72]], { ...cardOpts(), seed: 79 + Math.round(hz * 10), paint: spinePaint, glowColor: '#7fd4ff', glow: 0.55 });
    hm.position.set(0, 3.4, hz); hm.rotation.y = Math.PI / 2; hm.rotation.z = BACK_LEAN; lid.add(hm);
    const pts = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; pts.push([Math.cos(a) * hw * 0.53, Math.sin(a) * hw * 0.14]); }
    const hs = P3.makeCard(pts, { ...cardOpts(), seed: 66 + Math.round(hz * 7), paint: slotPaint }); hs.rotation.order = 'YXZ'; hs.rotation.y = Math.PI / 2; hs.rotation.x = -Math.PI / 2; hs.position.set(0, 3.45, hz); lid.add(hs);
    anim.spines.push({ node: hm, key: -1 - hz * 0.1 });
  }
  // R16: makeCard splits front/edge/back into material slots 0/1/2. Reuse the exact
  // front print and emissive map on the back lid (same geometry UVs, outward normals).
  // No extra surface, no additional light, no change to front emissiveIntensity=0.55.
  for (const {node} of anim.spines) {
    const mats=node.material, old=mats[2]; mats[2]=mats[0];
    if(old && old!==mats[0] && old!==mats[1]) { if(old.map && old.map!==mats[0].map && old.map!==mats[1].map) old.map.dispose(); old.dispose(); }
  }
  anim.spines.sort((a, b) => b.key - a.key); anim.spines.forEach((s, i) => { s.ord = anim.spines.length > 1 ? i / (anim.spines.length - 1) : 0; });   // ord 0 = tail tip, 1 = neck: the charge-up wave order
  // ROAAAR!! burst riding above the head
  const burst = []; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = i % 2 ? 0.82 : 1; burst.push([Math.cos(a) * 5.4 * r, Math.sin(a) * 1.9 * r + 1.9]); }
  const roar = P3.makeCard(burst, { ...cardOpts(), seed: 99, paint: (P) => { P.fill('#fff8ee'); P.draw(() => { const { box, g } = P; const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2; g.save(); g.translate(cx, cy); g.scale(1, -1); g.font = `900 ${box.h * 0.52}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = box.h * 0.09; g.strokeStyle = '#221d16'; g.strokeText('ROAAAR!!', 0, 0); g.fillStyle = '#c8352a'; g.fillText('ROAAAR!!', 0, 0); g.restore(); }); P.innerShade('#a33c14', { alpha: 0.25, blurPx: 5 }); } });
  roar.position.set(2.2, 24.4, 1.6); roar.rotation.z = -0.1; monster.add(roar); anim.roar = roar; roar.visible = false;
  // shockwave rings from the mouth (director's cut #2, MAX picked it 2026-12-18): paper rings that
  // expand outward while it roars. The ROAAAR card above stays in the code as the fallback, just never shown.
  anim.rings = [];
  {
    // kit cards are opaque paper (a transparent fill still prints as paper), so each ring is built
    // from three arc-segment cards with gaps - which suits the manga look anyway
    const segPts = (a0, a1, rO, rI) => { const pts = [], n = 9; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([Math.cos(a) * rO, Math.sin(a) * rO]); } for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; pts.push([Math.cos(a) * rI, Math.sin(a) * rI]); } return pts; };
    const segPaint = (P) => { P.fill('#fff6e0'); P.innerShade('#c8a06a', { alpha: 0.35, blurPx: 3 }); };
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      for (let s = 0; s < 3; s++) {
        const a0 = s * (Math.PI * 2 / 3) + 0.18, a1 = (s + 1) * (Math.PI * 2 / 3) - 0.18;
        grp.add(P3.makeCard(segPts(a0, a1, 3, 2.42), { ...cardOpts(), seed: 421 + i * 7 + s, paint: segPaint }));
      }
      grp.position.set(0.8, 21.3, 5.2); grp.visible = false; monster.add(grp); anim.rings.push(grp);
    }
  }
  // upper-body pivot at hip height (GPT R04-2): everything except legs/feet/claws/tail is re-parented
  // under a pivot at y=6.2, so the crouch pitch and the breathing bob move ONLY the upper body and the
  // feet can never be pushed through the ground. attach() preserves each part's built transform.
  const upper = new THREE.Group(); upper.position.set(0, 6.2, 0); monster.add(upper); anim.upper = upper;
  monster.updateMatrixWorld(true);
  for (const ch of [...monster.children]) { if (ch !== upper && !groundKids.has(ch)) upper.attach(ch); }
  // flatten hookup: only the box walls squash (torso/arm tilts ease out too). Nothing the driver animates (upper pivot, head sweep, jaw, tail) is touched.
  const zEase = flatBits.filter((b) => b.parent === upper || b.parent === monster).map((b, i) => [b, b.position.z, i * 0.03]);   // feet/head/jaw sit proud of the torso: bring every layer down to the paper stack when flat
  monster.userData.follow = (p) => {
    const e = THREE.MathUtils.smoothstep(p, 0, 0.35);
    for (const [b, z0, layer] of zEase) b.position.z = THREE.MathUtils.lerp(layer, z0, e);
    for (const b of flatBits) b.userData.follow(p);
    for (const [n, v] of easeRx) n.rotation.x = v * e;
    anim.jawFollow(p);
    if (p < 0.97 && anim.mouth) anim.mouth.visible=false;
  };
}
anim.monsterH = place(monster, 24.5, 0, -3, 0.8, { solid: 5 });
H.spots.kaiju = [0, -3, 10, 36];
// breath ground-spread: two flat flame discs where the beam lands, scaled by the driver during the breath
{
  // radial flame-tongue discs (MAX round 4: the landing flames spread into one wide burning field): spiky outline
  // so each disc reads as many tongues fanning out; three layers, widest and darkest at the bottom
  const disc = (r, col, seed, y) => { const pts = []; const n = 36; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, tongue = i % 2 ? 0.74 + 0.06 * ((i * 7 + seed) % 3) : 0.95 + 0.12 * ((i * 5 + seed) % 4) * 0.5, rr = r * tongue; pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.78]); } const m = P3.makeCard(pts, { ...cardOpts(), seed, paint: (P) => { P.fill(col); P.innerShade(P2.shade(col, -0.4), { alpha: 0.4, blurPx: 5 }); } }); m.rotation.x = -Math.PI / 2; m.position.set(9.5, y, 10.4); m.visible = false; H.scene.add(m); return m; };
  /* round 17 (MAX): the splash IS the jet - same blue ramp as the beam (outer #0f6fd0 -> mid #37b6ff -> inner #9fdcff); shapes, seeds, heights and the driver are untouched */
  anim.spread = [disc(10.5, '#0f6fd0', 413, 0.06), disc(8.0, '#37b6ff', 409, 0.08), disc(5.0, '#9fdcff', 411, 0.10)];
}

// ---------- towers ----------
const tower = (x, z, h, base, seed, o = {}) => {
  // Box towers again (MAX, 2026-12-18 morning: he wants the original boxy buildings back, not the
  // overnight crossed cards). Flattening is Claude's hookup instead: foldable() connects the hinge to
  // the prismFold inside block(), so a box tower now squashes flat when the world folds.
  const paints = { wall: towerPaint(base, seed, o), roof: roofPaint(base) };
  const node = block(o.w || 8.2, o.d || 8.2, h * 1.12, paints, seed);
  const g = new THREE.Group(); g.add(node); if (o.lean) { node.rotation.z = o.lean; node.position.y = -h * Math.abs(o.lean) * 0.4; }
  (anim.obst ||= []).push(place(foldable(g), h * 1.12, x, z, o.yaw || 0));
  return g;
};
tower(-32, -22, 14, C.towerA, 101); tower(-13, -24, 11, C.towerB, 103); tower(8, -25, 16, C.towerA, 105);
tower(20, -23, 12, C.towerC, 107); tower(38, -24, 15, C.towerB, 109); tower(-36, -6, 12, C.towerC, 111);
tower(-38, 6, 10, C.towerA, 113); tower(36, -4, 13, C.towerA, 115); tower(40, 8, 11, C.towerB, 117);
tower(-28, -1, 9, C.towerB, 119, { broken: true }); tower(30, 3, 9, C.towerC, 121, { broken: true });   // damage zoning: avenue-adjacent towers already hit
tower(27, -19, 13, C.towerB, 123, { broken: true, lean: 0.07 });   // damaged, leaning
H.spots.city = [27, -19, 0, 22];

// the burning tower: flames attached at its roof, paper smoke climbing
const burnPos = [-24, -18], burnH = 15;
const FIRE_LAMPS = [[burnPos[0], burnPos[1] + 2], [8, -25], [36, -4], [-13, -24]];   // x,z of the H.lamp() pools that belong to roof fires
{
  const tg = new THREE.Group();
  tg.add(block(8.2, 8.2, burnH, { wall: towerPaint(C.towerA, 131, { broken: true }), roof: roofPaint(C.towerA) }, 131));   // box again (MAX), foldable below
  const flamePts = (w, h) => { const p = []; for (let i = 0; i <= 10; i++) { const t = i / 10; p.push([-Math.sin(t * Math.PI) * w * (1 - t * 0.55) - w * 0.12 * Math.sin(t * 9), t * h]); } for (let i = 10; i >= 0; i--) { const t = i / 10; p.push([Math.sin(t * Math.PI) * w * (1 - t * 0.55) * 0.8, t * h]); } return p; };
  const flame = (w, h, col) => P3.makeCard(flamePts(w, h), { ...cardOpts(), seed: 141 + Math.round(w * 10), paint: (P) => { P.fill(col); P.innerShade(P2.shade(col, -0.4), { alpha: 0.35, blurPx: 4 }); } });
  for (const [fx, fz, s] of [[-1.6, 0.4, 1], [1.4, -0.8, 0.8], [0.2, 1.6, 0.65]]) {
    const f1 = flame(1.7 * s, 3.6 * s, '#e8641e'); f1.position.set(fx, burnH - 0.2, fz); tg.add(f1);
    const f2 = flame(1.1 * s, 2.5 * s, '#f59a23'); f2.position.set(fx, burnH - 0.1, fz + 0.15); tg.add(f2);
    const f3 = flame(0.6 * s, 1.5 * s, '#ffd94d'); f3.position.set(fx, burnH, fz + 0.3); tg.add(f3);
    const fx2 = flame(1.7 * s, 3.6 * s, '#e8641e'); fx2.position.set(fx, burnH - 0.2, fz); fx2.rotation.y = Math.PI / 2; tg.add(fx2);
    anim.flames.push(f1, f2, f3, fx2); anim.flameVis.push(f1, f2, f3, fx2);
  }
  (anim.obst ||= []).push(place(foldable(tg), burnH + 3, burnPos[0], burnPos[1], 0.2));
  H.lamp(burnPos[0], burnH + 2, burnPos[1] + 2, 1.4, 16);
}
// smoke mounds climbing from the burning tower (attached to a wrapper at the tower)
{
  const smokePaint = (sh) => (P) => { P.gradient(P2.rgba('#6a6258', sh), P2.rgba('#57524a', sh), 0.4); P.marks('dot', { color: 'rgba(40,36,30,0.35)', alpha: 0.4, size: 0.06, density: 0.6 }); P.innerShade('rgba(30,26,20,0.5)', { alpha: 0.35, blurPx: 8 }); };
  const sg = new THREE.Group();
  const puffsAt = [[0, burnH - 0.5, 0, 6.5], [1.8, burnH + 2.6, -0.6, 8], [4.2, burnH + 5.6, -1.2, 9.5], [7.5, burnH + 8.6, -1.8, 11]];
  for (const [px, py, pz, w] of puffsAt) { const m = P3.makeCard(P2.shape.mound(P2.rng(200 + px), { w, h: w * 0.52, lobes: 8, depth: 0.2 }), { ...cardOpts(), seed: 160 + px, paint: smokePaint(0.96) }); m.position.set(px, py, pz); sg.add(m); }
  const node = new THREE.Group(); node.add(sg); anim.smokeMound = sg;   // entrance staging gates this in the driver (Claude/GPT round-2: it used to rise with the tower, before its cue)
  popup(null, null, { node, height: 1, x: burnPos[0], z: burnPos[1], yaw: 0 });
}

// rubble piles: at the monster's feet, the collapsed corner, along the avenue
// Register the small debris too for spawn safety, without moving or changing its geometry.
anim.spawnDebris=[];
for (let k = 0; k < 7; k++) { let rx = between(-9, 10), rz = between(-8, 4); if (((rx - 7) / 8.5) ** 2 + ((rz - 9) / 5.5) ** 2 < 1) rz = between(-8, 0); anim.spawnDebris.push(popup(...rubble(), { x: rx, z: rz, yaw: rnd() * 3, scale: between(0.9, 1.5) })); }
for (let k = 0; k < 4; k++) anim.spawnDebris.push(popup(...rubble(), { x: 27 + between(-5, 5), z: -19 + between(-4, 5), yaw: rnd() * 3, scale: between(1, 1.7) }));
for (let k = 0; k < 4; k++) anim.spawnDebris.push(popup(...rubble(), { x: between(-40, 40), z: between(10, 16), yaw: rnd() * 3, scale: between(0.6, 1) }));

// ---------- flame clusters: more buildings burning, plus the fires where the breath lands ----------
const flameCluster = (s = 1, seed = 900, tongues = 3, jetTwin = false) => {
  const g = new THREE.Group(); anim.flameVis.push(g);
  const flamePts = (w, h) => { const p = []; for (let i = 0; i <= 10; i++) { const t = i / 10; p.push([-Math.sin(t * Math.PI) * w * (1 - t * 0.55) - w * 0.12 * Math.sin(t * 9), t * h]); } for (let i = 10; i >= 0; i--) { const t = i / 10; p.push([Math.sin(t * Math.PI) * w * (1 - t * 0.55) * 0.8, t * h]); } return p; };
  const flame = (w, h, col) => P3.makeCard(flamePts(w, h), { ...cardOpts(), seed: seed + Math.round(w * 10), paint: (P) => { P.fill(col); P.innerShade(P2.shade(col, -0.4), { alpha: 0.35, blurPx: 4 }); } });
  for (const [fx, fz, fs] of [[-1.1, 0.2, 1], [1.0, -0.5, 0.75], [0.1, 1.0, 0.6]].slice(0, tongues)) {
    const a = flame(1.6 * fs * s, 3.3 * fs * s, '#e8641e'); a.position.set(fx * s, 0, fz * s); g.add(a); anim.flames.push(a);
    const b = flame(1.0 * fs * s, 2.2 * fs * s, '#f59a23'); b.position.set(fx * s, 0.05, fz * s + 0.12); g.add(b); anim.flames.push(b);
    const c = flame(1.6 * fs * s, 3.3 * fs * s, '#e8641e'); c.position.set(fx * s, 0, fz * s); c.rotation.y = Math.PI / 2; g.add(c); anim.flames.push(c);
    if (jetTwin) {   /* round 17: the landing fires also own a jet-blue print of the same card (same outline + seed); only the material is swapped by the driver, geometry / hull / scale stay exactly as before */
      for (const [m, w, h, col] of [[a, 1.6 * fs * s, 3.3 * fs * s, '#55c8ff'], [b, 1.0 * fs * s, 2.2 * fs * s, '#eaf7ff'], [c, 1.6 * fs * s, 3.3 * fs * s, '#55c8ff']]) { const t = flame(w, h, col); m.userData.matO = m.material; m.userData.matB = t.material; t.geometry.dispose(); (g.userData.twins = g.userData.twins || []).push(m); }
    }
  }
  return g;
};
const onRoof = (node, roofY) => { const w = new THREE.Group(); node.position.y = roofY; w.add(node); return w; };
place(onRoof(flameCluster(1.05, 910), 17.9), 22.3, 8, -25, 0.3); H.lamp(8, 19, -25, 1.3, 15);
place(onRoof(flameCluster(0.9, 930), 14.6), 18.4, 36, -4, 1.2); H.lamp(36, 16, -4, 1.3, 15);
place(onRoof(flameCluster(0.7, 950), 12.3), 15.3, -13, -24, 0.8); H.lamp(-13, 13.5, -24, 1.1, 13);
// round 7 (MAX): fire is not only on rooftops - flames also lick out of building SIDES, and wherever a building burns it smokes (MAX's rule).
// Each side fire is a flame cluster on a wall (same popup hinge position as its tower, so it rides the fold), with a smoke emitter above it (see the life block).
anim.sideFires = [];
for (const [tx, tz, dx, y, dz, fs, sd, yaw] of [
  [8, -25, 2.2, 9.2, 5.6, 0.85, 1010, 0],     // front wall of the tallest tower (it also burns on top): the fire engine's target (index 0). Round 13 (MAX): dz 4.4 -> 5.6 - the wall face is at local z 4.1 (tower depth 8.2), so the flames now stand 1.5 proud of the wall instead of 0.3; at the old offset they read as not-yet-lit from the default camera. The water target, splash and smoke all key off this fire's `at`, so they move with it; the 14.5 s cycle is untouched
  [30, 3, 1.6, 6.3, 4.4, 0.8, 1020, 0],       // front wall of the avenue-side tower
  [36, -4, -2.6, 7.6, 4.4, 0.75, 1030, 0],
  [-13, -24, 1.2, 5.4, 4.4, 0.65, 1040, 0],
  [-24, -18, 4.4, 8.4, 1.0, 0.85, 1050, 0.2]]) {   // the burning tower (it is placed with yaw 0.2)
  const g = flameCluster(fs, sd, 2), w = new THREE.Group(); g.position.set(dx, y, dz); w.add(g);
  g.traverse((o) => { o.castShadow = false; });   // perf: a wall fire needs no shadow-map pass, and two tongues read fine at this size
  place(w, y + 3, tx, tz, yaw);
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  anim.sideFires.push({ node: g, at: [tx + dx * c + dz * sn, y + 1.4, tz - dx * sn + dz * c] });
}
anim.groundFires = [];
for (const [gx, gz, gs] of [[9, 9.5, 0.95], [13, 10.8, 0.8], [6.5, 12.6, 0.7]]) {
  const node = flameCluster(gs, 970 + gx, 3, true);
  node.visible = false; node.userData.off = [gx - 9.5, gz - 10.4]; node.userData.gs = gs;   // round 5: the ground fires FOLLOW the breath's landing point (scene-level, only ever visible while the world stands)
  node.position.set(gx, 0.05, gz); node.rotation.y = gx; H.scene.add(node);
  anim.groundFires.push(node);
}
// burn trail: a few more small fire clusters dropped along the sweep path as the breath moves, so the burning area spreads
anim.trailFires = [];
const TRAIL_JET_BLUE = true;   /* round 17: the sweep-trail fires are dropped UNDER the jet, inside the blue splash; true = they carry the jet blue until the splash ends, then turn orange with the embers (no orange inside the blue splash). false = they stay orange from the drop, as before. */
for (let k = 0; k < 3; k++) { const node = flameCluster(0.62, 990 + k * 7, 3, TRAIL_JET_BLUE); anim.flameVis.pop(); node.visible = false; node.rotation.y = k * 1.7; node.userData.t0 = -1; node.userData.gs = 0.62; H.scene.add(node); anim.trailFires.push(node); }
/* round 17: upload both prints of every landing-fire card now, so the blue -> orange hand-off (a material swap) never costs a texture upload mid-animation */
try { for (const n of [...anim.groundFires, ...anim.trailFires]) for (const m of n.userData.twins || []) for (const mt of [m.userData.matO, m.userData.matB]) for (const q of Array.isArray(mt) ? mt : [mt]) for (const tx of [q.map, q.emissiveMap]) if (tx && H.renderer.initTexture) H.renderer.initTexture(tx); } catch (e) { /* warm-up only */ }

// ---------- tanks, cars, people ----------
const olivePaint = (P) => { P.fill(C.olive); P.marks('stripe', { color: P2.rgba(C.oliveDark, 0.6), alpha: 0.4, size: 0.09 }); P.innerShade('#232a12', { alpha: 0.4, blurPx: 4 }); };
const tank = (x, z, yaw, firing = false) => {
  const g = new THREE.Group();
  const hull = block(2.5, 3.4, 0.7, { wall: olivePaint, roof: olivePaint }, 201); hull.position.z = -0.4; g.add(hull);
  const tg = new THREE.Group(); tg.position.set(0, 0, -0.5); g.add(tg);   // round 12b (MAX): the turret (turret block + barrel + muzzle flash) is its own node, pivoting at the turret centre (hull z -0.5), independent of the hull's heading
  const tur = block(1.5, 1.7, 0.55, { wall: olivePaint, roof: olivePaint }, 203); tur.position.set(0, 0.7, 0); tg.add(tur);
  const barrel = block(0.3, 0.3, 2.3, { wall: olivePaint, roof: olivePaint }, 205); barrel.rotation.x = -Math.PI / 2; barrel.position.set(0, 1.02, -0.85); tg.add(barrel);   // gun barrel: block length tipped to point down -z, tip at the muzzle flash (MAX: tanks showed no barrel)
  if (firing) { const star = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.45 : 1.05; star.push([Math.cos(a) * r, Math.sin(a) * r + 1]); }
    const flash = P3.makeCard(star, { ...cardOpts(), seed: 207, paint: (P) => { P.fill('#ffd94d'); P.innerShade('#e8641e', { alpha: 0.5, blurPx: 3 }); }, glowColor: '#ffc45a', glow: 2.4 });
    flash.position.set(0, 0.35, -3.1); tg.add(flash); anim.flashes.push(flash); }
  const hh = place(foldable(g), 1.6, x, z, yaw); hh.tg = tg; hh.barrel = barrel; (anim.tanks ||= []).push(hh); // R14: actual barrel axis available for shell launch
};
// round 10 (MAX): the front row is scattered left / middle / right and stands on the avenue's edges (the muzzle end pokes into a lane); the cars detour round them (driver below).
// R10-05 (GPT): the obstacle is now the WHOLE tank - hull 2.5 wide, z -2.1..+1.3, and the barrel to its true tip at local z -3.65 (block 2.3 long from z -1.35); the footprint
// is kept as one conservative rectangle (x +-1.25, z -3.65..+1.3) rotated by the tank's yaw. The near-edge tanks sit at z 17.7 (hull rear 19.2); the left one at x -30 so its rear keeps 0.6 from the ruin card behind it (measured, R10-04).
const TANK_FOOT = { x: 1.25, zf: -3.65, zr: 1.3 };
const TANKS = [[-23, -8.75, 0.15, true], [-0.5, -19, -0.15, true], [25.5, -7.75, -0.1, true]]; // match TK_HOME before the first hinge opens
const OBS = [];   // world-space AABB of each tank footprint, for the car detours
for (const [tx, tz, ty, fire] of TANKS) {
  tank(tx, tz, ty, !!fire);
  const c = Math.cos(ty), sn = Math.sin(ty); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [lx, lz] of [[-TANK_FOOT.x, TANK_FOOT.zf], [TANK_FOOT.x, TANK_FOOT.zf], [TANK_FOOT.x, TANK_FOOT.zr], [-TANK_FOOT.x, TANK_FOOT.zr]]) { const wx = tx + lx * c + lz * sn, wz = tz - lx * sn + lz * c; x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); z0 = Math.min(z0, wz); z1 = Math.max(z1, wz); }
  OBS.push({ x0, x1, z0, z1, muzzle: [tx + TANK_FOOT.zf * sn, tz + TANK_FOOT.zf * c] });
}
// lane centre lines z(x) shared by both directions. A car measures 1.88 wide x 3.5 long (measured on the real meshes: x +-0.94, z -1.76..+1.74).
// West lane (14.9) is pushed toward the avenue's middle to pass the barrel tips of the near-edge tanks; the east lane (11.3) gives way to it (keeps a gap) and, separately,
// is pushed outward by the far-edge tank. Each push is a smooth ramp (RAMP long) that starts before the car's nose reaches the footprint.
const CAR_HW = 0.94, CAR_HL = 1.76, CAR_SAFE = 0.5, LANE_E = 11.3, LANE_W = 14.9, LANE_GAP = 2.25, RAMP = 8.5;
const CAR_PAD = 0.12, TK_BODY_PAD = 0.15, TK_GUN_PAD = 0.25, ROAD_LO = 9.95, ROAD_HI = 15.85;
const ss3 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const OPP_GAP = 2 * CAR_HW + 0.55;   // centre-to-centre distance two opposing cars must keep (width + room for their yaw while swinging round a tank)
// The zone envelope is a planning hint. A blocked corridor is explicit, never permission to pass a tank.
const laneOwn = (isEast, x, obstacles = OBS) => {
  const lane = isEast ? LANE_E : LANE_W; let best = 0, blocked = false;
  for (const o of obstacles) {
    const w = ss3(o.x0 - CAR_HL - RAMP, o.x0 - CAR_HL, x) * (1 - ss3(o.x1 + CAR_HL, o.x1 + CAR_HL + RAMP, x));
    if (w <= 0) continue;
    const lo = o.z0 - CAR_HW - CAR_SAFE - CAR_PAD, hi = o.z1 + CAR_HW + CAR_SAFE + CAR_PAD;
    if (lane < lo || lane > hi) continue;
    const choices = [lo, hi].filter(z => z >= ROAD_LO && z <= ROAD_HI).sort((a,b) => Math.abs(a-lane)-Math.abs(b-lane));
    if (!choices.length) { blocked = true; } else { const sh = (choices[0] - lane) * w; if (Math.abs(sh) > Math.abs(best)) best = sh; }
  }
  return { z: lane + best, blocked };
};
const lanePlan = (east, x, obstacles = OBS) => {
  const p = laneOwn(east, x, obstacles);
  if (east) for (const dx of [-3.5, -1.75, 0, 1.75, 3.5]) {
    const o = laneOwn(false, x + dx, obstacles); p.z = Math.min(p.z, o.z - OPP_GAP); p.blocked ||= o.blocked;
  }
  if (p.z < ROAD_LO || p.z > ROAD_HI) p.blocked = true;
  p.z = Math.max(ROAD_LO, Math.min(ROAD_HI, p.z));
  return p;
};
const laneZ = (east, x) => lanePlan(east, x).z;
tank(-17, 1, -1.37, true); tank(16.2, -1.5, 1.48, true);
// ===== round 13 (MAX): the tanks ROAM a bounded zone and fire without ever stopping =====
// Round 12's fixed patrol scripts are gone (MAX: they drove out and came straight back to the same slot,
// and they only fired while parked at home). Each tank is now a small state machine: PIVOT on the spot
// (tracked style, hull yaw rate 1.2 rad/s), drive STRAIGHT to a random point inside its zone (1.3 u/s),
// pause, pick another point. It never returns to a home slot - the zone is its whole world - and it keeps
// shooting the whole time (the loop shells below): a slower rate than the old 5-9 s volley, but it never
// stops, moving or not. The turret keeps the barrel on the monster every frame (round 12b). Zones are
// hand-checked against the fixed city (towers, parked cars, the fire engine's park spot, the ruins, the
// monster's feet and tail) and the whole roam is re-measured for clearances in verification.
const TK_W = 1.2, TK_V = 1.3;   // pivot rate (rad/s) and drive speed (u/s), as round 12
const tkWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// MAX: keep the padded hull/turret base outside the avenue; barrels may overhang.
const TK_ZONE = [
  [-24, -21, -9.5, -8], // A: west inter-building gap
  [-2, 1, -21, -17.5], // B: north plaza
  [24, 27, -8.5, -7], // C: east gap, south of engine route
  [-21.0, -12.5, 0.6, 4.0],   // D: unchanged
  [13.5, 20.5, -1.9, 1.2],    // E: unchanged
];
const roamPick = (r) => {   // a new target point in the zone, at least 2.2 away (else the leg would be all pivot, no drive)
  const Z = r.zone; let px = r.x, pz = r.z;
  if(r.reviveExit){[r.tx,r.tz]=r.reviveExit;r.reviveExit=null;r.state='pivot';r.moveT=0;return;}
  for (let k = 0; k < 16; k++) { px = Z[0] + r.rng() * (Z[1] - Z[0]); pz = Z[2] + r.rng() * (Z[3] - Z[2]); if (Math.hypot(px - r.x, pz - r.z) >= 2.2) break; }
  r.tx = px; r.tz = pz; r.state = 'pivot'; r.moveT = 0;
};
const roamStep = (r, dt) => {   // tracked movement only: a leg is a pure pivot or a pure straight drive, never a car-style curve
  if (r.state === 'wait') { r.wait -= dt; if (r.wait <= 0) roamPick(r); return; }
  r.moveT = (r.moveT || 0) + dt;
  if (r.moveT >= 4) { r.state='wait'; r.wait=3.5+2*r.rng(); return; }
  if (r.state === 'pivot') {
    const want = Math.atan2(-(r.tx - r.x), -(r.tz - r.z)), d = tkWrap(want - r.yaw), rate = TK_W * Math.min(1, Math.abs(d) / 0.5 + 0.2);
    r.yaw += Math.max(-rate * dt, Math.min(rate * dt, d));
    if (Math.abs(tkWrap(want - r.yaw)) < 0.03) { r.yaw=want; r.state='drive'; } // finish the pivot exactly before driving
    return;
  }
  const dist = Math.hypot(r.tx - r.x, r.tz - r.z);
  if (dist < 0.1) { r.state = 'wait'; r.wait = 3.5 + 2*r.rng(); return; }
  const v = TK_V * Math.min(1, dist / 1.4 + 0.15);
  const step=Math.min(dist,v*dt); r.x+=(r.tx-r.x)*step/dist; r.z+=(r.tz-r.z)*step/dist; // exact straight leg, no boundary-clamp deadlock
  r.x = Math.max(r.zone[0], Math.min(r.zone[1], r.x)); r.z = Math.max(r.zone[2], Math.min(r.zone[3], r.z));
};
const MON_AIM = [0, -3], TK_TIP = 3.15;   /* the monster stands at (0, -3); the turret pivot is 0.5 behind the hull's centre line start, the barrel tip 3.15 from the pivot */
const tkAim = (x, z, yw, o) => {   /* world turret heading (forward = local -z) that points the barrel at the monster, from a hull at (x,z) heading yw */
  const px = x - 0.5 * Math.sin(yw), pz = z - 0.5 * Math.cos(yw), ya = Math.atan2(-(MON_AIM[0] - px), -(MON_AIM[1] - pz));
  o[0] = px; o[1] = pz; o[2] = ya; o[3] = px - TK_TIP * Math.sin(ya); o[4] = pz - TK_TIP * Math.cos(ya); return o;
};
const TK_HOME = [[-23, -8.75, 0.15], [-0.5, -19, -0.15], [25.5, -7.75, -0.1], [-17, 1, -1.37], [16.2, -1.5, 1.48]];
anim.tankRig = anim.tanks.map((h, i) => ({ h, home: TK_HOME[i], zone: TK_ZONE[i], rng: P2.rng(5200 + i * 17), x: TK_HOME[i][0], z: TK_HOME[i][1], yaw: TK_HOME[i][2], state: 'wait', wait: 1.2 + i * 0.8, tx: TK_HOME[i][0], tz: TK_HOME[i][1], flashT: -9, aim: [0, 0, 0, 0, 0], tip: [0, 1.4, 0] }));
// the car detours (laneOwn) keep working on a STATIC rectangle per tank: the envelope of everything its HULL
// (x +-1.25, z -2.1..+1.3, sampled over every heading) and its turret's barrel tip can sweep inside its whole ZONE
// Analytic all-centre/all-yaw bound for the ideal authored hull and aimed barrel, with paper/lean padding.
// The hull fits a circle. The turret pivot lives in the zone expanded by 0.5; component extrema of
// the normalized vector to MON_AIM occur at the rectangle corners or where the other component is zero.
const tankEnvelope = (Z) => {
  const R = Math.hypot(1.25 + TK_BODY_PAD, 2.1 + TK_BODY_PAD);
  const px0 = Z[0] - 0.5, px1 = Z[1] + 0.5, pz0 = Z[2] - 0.5, pz1 = Z[3] + 0.5;
  const dx0 = MON_AIM[0] - px1, dx1 = MON_AIM[0] - px0, dz0 = MON_AIM[1] - pz1, dz1 = MON_AIM[1] - pz0;
  const xs = [dx0, dx1], zs = [dz0, dz1];
  if (dx0 <= 0 && dx1 >= 0) xs.push(0); if (dz0 <= 0 && dz1 >= 0) zs.push(0);
  let ux0 = 0, ux1 = 0, uz0 = 0, uz1 = 0;
  for (const x of xs) for (const z of zs) { const L = Math.hypot(x,z); if (!L) { ux0 = uz0 = -1; ux1 = uz1 = 1; continue; } ux0 = Math.min(ux0,x/L); ux1 = Math.max(ux1,x/L); uz0 = Math.min(uz0,z/L); uz1 = Math.max(uz1,z/L); }
  // Both the padded forward and rear caps of the barrel rectangle are included.
  const L = TK_TIP + TK_GUN_PAD, B = 0.15 + TK_GUN_PAD + TK_GUN_PAD;
  return { x0: Math.min(Z[0]-R,px0+L*ux0-B), x1: Math.max(Z[1]+R,px1+L*ux1+B), z0: Math.min(Z[2]-R,pz0+L*uz0-B), z1: Math.max(Z[3]+R,pz1+L*uz1+B) };
};
{
  anim.tankRig.forEach((r, i) => {
    tkAim(r.home[0], r.home[1], r.home[2], r.aim);
    // Road planning uses hull/turret-base bounds only; full tankEnvelope remains available for geometry audits.
    const R = Math.hypot(1.25 + TK_BODY_PAD, 2.1 + TK_BODY_PAD), Z = r.zone;
    OBS[i] = { x0: Z[0]-R, x1: Z[1]+R, z0: Z[2]-R, z1: Z[3]+R, muzzle: [r.aim[3], r.aim[4]] };
    r.tip = [r.aim[3], 1.4, r.aim[4]];
    r.h.group.position.x=r.x; r.h.group.position.z=r.z; r.h.group.rotation.y=r.yaw;
  });
}
const sfx = (text, w, x, z, yaw, s = 1) => {
  const burst = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 0.85 : 1; burst.push([Math.cos(a) * w * r, Math.sin(a) * w * 0.52 * r + w * 0.52]); }
  popup(burst, (P) => { P.fill('#fff8ee'); P.draw(() => { const { box, g } = P; const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2; g.save(); g.translate(cx, cy); g.scale(1, -1); g.font = `900 ${box.h * 0.5}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = box.h * 0.08; g.strokeStyle = '#221d16'; g.strokeText(text, 0, 0); g.fillStyle = '#2e2a24'; g.fillText(text, 0, 0); g.restore(); }); P.innerShade('#a33c14', { alpha: 0.2, blurPx: 4 }); }, { x, z, yaw, scale: s });
};
// (BLAM! / RATATAT ground text cards removed 2026-12-18 at MAX's word: at that distance the lens just blurs them)

const carPaint = (col) => (P) => { P.fill(col); P.draw(() => { const { box, g } = P; g.fillStyle = P2.rgba('#2c3840', 0.9); g.fillRect(box.x0 + box.w * 0.18, box.y0 + box.h * 0.52, box.w * 0.64, box.h * 0.3); }); P.innerShade('#1c1a14', { alpha: 0.35, blurPx: 3 }); };
const carCols = ['#7a4a3a', '#4a5d75', '#8c8578', '#5d7050', '#a03a30'];
const carGroup = (ci, seed) => {
  const g = new THREE.Group();
  g.add(block(1.8, 3.4, 0.82, { wall: carPaint(carCols[ci]), roof: carPaint(carCols[ci]) }, seed));
  const cabin = block(1.5, 1.8, 0.55, { wall: (P) => { P.fill('#2e3138'); P.innerShade('#101216', { alpha: 0.4, blurPx: 3 }); }, roof: (P) => { P.fill(carCols[ci]); P.innerShade(P2.shade(carCols[ci], -0.3), { alpha: 0.35, blurPx: 3 }); } }, seed + 5);
  cabin.position.set(0, 0.82, -0.15); g.add(cabin);
  return g;
};
for (const [cx, cz, cyaw, ci] of [[30, 11.5, 1.6, 3], [-17.2, -4, 0.05, 4], [16, 6.5, -1.5, 1]]) {
  const h = place(foldable(carGroup(ci, 220 + ci)), 1.4, cx, cz, cyaw);
  (anim.obst ||= []).push(h); (anim.parkedCars ||= []).push({ h, kind: 'parked', home: [cx, cz, cyaw] });
}
// moving traffic on the avenue: added straight to the scene, driven by the step hook
{
  const mkCar = (ci, lane, speed, x0) => {
    // round 7 (MAX: the red car vanished on fold): moving cars used to be plain scene objects that the driver HID below openness 0.5
    // (and whose follow() with no hinge left a standing sliver). Now each car sits on its own hinge like the parked ones: the driver only
    // slides the hinge's group along the lane, and on fold the car lies down flat where it stopped.
    const hg = place(foldable(carGroup(ci, 230 + ci)), 1.4, x0, lane > 0 ? 11.3 : 14.9, lane > 0 ? Math.PI / 2 : -Math.PI / 2);
    anim.cars.push({ h: hg, v: speed * lane, x0, laneZ: lane > 0 ? 11.3 : 14.9 });
  };
  mkCar(0, 1, 4.2, -30); mkCar(1, 1, 3.4, 8); mkCar(3, 1, 5.0, -44); mkCar(2, -1, 3.8, 20); mkCar(4, -1, 4.6, -12);
}
// ---------- fire engine (round 7, MAX): after the fire and its smoke are up, an engine drives in and sprays a big arc of water at a wall fire ----------
const _hS = new THREE.Vector3(), _hT = new THREE.Vector3(), _hD = new THREE.Vector3(), _hX = new THREE.Vector3(1, 0, 0);
const _camD = new THREE.Vector3(), _camP = new THREE.Vector3(), _camS = new THREE.Vector3(), _camM = new THREE.Matrix4();
const _rP = Array.from({ length: 27 }, () => new THREE.Vector3()), _rT = new THREE.Vector3(), _rS = new THREE.Vector3(), _rS2 = new THREE.Vector3(), _rC = new THREE.Vector3(), _rN = new THREE.Vector3();
const TRK = { X: 14.6, ZP: -8, T0: 3.0, TD: 8.0, TS: 21.0, BIG: 1.6, XS: 50, ZA: -13, R: 5, ND: 76 }; // R14: first spray +4 s; cycle still 14.5 s
{
  const rp = (col, win) => (P) => { P.fill(col); P.draw(() => { const { box, g } = P; g.fillStyle = '#efe6d0'; g.fillRect(box.x0, box.y0 + box.h * 0.44, box.w, box.h * 0.09); if (win) { g.fillStyle = P2.rgba('#2c3840', 0.9); g.fillRect(box.x0 + box.w * 0.14, box.y0 + box.h * 0.55, box.w * 0.72, box.h * 0.28); } }); P.innerShade('#2a0a08', { alpha: 0.35, blurPx: 3 }); };
  const tr = new THREE.Group();
  const bodyB = block(2.7, 4.4, 1.9, { wall: rp('#c4352a', false), roof: rp('#c4352a', false) }, 301); bodyB.position.z = -1.2; tr.add(bodyB);
  const cabB = block(2.5, 2.0, 1.5, { wall: rp('#b02d24', true), roof: rp('#b02d24', false) }, 303); cabB.position.z = 2.2; tr.add(cabB);
  const ladB = block(0.9, 4.2, 0.4, { wall: rp('#d9d3c0', false), roof: rp('#d9d3c0', false) }, 305); ladB.position.set(0, 1.9, -1.2); tr.add(ladB);
  const hg = place(foldable(tr), 2.6, TRK.XS, TRK.ZA, -Math.PI / 2); hg.group.visible = false;
  // water: TWO CROSSED RIBBONS along the parabola (round 8 rework, Muse per MAX "the stream looks weird"): a continuous
  // paper band, thin at the nozzle and spreading as it falls - billboard discs read as a string of glowing beads from every angle,
  // a crossed ribbon reads as a paper stream from every angle (same trick as the crossed explosion cards)
  const waterPaint = (P) => { P.fill('#a9dcff'); P.innerShade('#4b8fc4', { alpha: 0.5, blurPx: 3 }); };
  const SEG = 26;
  // round 10 (MAX: the stream did not read as paper): the ribbons now use the same dead-matte paper material as every card, with a soft desaturated blue-grey print
  // (long fibre streaks along the flow + mottle + speckle) and the shared paper normal map; the grain scrolls along the band in the driver so the flow still reads
  const waterTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#a9c4d6'; g.fillRect(0, 0, 256, 256);
    const wr = P2.rng(3301); const R = () => wr();
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '120,160,186' : '214,230,240'},0.16)`; g.beginPath(); g.ellipse(R() * 256, R() * 256, 30 + R() * 50, 14 + R() * 26, R() * 3, 0, 7); g.fill(); }
    for (let k = 0; k < 300; k++) { const x = R() * 256, y = R() * 256, l = 14 + R() * 44; g.strokeStyle = R() < 0.55 ? 'rgba(112,152,180,0.30)' : 'rgba(232,242,248,0.40)'; g.lineWidth = 0.8 + R() * 1.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 6, y + l / 2, x + (R() - 0.5) * 8, y + l); g.stroke(); }
    for (let k = 0; k < 900; k++) { g.fillStyle = R() < 0.5 ? 'rgba(90,128,156,0.28)' : 'rgba(250,252,255,0.32)'; g.fillRect(R() * 256, R() * 256, 1 + R() * 1.6, 1 + R() * 1.6); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
  const waterNormal = H.paper.normalMap.clone(); waterNormal.wrapS = waterNormal.wrapT = THREE.RepeatWrapping; waterNormal.repeat.set(1.5, 6); waterNormal.needsUpdate = true;
  const waterMat = P3.paperMaterial({ color: '#ffffff', map: waterTex, normalMap: waterNormal, normalScale: 0.8, side: THREE.DoubleSide, emissive: '#3c5c74', emissiveIntensity: 0.32 });
  waterMat.transparent = true; waterMat.opacity = 0.94;
  const mkRibbon = () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3));
    const idx = []; for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const uv = new Float32Array((SEG + 1) * 2 * 2); for (let i = 0; i <= SEG; i++) { uv[i * 4] = 0; uv[i * 4 + 1] = i / SEG * 5; uv[i * 4 + 2] = 1; uv[i * 4 + 3] = i / SEG * 5; }   // u across the band, v along it (5 tiles of grain)
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3));   // the paper material is lit: the driver writes the band's face normal each frame
    const m = new THREE.Mesh(geo, waterMat);
    m.frustumCulled = false; m.visible = false; H.scene.add(m); return m;
  };
  const ribbons = [mkRibbon(), mkRibbon()];
  const splash = []; for (let i = 0; i < 3; i++) { const m = P3.makeCard(P2.shape.mound(P2.rng(320 + i), { w: 2.4, h: 1.3, lobes: 6, depth: 0.25 }), { ...cardOpts(), seed: 320 + i, paint: waterPaint, glowColor: '#8fd0ff', glow: 0.5 }); m.traverse((o) => { o.castShadow = false; }); m.visible = false; H.scene.add(m); splash.push(m); }
  anim.truck = { h: hg, latched: false, ribbons, splash, SEG, waterTex, waterNormal };
}
// tiny fleeing people on the avenue and sidewalks: body card with the head painted on
const RUN_SCALE = 1.3; // all people, static, runner, jumper and their silhouettes
const personCard = [P2.roughen([[-0.17, 0], [0.17, 0], [0.12, 0.38], [0.09, 0.5], [-0.09, 0.5], [-0.12, 0.38]], rnd), (P) => { P.fill('#33302c'); P.draw(() => { const { box, g } = P; g.fillStyle = '#33302c'; g.beginPath(); g.arc((box.x0 + box.x1) / 2, box.y1 - box.h * 0.06, box.w * 0.17, 0, 7); g.fill(); }); }];
for (let k = 0; k < 16; k++) {
  const onAve = k < 11;
  const x = onAve ? between(-34, 36) : (rnd() < 0.5 ? between(-19.5, -14.5) : between(13.5, 18.5));
  const z = onAve ? between(9.6, 16.6) : between(-6, 6);
  if (Math.abs(x) < 6 && z > 8) continue;
  if (((x - 4.5) / 8.5) ** 2 + ((z - 5.5) / 5.5) ** 2 < 1) continue;   // nobody stands in the scorched clearing
  const h = popup(...personCard, { x, z, yaw: between(-0.7, 0.7) + (z > 12 ? 0 : Math.PI), scale: between(0.85, 1.1) * RUN_SCALE });
  (anim.staticPeople ||= []).push({ h, kind: 'person' });
}

// ---------- round 10 (MAX): twenty panicking runners + an occasional jumper: ONE instanced flat card (a single board, no joints or holes) in a bright amber ----------
// colour #ffb02e: warm, saturated and bright against the dark-blue night and grey asphalt (the existing standing people are dark #33302c). Height 1.47 at scale 1
// (cars are 1.37 tall). Own seeded rng so the shared scene rng (and every layout after it) is untouched.
// MAX (final round 10): the runners roam the WHOLE ground (no longer just the avenue); the only rule is that they never go through a solid object.
const RUN_B = { x0: -34, x1: 34, z0: -25.6, z1: 17.7 };   // round 11 (MAX): pulled in to the middle of the city: inside the two outermost buildings' inner edges (x +-33.9), between the river (z < -26) and the wreckage band (z >= 18.0; the kerb ends at 17.8)
// "denser" (MAX): 24 runners (was 20), and 3 of every 5 destinations / start points fall in the part of the ground the default camera actually shows (RUN_VIEW); the rest are anywhere on the ground, so they still roam all of it
const RUN_N = 24, RUN_VIEW = { x0: -30, x1: 30, z0: -12, z1: 16 }, RUN_P = 0.5, RUN_CORP = RUN_N + 1; // one smoke emitter per runner plus the jumper, not a death cap
const RUN_V0 = 0.8, RUN_VR = 0.5;   // round 13 (MAX): actually slow them down this time - 0.8-1.3 units/s (round 11 only got them to 1.7-2.8 despite the report claiming this range; the weave/wobble frequencies are unchanged)
// Solids the runners steer round: every tower (incl. the burning one), the monster, all five tanks, all 16 wreckage cards, the three parked cars, and the fire engine while it is
// on the street. Footprints are convex hulls of the real mesh vertices in world xz (built once the city stands; the monster's is refreshed 5x a second as it moves).
// NOT solids: the five driving cars, the tiny static standing people, rubble mounds / shard cards on the ground, lamps and the flame/smoke effects.
const RUN_M = 1.3, RUN_INF = 3.0; // scale the runner keep-out margin with the card; steering range unchanged
const hull2 = (pts) => {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (pts.length < 3) return pts;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [];
  for (const q of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up = []; for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
};
// signed distance from (px,pz) to a convex polygon (negative inside) + the outward unit normal there; a polygon of 2 points is a thin card (a segment)
const polyNear = (poly, px, pz, out) => {
  const n = poly.length; let best = 1e9, bx = 0, bz = 0, bi = 0, inside = n >= 3;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
    let t = L2 > 1e-12 ? ((px - a[0]) * dx + (pz - a[1]) * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = a[0] + t * dx, cz = a[1] + t * dz, d = Math.hypot(px - cx, pz - cz);
    if (d < best) { best = d; bx = cx; bz = cz; bi = i; }
    if (n >= 3 && dx * (pz - a[1]) - dz * (px - a[0]) < 0) inside = false;
    if (n === 2) break;
  }
  if (inside) { const a = poly[bi], b = poly[(bi + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; out[0] = -best; out[1] = dz / L; out[2] = -dx / L; return; }
  const d = best || 1e-6; out[0] = best; out[1] = (px - bx) / d; out[2] = (pz - bz) / d;
};
const worldHull = (grp, yMax = 1e9, skip = null) => {   // visible meshes only; `skip` = subtrees that are light/effects, not solid (the breath beam, roar rings)
  grp.updateWorldMatrix(true, true); const pts = [], v = new THREE.Vector3(), sk = new Set(); if (skip) for (const o of skip) o && o.traverse((q) => sk.add(q));
  grp.traverseVisible((o) => { if (!sk.has(o) && o.isMesh && o.geometry && o.geometry.attributes.position) { const a = o.geometry.attributes.position; for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld); if (v.y <= yMax) pts.push([v.x, v.z]); } } });
  return hull2(pts);
};
// ---------- R14 shared fire contact, projected paper silhouettes and vehicle safety ----------
const R14_CLEAR = 8.0, R14_SHADOW_Y = 0.22, R14_RUN_RADIUS = 1.30, R14_VEH_GAP = 0.10;
const R14_HAZ = { ground: [], flame: [], beam: [], beamTriangles: [], previous: new Map(), clearAt: 0, tt: 0, cyc: 0, active: false };
const r14Rect = (x,z,yaw,hw,z0,z1) => {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return [[-hw,z0],[hw,z0],[hw,z1],[-hw,z1]].map(([a,b])=>[x+a*c+b*s,z-a*s+b*c]);
};
const r14TankPoly = (r,x=r.x,z=r.z,yaw=r.yaw) => {
  const a=tkAim(x,z,yaw,[]);
  return hull2(r14Rect(x,z,yaw,1.25+TK_BODY_PAD,-2.1-TK_BODY_PAD,1.3+TK_BODY_PAD)
    .concat(r14Rect(a[0],a[1],a[2],0.75+TK_BODY_PAD,-0.85-TK_BODY_PAD,0.85+TK_BODY_PAD),
      r14Rect(a[0],a[1],a[2],0.15+TK_GUN_PAD,-TK_TIP-TK_GUN_PAD,TK_GUN_PAD)));
};
// MAX: barrel overhang above moving cars is allowed; keep hull and turret base as road solids.
const r14TankBodyPoly = (r,x=r.x,z=r.z,yaw=r.yaw) => {
  const a=tkAim(x,z,yaw,[]);
  return hull2(r14Rect(x,z,yaw,1.25+TK_BODY_PAD,-2.1-TK_BODY_PAD,1.3+TK_BODY_PAD)
    .concat(r14Rect(a[0],a[1],a[2],0.75+TK_BODY_PAD,-0.85-TK_BODY_PAD,0.85+TK_BODY_PAD)));
};
const r14CarPoly = (x,z,yaw) => r14Rect(x,z,yaw,CAR_HW+CAR_PAD,-CAR_HL-CAR_PAD,1.74+CAR_PAD);
const r14Bounds = p => {
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(const [x,z] of p) { x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z); }
  return {x0,x1,z0,z1};
};
// Positive = minimum Euclidean projected clearance; nonpositive = contact/overlap of convex envelopes.
const r14Gap = (a,b) => {
  if (!a.length || !b.length) return Infinity;
  let separated=false, penetration=Infinity;
  const axes=[[1,0],[0,1]];
  for(const p of [a,b]) for(let i=0;i<p.length;i++) {const q=p[i],r=p[(i+1)%p.length],dx=r[0]-q[0],dz=r[1]-q[1],L=Math.hypot(dx,dz); if(L>1e-9) axes.push([-dz/L,dx/L]);}
  for(const [nx,nz] of axes) {
    let al=Infinity,ah=-Infinity,bl=Infinity,bh=-Infinity;
    for(const p of a){const v=p[0]*nx+p[1]*nz;al=Math.min(al,v);ah=Math.max(ah,v);}
    for(const p of b){const v=p[0]*nx+p[1]*nz;bl=Math.min(bl,v);bh=Math.max(bh,v);}
    const d=Math.max(bl-ah,al-bh); if(d>0) separated=true; else penetration=Math.min(penetration,-d);
  }
  if(!separated) return -penetration;
  let d=Infinity; const o=[0,0,0];
  for(const [p,q] of [[a,b],[b,a]]) for(const v of p) {polyNear(q,v[0],v[1],o);d=Math.min(d,Math.abs(o[0]));}
  return d;
};
const r14Near = (a,b,margin=0) => {
  if(!a.length||!b.length) return false;
  const A=r14Bounds(a),B=r14Bounds(b);
  if(A.x1+margin<B.x0||B.x1+margin<A.x0||A.z1+margin<B.z0||B.z1+margin<A.z0) return false;
  return r14Gap(a,b)<=margin;
};
// Walk actual indexed or unindexed triangles, with current world transforms, rather than invented proxy art.
const r14Triangles = (root,skip=[],y0=-Infinity,y1=Infinity) => {
  root.updateWorldMatrix(true,true);
  const excluded=new Set();for(const s of skip) if(s) s.traverse(o=>excluded.add(o));
  const out=[],v=new THREE.Vector3();
  root.traverseVisible(o=>{
    const a=o.geometry && o.geometry.attributes.position;if(excluded.has(o)||!o.isMesh||!a)return;
    // Reject meshes wholly above/below the queried height before transforming their vertices.
    if(Number.isFinite(y0)||Number.isFinite(y1)){
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();const b=o.geometry.boundingBox,e=o.matrixWorld.elements;
      if(b){const lo=e[13]+Math.min(e[1]*b.min.x,e[1]*b.max.x)+Math.min(e[5]*b.min.y,e[5]*b.max.y)+Math.min(e[9]*b.min.z,e[9]*b.max.z),hi=e[13]+Math.max(e[1]*b.min.x,e[1]*b.max.x)+Math.max(e[5]*b.min.y,e[5]*b.max.y)+Math.max(e[9]*b.min.z,e[9]*b.max.z);if(hi<y0||lo>y1)return;}
    }
    const vertices=Array.from({length:a.count},(_,i)=>{v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);return [v.x,v.y,v.z];});
    const ix=o.geometry.index,n=ix?ix.count:a.count;
    for(let i=0;i+2<n;i+=3){const p=vertices[ix?ix.getX(i):i],q=vertices[ix?ix.getX(i+1):i+1],r=vertices[ix?ix.getX(i+2):i+2];if(p&&q&&r)out.push([p,q,r]);}
  });return out;
};
const r14ClipY = (p,y,above) => {
  if(!p.length)return p;const out=[];let a=p[p.length-1],inside=above?a[1]>=y:a[1]<=y;
  for(const b of p){const bi=above?b[1]>=y:b[1]<=y;if(bi!==inside){const k=(y-a[1])/(b[1]-a[1]);out.push([a[0]+k*(b[0]-a[0]),y,a[2]+k*(b[2]-a[2])]);}if(bi)out.push(b);a=b;inside=bi;}
  return out;
};
const r14SlabTriangles = (triangles,y0,y1) => {
  const pts=[];for(const t of triangles){if(t.every(v=>v[1]<y0)||t.every(v=>v[1]>y1))continue;for(const v of r14ClipY(r14ClipY(t,y0,true),y1,false))pts.push([v[0],v[2]]);}
  return pts.length?hull2(pts):[];
};
const r14Slab = (root,y0,y1,skip=[]) => r14SlabTriangles(r14Triangles(root,skip,y0,y1),y0,y1);
const r14ClearHazards = () => { R14_HAZ.ground=[];R14_HAZ.flame=[];R14_HAZ.beam=[];R14_HAZ.beamTriangles=[];R14_HAZ.previous.clear();R14_HAZ.active=false; };
const r14UpdateHazards = (live,tt,cyc,fireEnd) => {
  const A=R14_HAZ; A.tt=tt;A.cyc=cyc;A.clearAt=tt-cyc+fireEnd+R14_CLEAR;
  if(!live){r14ClearHazards();return;}
  A.ground=[];A.flame=[];A.beam=[];A.beamTriangles=[];
  const next=new Map();
  // Convex coverage of each *visible* paper fire, conservatively swept between adjacent animation frames.
  const swept=(key,p)=>{if(!p.length)return [];const old=A.previous.get(key);next.set(key,p);return old?hull2(old.concat(p)):p;};
  for(const f of anim.spread||[]) if(f.visible){const p=swept(f,worldHull(f));if(p.length)A.ground.push(p);}
  for(const f of [...anim.groundFires,...anim.trailFires]) if(f.visible){const p=swept(f,worldHull(f));if(p.length){A.ground.push(p);A.flame.push(p);}}
  if(anim.beam&&anim.beam.visible){
    A.beamTriangles=r14Triangles(anim.beam);
    A.beam=swept(anim.beam,r14SlabTriangles(A.beamTriangles,-0.1,2.1));
  }
  A.previous=next;A.active=!!(A.ground.length||A.beam.length||A.beamTriangles.length);
};
const r14PointHit = (x,z,y0,y1,radius=0,airborne=false) => {
  const A=R14_HAZ;if(!A.active)return false;
  const q=[0,0,0];
  const hit=p=>{if(!p.length)return false;polyNear(p,x,z,q);return q[0]<=radius;};
  // Spread is a ground-plane fire. Upright ground flames may also contact a falling card near the ground.
  if(!airborne || y0<=0.30) {if(A.ground.some(hit))return true;}
  else if(y0<=3.6 && A.flame.some(hit))return true;
  if(!airborne)return hit(A.beam);
  return hit(r14SlabTriangles(A.beamTriangles,y0,y1));
};
const r14PolyHit = p => R14_HAZ.active && (R14_HAZ.ground.some(q=>r14Near(p,q)) || r14Near(p,R14_HAZ.beam));
const r14ContactPoly=(v,model)=>R14_HAZ.active&&v.h.group.visible?hull2(model.concat(worldHull(v.h.group,Infinity,anim.flashes))):model;
const r14ShadowMaterial = new THREE.MeshBasicMaterial({color:'#1d1914',side:THREE.DoubleSide});
const r14Shadow = (g,person=false) => {
  const pos=[],yaw=g.rotation.y,base=g.position.y;
  for(const t of r14Triangles(g,anim.flashes))for(const v of t){const h=person?v[1]-base:0;pos.push(v[0]+Math.sin(yaw)*h,R14_SHADOW_Y,v[2]+Math.cos(yaw)*h);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  const m=new THREE.Mesh(geo,r14ShadowMaterial);m.castShadow=m.receiveShadow=false;m.renderOrder=3;H.scene.add(m);return m;
};
const r14Vehicles = () => [...anim.tankRig,...anim.cars,...(anim.parkedCars||[]),...(anim.staticPeople||[])];
const r14RemoveShadow = v => {const s=v.dead&&v.dead.shadow;if(s){H.scene.remove(s);s.geometry.dispose();v.dead.shadow=null;}};
const r14Burn = (v,tt) => {
  if(v.dead || !v.h.group.visible)return;
  v.dead={clearAt:R14_HAZ.clearAt,born:tt,x:v.h.group.position.x,z:v.h.group.position.z,shadow:r14Shadow(v.h.group,v.kind==='person')};
  v.h.group.visible=false;
  if(v.zone)v.flashT=-9;
};
// Conservative bounds of the existing 0.88-wide, 1.47-high card, including the actual roll and scale.
const r14ActorBounds = (roll,sc) => {const c=Math.cos(roll),s=Math.sin(roll),k=sc*RUN_SCALE;let lo=Infinity,hi=-Infinity,r=0;for(const x of [-0.44,0.44])for(const y of [0,1.47]){r=Math.max(r,Math.abs(k*(x*c-y*s)));const v=k*(x*s+y*c);lo=Math.min(lo,v);hi=Math.max(hi,v);}return {lo,hi,r};};
const r14RunnerDeath = (x,z,sc,tt) => ({x,z,sc,yaw:Math.atan2(H.camera.position.x-x,H.camera.position.z-z),born:tt,clearAt:R14_HAZ.clearAt});
const r14Smoke = (i,d,tt) => {
  const b=anim.burnAt&&anim.burnAt[i];if(!b)return;
  if(!d){b.ramp=0;b.object.rotation.x=Math.PI;return;}
  const age=tt-d.born;b.object.position.set(d.x,0.3,d.z);b.object.rotation.x=0;
  b.ramp=ss3(0.2,0.8,age)*(1-ss3(3.4,4.6,age));
};
const r14ParkedPoly = p => {
  if(p.poly)return p.poly;const g=p.h.group;
  if(!g.visible)return r14CarPoly(g.position.x,g.position.z,g.rotation.y);
  const a=worldHull(g);if((p.h.p??0)>0.995)p.poly=a;return a.length?a:r14CarPoly(g.position.x,g.position.z,g.rotation.y);
};
let r14Fixed=null;
const r14ResetDeaths = (full) => {
  for(const v of r14Vehicles()) {
    // Folding is not a resurrection at the death site. Preserve pending vehicle deaths
    // across ordinary fold/unfold; only an explicit full restart restores authored homes.
    if(!full && v.dead && (v.zone || v.v!==undefined || v.kind==='parked')) { if(v.dead.shadow)v.dead.shadow.visible=false;v.h.group.visible=false; continue; }
    r14RemoveShadow(v);v.dead=null;v.h.group.visible=true;
    if(full&&v.v!==undefined){v.x=undefined;v.waiting=false;v.finished=false;v.route=null;v.routeT=-9;v.reviveN=0;v.h.group.position.x=v.x0;v.h.group.position.z=v.laneZ;v.h.group.rotation.y=Math.sign(v.v)*Math.PI/2;}
    else if(v.v!==undefined){v.route=null;v.routeT=-9;if(v.waiting)v.h.group.visible=false;}
    if(full&&v.kind==='parked') { const g=v.h.group; g.position.x=v.home[0];g.position.z=v.home[1];g.rotation.y=v.home[2];v.poly=null;v.reviveN=0; }
  }
  if(full){r14Fixed=null;R14_TRAFFIC.initialized=false;R14_TRAFFIC.dir=1;R14_TRAFFIC.batch=0;}
  for(const b of anim.burnAt||[]){b.ramp=0;b.object.rotation.x=Math.PI;}
};
const r14SetTank = r => {
  const g=r.h.group;g.position.x=r.x;g.position.z=r.z;g.rotation.y=r.yaw;tkAim(r.x,r.z,r.yaw,r.aim);
  r.tip[0]=r.aim[3];r.tip[2]=r.aim[4];r.h.tg.rotation.y=tkWrap(r.aim[2]-r.yaw);
};
const r14SetCar = (c,x,z,yaw) => {c.x=x;c.z=z;c.yaw=yaw;const g=c.h.group;g.position.x=x;g.position.z=z;g.rotation.y=yaw;};
const r14LiveCars = () => anim.cars.filter(c=>!c.dead&&!c.waiting&&c.h.group.visible);
const r14CarCurrent = c => {const g=c.h.group;return r14CarPoly(g.position.x,g.position.z,g.rotation.y);};
const r14LiveTanks = () => anim.tankRig.filter(r=>!r.dead&&r.h.group.visible);
const r14ParkedLive = () => (anim.parkedCars||[]).filter(p=>!p.dead&&p.h.group.visible);
const r14VehiclePolys = except => [...r14LiveTanks().filter(r=>r!==except).map(r=>except?.v!==undefined?r14TankBodyPoly(r):r14TankPoly(r)),...r14LiveCars().filter(c=>c!==except).map(r14CarCurrent),...r14ParkedLive().filter(p=>p!==except).map(r14ParkedPoly)];
// For tank motion/revival, compare the full tank against all non-traffic solids and the body against moving cars.
const r14TankSolids = r => [...r14LiveTanks().filter(o=>o!==r).map(o=>r14TankPoly(o)),...r14ParkedLive().map(r14ParkedPoly)];
const r14Free = (p,obstacles,margin=R14_VEH_GAP) => !obstacles.some(q=>r14Near(p,q,margin));
// No whole-road direction batches. The parked car at (30,11.5) still occupies the east lane.
// Preserve it and give the short bypass an exclusive opposing-direction entry gate; cars stay visible.
const R14_TRAFFIC={shared:false,initialized:false,dir:1,batch:0}; // legacy audit fields, never enabled
const R14_ROUTE_X=0.5,R14_ROUTE_Z=0.2,R14_ROUTE_HORIZON=14,R14_ROUTE_REFRESH=0.75,R14_FOLLOW_GAP=5.5;
const R14_BYPASS_LO=16,R14_BYPASS_HI=44;
const r14RoadPolys=()=>[...r14LiveTanks().map(r=>r14TankBodyPoly(r)),...r14ParkedLive().map(r14ParkedPoly)];
const r14BypassZ=(east,x)=>east?LANE_E+2.9*ss3(20,26,x)*(1-ss3(34,40,x)):LANE_W;
const r14InBypass=x=>x>R14_BYPASS_LO&&x<R14_BYPASS_HI;
const r14Yield=(c,x)=>!r14InBypass(c.x)&&r14InBypass(x)&&r14LiveCars().some(o=>o!==c&&Math.sign(o.v)!==Math.sign(c.v)&&r14InBypass(o.x??o.x0));
const r14InitTraffic=()=>{
  if(R14_TRAFFIC.initialized)return;
  R14_TRAFFIC.initialized=true;R14_TRAFFIC.shared=false;
  for(const c of anim.cars){c.finished=false;c.route=null;c.routeT=-9;}
};
// Monotone short-horizon lattice. Each edge is checked as a swept, yawed car footprint against
// current tanks and parked cars. This is planning only; the live step below checks ALL vehicles again.
const r14RoadRoute=(c,road)=>{
  const dir=Math.sign(c.v),startX=c.x,startZ=c.z,end=dir>0?50:-50;
  const layers=Math.min(Math.ceil(Math.abs(end-startX)/R14_ROUTE_X),Math.round(R14_ROUTE_HORIZON/R14_ROUTE_X));
  if(layers<=0)return [[startX,startZ]];
  const loX=Math.min(startX,startX+dir*R14_ROUTE_HORIZON)-4,hiX=Math.max(startX,startX+dir*R14_ROUTE_HORIZON)+4;
  const obstacles=road.map(p=>({p,b:r14Bounds(p)})).filter(o=>o.b.x1>=loX&&o.b.x0<=hiX&&o.b.z1>=ROAD_LO-3&&o.b.z0<=ROAD_HI+3);
  const safe=p=>{const a=r14Bounds(p);for(const o of obstacles){const b=o.b;if(a.x1+R14_VEH_GAP<b.x0||b.x1+R14_VEH_GAP<a.x0||a.z1+R14_VEH_GAP<b.z0||b.z1+R14_VEH_GAP<a.z0)continue;if(r14Gap(p,o.p)<=R14_VEH_GAP)return false;}return true;};
  // Fast path for long clear stretches; no lattice allocation away from obstacles.
  const preferred=c.v>0?LANE_E:LANE_W;
  if(!obstacles.length){const x=startX+dir*Math.min(R14_ROUTE_HORIZON,Math.abs(end-startX)),z=Math.max(ROAD_LO,Math.min(ROAD_HI,startZ+Math.max(-0.4*Math.abs(x-startX),Math.min(0.4*Math.abs(x-startX),preferred-startZ))));return [[startX,startZ],[x,z]];}
  let prev=[{x:startX,z:startZ,yaw:c.yaw,s:null,cost:0,parent:null,p:r14CarPoly(startX,startZ,c.yaw)}],best=prev[0];
  const bounds=obstacles.map(o=>o.b);
  for(let k=1;k<=layers;k++){
    const x=dir>0?Math.min(end,startX+k*R14_ROUTE_X):Math.max(end,startX-k*R14_ROUTE_X),next=new Map();
    const plan=laneOwn(c.v>0,x,bounds),wish=plan.blocked?preferred:plan.z;
    for(const a of prev)for(const slope of [-1,0,1]){
      if(a.s!==null&&Math.abs(slope-a.s)>1)continue;
      const dx=Math.abs(x-a.x),z=a.z+slope*R14_ROUTE_Z*dx/R14_ROUTE_X;
      if(z<ROAD_LO-1e-8||z>ROAD_HI+1e-8)continue;
      const yaw=Math.atan2(x-a.x,z-a.z),key=Math.round((z-startZ)/R14_ROUTE_Z)+':'+slope;
      const cost=a.cost+0.035*Math.abs(z-wish)+0.025*Math.abs(slope)+0.04*(a.s===null?0:Math.abs(slope-a.s));
      const prior=next.get(key);if(prior&&prior.cost<=cost)continue;
      const p=r14CarPoly(x,z,yaw);if(!safe(hull2(a.p.concat(p))))continue;
      next.set(key,{x,z,yaw,s:slope,cost,parent:a,p});
    }
    if(!next.size)break;
    prev=[...next.values()];best=prev.reduce((a,b)=>a.cost<=b.cost?a:b);
  }
  const out=[];for(let a=best;a;a=a.parent)out.push([a.x,a.z]);return out.reverse();
};
const r14RouteTarget=(c,x,tt,road)=>{
  if(!c.route||tt-c.routeT>=R14_ROUTE_REFRESH){c.route=r14RoadRoute(c,road);c.routeT=tt;}
  const dir=Math.sign(c.v),p=c.route;
  for(let i=1;i<p.length;i++)if(dir*(x-p[i][0])<=1e-8&&dir*(x-p[i-1][0])>=-1e-8){const a=p[i-1],b=p[i],k=(x-a[0])/(b[0]-a[0]);return a[1]+(b[1]-a[1])*k;}
  return null;
};
const r14FixedTankPolys = () => {
  if(r14Fixed)return r14Fixed;
  const parked=new Set((anim.parkedCars||[]).map(p=>p.h)),hs=[...(anim.obst||[]),...(anim.ruins||[])].filter(h=>!parked.has(h));
  const ps=hs.map(h=>r14Slab(h.group,-0.1,2.0)).filter(p=>p.length);
  if(hs.every(h=>(h.p??0)>0.995))r14Fixed=ps;
  return ps;
};
// Separate spawn-only geometry. Use the reviewer height band for vehicles; retain
// the existing movement rules so low decorative debris does not rewrite the traffic layout.
let r16SpawnFixed=null;
const r16SpawnSolids=()=>{
  const parked=new Set((anim.parkedCars||[]).map(p=>p.h));
  const hs=[...(anim.obst||[]),...(anim.ruins||[]),...(anim.spawnDebris||[])].filter(h=>!parked.has(h));
  let ps=r16SpawnFixed;
  if(!ps){ ps=hs.map(h=>r14Slab(h.group,-0.1,2.6)).filter(p=>p.length); if(hs.every(h=>(h.p??0)>0.995))r16SpawnFixed=ps; }
  const dynamic=[];
  if(anim.monsterH){const p=r14Slab(anim.monsterH.group,-0.1,2.6,[anim.beam,anim.mouth,anim.roar,...(anim.rings||[])]);if(p.length)dynamic.push(p);}
  if(anim.truck&&anim.truck.h.group.visible){const g=anim.truck.h.group;dynamic.push(r14Rect(g.position.x,g.position.z,g.rotation.y,1.4,-3.45,3.25));}
  return ps.concat(dynamic);
};
const r14TankObstacles = () => {
  const a=r14FixedTankPolys().slice();
  if(anim.monsterH){const p=r14Slab(anim.monsterH.group,-0.1,2.0,[anim.beam,anim.roar,...(anim.rings||[])]);if(p.length)a.push(p);}
  if(anim.truck&&anim.truck.h.group.visible){const g=anim.truck.h.group;a.push(r14Rect(g.position.x,g.position.z,g.rotation.y,1.4,-3.45,3.25));}
  return a;
};
const r14TryTankRevive = (r,tt,solids) => {
  if(!r.dead || tt<r.dead.clearAt)return false;
  r14RemoveShadow(r);
  if(tt<(r.dead.retryAt??-Infinity))return false;
  r.dead.retryAt=tt+0.25;
  const others=solids.concat(r16SpawnSolids(),r14TankSolids(r)), traffic=r14LiveCars().map(r14CarCurrent);
  const Z=r.zone;
  for(let attempt=0;attempt<64;attempt++){
    const x=Z[0]+r.rng()*(Z[1]-Z[0]),z=Z[2]+r.rng()*(Z[3]-Z[2]),yaw=r.rng()*2*Math.PI;
    if(Math.hypot(x-r.dead.x,z-r.dead.z)<0.5)continue;
    const p=r14TankPoly(r,x,z,yaw);if(r14PolyHit(p)||!r14Free(p,others)||!r14Free(r14TankBodyPoly(r,x,z,yaw),traffic))continue;
    // Require at least one safe nearby pose and swept path, not just a safe isolated spawn.
    let exit=null;
    for(const [dx,dz] of [[0.75,0],[-0.75,0],[0,0.75],[0,-0.75]]){
      const xx=x+dx,zz=z+dz;if(xx<Z[0]||xx>Z[1]||zz<Z[2]||zz>Z[3])continue;
      const y=tkWrap(Math.atan2(-dx,-dz)),delta=tkWrap(y-yaw),steps=Math.max(1,Math.ceil(Math.abs(delta)/(Math.PI/36)));
      const fullPts=[],bodyPts=[];
      for(let j=0;j<=steps;j++){const a=yaw+delta*j/steps;fullPts.push(...r14TankPoly(r,x,z,a));bodyPts.push(...r14TankBodyPoly(r,x,z,a));}
      fullPts.push(...r14TankPoly(r,xx,zz,y));bodyPts.push(...r14TankBodyPoly(r,xx,zz,y));
      const full=hull2(fullPts),body=hull2(bodyPts);
      if(r14Free(full,others)&&r14Free(body,traffic)&&!r14PolyHit(full)){exit=[xx,zz];break;}
    }if(!exit)continue;
    r.x=x;r.z=z;r.yaw=yaw;r.tx=x;r.tz=z;r.state='wait';r.wait=3.5+2*r.rng();r.moveT=0;r.flashT=-9;r.reviveExit=exit;r.dead=null;r.h.group.visible=true;r14SetTank(r);
    const m=anim.loopShells.find(m=>m.ti===anim.tankRig.indexOf(r));if(m)m.nextT=tt+m.period*(0.85+0.3*jhash(m.ti*91+m.n+1,7));
    return true;
  }return false;
};
const r14CarPose = (c,x,z) => {
  const east=c.v>0,dir=Math.sign(c.v),slope=(r14BypassZ(east,x+0.3)-r14BypassZ(east,x-0.3))/0.6;
  return [x,z,Math.atan2(dir,dir*slope)];
};
const r14TryCarSpawn = (c,entry,obstacles) => {
  const east=c.v>0,z0=r14BypassZ(east,entry),yaw=Math.sign(c.v)*Math.PI/2;
  for(const z of [z0]){ // never spawn into an opposing lane
    const p=r14CarPoly(entry,z,yaw);if(r14PolyHit(p)||!r14Free(p,obstacles))continue;
    c.waiting=false;c.dead=null;c.route=null;c.routeT=-9;c.h.group.visible=true;r14SetCar(c,entry,z,yaw);return true;
  }return false;
};
// R16: the normal wrap entry is not a fallback for a burned actor.
const r15ReviveCar=(c,obstacles,tt)=>{
  if(tt<(c.dead.retryAt??-Infinity))return false;
  c.dead.retryAt=tt+0.25;
  const spawnObstacles=obstacles.concat(r16SpawnSolids());
  const east=c.v>0,dir=Math.sign(c.v),z=east?LANE_E:LANE_W,yaw=dir*Math.PI/2;
  c.reviveN=(c.reviveN||0)+1;
  const rng=P2.rng(18000+anim.cars.indexOf(c)*10007+c.reviveN*97);
  for(let k=0;k<64;k++){
    const x=-46+rng()*92;
    if(x>=R14_BYPASS_LO-4&&x<=R14_BYPASS_HI+4)continue;
    if(Math.hypot(x-c.dead.x,z-c.dead.z)<2)continue;
    if(r14LiveCars().some(o=>o!==c&&Math.sign(o.v)===dir&&Math.abs((o.x??o.x0)-x)<R14_FOLLOW_GAP))continue;
    const p=r14CarPoly(x,z,yaw),next=r14CarPoly(x+dir*0.75,z,yaw),sweep=hull2(p.concat(next));
    if(r14PolyHit(sweep)||!r14Free(sweep,spawnObstacles))continue;
    c.waiting=false;c.dead=null;c.route=null;c.routeT=-9;c.h.group.visible=true;r14SetCar(c,x,z,yaw);return true;
  }return false;
};
// Parked cars share off-road parking strips. A parallel car stays completely
// outside z=9..17, and cannot block any tank's full all-yaw zone envelope.
const R16_PARK_BANDS=[[-32,32,5.4,7.6],[-23,-11,-6.5,-3.5]];
const r16ReviveParked=(p,tt)=>{
  if(tt<(p.dead.retryAt??-Infinity))return false;
  p.dead.retryAt=tt+0.25;p.reviveN=(p.reviveN||0)+1;
  const rng=P2.rng(26000+anim.parkedCars.indexOf(p)*10007+p.reviveN*97);
  const zones=anim.tankRig.map(r=>{const b=tankEnvelope(r.zone);return [[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]];});
  const obstacles=r16SpawnSolids().concat(r14VehiclePolys(p),zones);
  for(let k=0;k<64;k++){
    const band=R16_PARK_BANDS[Math.floor(rng()*R16_PARK_BANDS.length)];
    const x=band[0]+rng()*(band[1]-band[0]),z=band[2]+rng()*(band[3]-band[2]),yaw=rng()<0.5?Math.PI/2:-Math.PI/2;
    if(Math.hypot(x-p.dead.x,z-p.dead.z)<2)continue;
    const poly=r14CarPoly(x,z,yaw),b=r14Bounds(poly);
    if(b.z1>8.5||b.z0< -27||r14PolyHit(poly)||!r14Free(poly,obstacles))continue;
    const g=p.h.group;g.position.x=x;g.position.z=z;g.rotation.y=yaw;g.updateWorldMatrix(true,true);p.poly=null;p.dead=null;g.visible=true;return true;
  }return false;
};
const r14UpdateVehicles = (tt,dt) => {
  r14InitTraffic();
  // First resolve the new fire at *existing* poses, before anyone can move out of it.
  for(const r of anim.tankRig)if(r.dead){if(r.dead.shadow)r.dead.shadow.visible=tt<r.dead.clearAt;}else if(r14PolyHit(r14ContactPoly(r,r14TankPoly(r))))r14Burn(r,tt);
  for(const c of r14LiveCars())if(r14PolyHit(r14ContactPoly(c,r14CarCurrent(c))))r14Burn(c,tt);
  for(const p of [...(anim.parkedCars||[]),...(anim.staticPeople||[])]){
    if(p.dead){if(p.dead.shadow)p.dead.shadow.visible=tt<p.dead.clearAt;}
    else if(p.kind==='parked'?r14PolyHit(r14ContactPoly(p,r14ParkedPoly(p))):(r14PointHit(p.h.group.position.x,p.h.group.position.z,0,0.8,0.45)||(R14_HAZ.active&&r14PolyHit(worldHull(p.h.group)))))r14Burn(p,tt);
  }
  const fixed=r14TankObstacles();
  // Tanks cannot advance into a stopped car. Their convex swept hull includes the aimed turret/barrel.
  for(const r of anim.tankRig){
    if(r.dead){r14TryTankRevive(r,tt,fixed);continue;}
    const old=[r.x,r.z,r.yaw],p0=r14TankPoly(r),fire0=r14ContactPoly(r,p0);roamStep(r,dt);
    const p1=r14TankPoly(r),sweep=hull2(p0.concat(p1));
    const bodySweep=hull2(r14TankBodyPoly(r,...old).concat(r14TankBodyPoly(r)));
    // A stationary pose must not reset its wait clock every frame. Only reject attempted motion.
    const moved=Math.hypot(r.x-old[0],r.z-old[1])>1e-9||Math.abs(tkWrap(r.yaw-old[2]))>1e-9;
    if(moved&&(!r14Free(sweep,fixed.concat(r14TankSolids(r)))||!r14Free(bodySweep,r14LiveCars().map(r14CarCurrent)))){[r.x,r.z,r.yaw]=old;r.tx=r.x;r.tz=r.z;r.state='wait';r.wait=3.5+2*r.rng();r.moveT=0;r.reviveExit=null;}
    r14SetTank(r);if(R14_HAZ.active&&r14PolyHit(hull2(fire0.concat(r14ContactPoly(r,r14TankPoly(r))))))r14Burn(r,tt);
  }
  for(const p of [...(anim.parkedCars||[]),...(anim.staticPeople||[])])if(p.dead&&tt>=p.dead.clearAt){
    r14RemoveShadow(p);const g=p.h.group;
    if(p.kind==='parked'){r16ReviveParked(p,tt);continue;}
    const safe=!r14PointHit(g.position.x,g.position.z,0,0.8,0.45);
    if(safe){p.dead=null;g.visible=true;}
  }
  // No global batching; only the local parked-car bypass may require yielding.
  const cars=anim.cars.slice().sort((a,b)=>Math.sign(a.v)===Math.sign(b.v)?Math.sign(a.v)*((b.x??b.x0)-(a.x??a.x0)):b.v-a.v);
  for(const c of cars){
    const east=c.v>0,entry=east?-50:50,others=r14VehiclePolys(c);
    if(c.dead){if(tt<c.dead.clearAt){if(c.dead.shadow)c.dead.shadow.visible=true;continue;}r14RemoveShadow(c);if(!r15ReviveCar(c,others.concat(fixed),tt))continue;}
    if(c.x===undefined&&!c.dead&&!c.waiting){
      const pose=r14CarPose(c,c.x0,r14BypassZ(east,c.x0));
      if(r14Free(r14CarPoly(...pose),others)&&!r14PolyHit(r14CarPoly(...pose))){r14SetCar(c,...pose);}
      else {c.waiting=true;c.h.group.visible=false;}
    }
    if(c.waiting){if(r14LiveCars().some(o=>o!==c&&Math.sign(o.v)===Math.sign(c.v)&&Math.abs((o.x??o.x0)-entry)<R14_FOLLOW_GAP))continue;if(!r14TryCarSpawn(c,entry,others))continue;}
    const x=c.x+c.v*dt;
    if(r14LiveCars().some(o=>o!==c&&Math.sign(o.v)===Math.sign(c.v)&&Math.sign(c.v)*((o.x??o.x0)-c.x)>0&&Math.sign(c.v)*((o.x??o.x0)-x)<R14_FOLLOW_GAP))continue;
    if(x>50||x< -50){c.waiting=true;c.h.group.visible=false;c.route=null;r14TryCarSpawn(c,entry,others);continue;}
    if(dt<=0||r14Yield(c,x))continue;
    const old=r14CarCurrent(c),fire0=r14ContactPoly(c,old),zTarget=r14BypassZ(east,x);
    const z=Math.max(ROAD_LO,Math.min(ROAD_HI,zTarget)),yaw=Math.atan2(x-c.x,z-c.z),p=r14CarPoly(x,z,yaw),sweep=hull2(old.concat(p));
    if(!r14Free(sweep,others))continue; // includes same-direction following distance and live tank moves
    r14SetCar(c,x,z,yaw);if(R14_HAZ.active&&r14PolyHit(hull2(fire0.concat(r14ContactPoly(c,p)))))r14Burn(c,tt);
  }
  for(const v of r14Vehicles())if(v.burnSlot!==undefined)r14Smoke(v.burnSlot,v.dead&&tt<v.dead.clearAt?v.dead:null,tt);
};
anim.runners = null;
{
  const shp = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const headPts = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; headPts.push([Math.cos(a) * 0.17, 1.30 + Math.sin(a) * 0.17]); }
  const bodyPts = [[-0.10, 0.72], [-0.34, 0], [-0.20, 0], [-0.02, 0.48], [0.16, 0], [0.30, 0], [0.10, 0.72], [0.13, 1.02], [0.44, 1.34], [0.36, 1.42], [0.08, 1.16], [-0.08, 1.16], [-0.36, 1.42], [-0.44, 1.34], [-0.13, 1.02]];   // arms thrown up, legs apart: one outline
  const N = RUN_N, im = new THREE.InstancedMesh(new THREE.ShapeGeometry([shp(bodyPts), shp(headPts)]), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), N + 1); // each identity owns its live OR black instance
  im.frustumCulled = false; im.visible = false; im.castShadow = false; im.receiveShadow = false; H.scene.add(im);
  const COL_RUN = new THREE.Color('#8c7350'), COL_CHAR = new THREE.Color('#1d1914');
  for (let i = 0; i <= N; i++) im.setColorAt(i, COL_RUN);
  anim.runners = { COL_RUN, COL_CHAR, corp: [], slots: Array(RUN_CORP).fill(false), lastBurn: -9, resp: 0, fires: [], carPolys: [], carInfo: [], tkPolys: [], im, N, ag: [], obs: null, mon: null, monT: -9, acc: 0, started: false, ph: Array.from({ length: N }, (_, i) => (i * 2.399) % 6.283), sc: Array.from({ length: N }, (_, i) => 0.88 + 0.12 * ((i * 0.618) % 1)) };
}
const _ro = [0, 0, 0];
const runnerNear = (R, x, z) => { let m = 1e9; for (const o of R.obs) { polyNear(o.poly, x, z, _ro); if (_ro[0] < m) m = _ro[0]; } if (R.mon) { polyNear(R.mon, x, z, _ro); if (_ro[0] < m) m = _ro[0]; } return m; };
const runnerStatics = (R) => { const L = R.obs.slice(); if (R.mon) L.push({ poly: R.mon }); if (R.truckPoly) L.push({ poly: R.truckPoly }); for (const q of R.tkPolys) L.push({ poly: q }); for (const p of anim.parkedCars || []) if (!p.dead && p.h.group.visible) L.push({ poly: r14ParkedPoly(p) }); return L; };
const runnerSolids = (R) => { const L = runnerStatics(R); R.carPolys.forEach((q, i) => L.push({ poly: q, k: 2.2, inf: 5.5, ci: R.carInfo[i] })); return L; };   // steering also dodges the five driving cars (round 11), each as its body plus a 3.4 lead in its direction of travel
const runnerFree = (R, x, z, margin) => { for (const o of runnerStatics(R)) { polyNear(o.poly, x, z, _ro); if (_ro[0] < margin) return false; } return true; };
const runnerGoal = (R, a, strict=false) => {   // strict on new spawns: only accept a clear route
  let fb = null;
  for (let k = 0; k < 40; k++) {
    const inV = a.rng() < RUN_P, gx = inV ? RUN_VIEW.x0 + a.rng() * (RUN_VIEW.x1 - RUN_VIEW.x0) : RUN_B.x0 + 1 + a.rng() * (RUN_B.x1 - RUN_B.x0 - 2), gz = inV ? RUN_VIEW.z0 + a.rng() * (RUN_VIEW.z1 - RUN_VIEW.z0) : RUN_B.z0 + 1 + a.rng() * (RUN_B.z1 - RUN_B.z0 - 2), L = Math.hypot(gx - a.x, gz - a.z);
    if (L < 10 || !runnerFree(R, gx, gz, RUN_M + 1.5)) continue;
    if (!fb) fb = [gx, gz];
    let clear = true; for (let d = 1.5; d < L && clear; d += 1.5) clear = runnerFree(R, a.x + (gx - a.x) * d / L, a.z + (gz - a.z) * d / L, RUN_M * 0.9);
    if (clear) { a.gx = gx; a.gz = gz; return true; }
  }
  if (!strict && fb) { a.gx = fb[0]; a.gz = fb[1]; } return false;
};
const runnerNew = (R, i, first, previous=null) => {   // safe random replacement, never at the death point
  const a = { rng: P2.rng(4300 + i + 97 * R.resp), x: 0, z: 0, hx: 1, hz: 0, v: RUN_V0 + RUN_VR * ((i * 0.37 + R.resp * 0.21) % 1), gx: 0, gz: 0, px: 0, pz: 0, pt: 0, born: first ? -9 : R.t }, rr = first ? R.rr : a.rng;
  let found = false;
  for (let k = 0; k < 80; k++) {
    const inV = rr() < RUN_P; a.x = inV ? RUN_VIEW.x0 + rr() * (RUN_VIEW.x1 - RUN_VIEW.x0) : RUN_B.x0 + 2 + rr() * (RUN_B.x1 - RUN_B.x0 - 4); a.z = inV ? RUN_VIEW.z0 + rr() * (RUN_VIEW.z1 - RUN_VIEW.z0) : RUN_B.z0 + 2 + rr() * (RUN_B.z1 - RUN_B.z0 - 4);
    if (previous&&Math.hypot(a.x-previous.x,a.z-previous.z)<2)continue;
    if (!runnerFree(R, a.x, a.z, RUN_M + 0.5)) continue;
    let ok = !r14PointHit(a.x, a.z, 0, 2.0, 1.5); for (const q of R.carPolys) { polyNear(q, a.x, a.z, _ro); if (_ro[0] < RUN_M + 2.5) ok = false; }
    if (ok) { found = true; break; }
  }
  if (!found) return null; // do not spawn in the last rejected sample; retry later
  const ang = rr() * 6.283; a.hx = Math.cos(ang); a.hz = Math.sin(ang); a.px = a.x; a.pz = a.z; a.gx = a.x; a.gz = a.z; if(!runnerGoal(R,a,true))return null; return a;
};
const runnerInit = (R) => {
  R.ag = []; R.rr = P2.rng(4201); R.resp = 0; R.t = 0; R.acc = 0; R.jumperDead = null; R.skipJump = -1;
  for (let i = 0; i < R.N; i++) R.ag.push(runnerNew(R, i, true));
  for (let i = 0; i <= R.N; i++) { R.im.setMatrixAt(i, _rm0); R.im.setColorAt(i, R.COL_RUN); }
  for (const b of anim.burnAt || []) { b.ramp = 0; b.object.rotation.x = Math.PI; }
};
const runnerStep = (R, dt) => {   // one fixed sim step: steer toward the goal, bend away from solids (and slide along them), then hard-project out of the keep-out margin
  const solids = runnerSolids(R);
  for (const a of R.ag) {
    if (!a || a.dead) continue;
    let dx = a.gx - a.x, dz = a.gz - a.z; const dl = Math.hypot(dx, dz); if (dl < 1.2) { runnerGoal(R, a); dx = a.gx - a.x; dz = a.gz - a.z; }
    const dn = Math.hypot(dx, dz) || 1; dx /= dn; dz /= dn;
    let sx = 0, sz = 0;
    for (const o of solids) {
      polyNear(o.poly, a.x, a.z, _ro); const dd = _ro[0] - RUN_M, inf = o.inf || RUN_INF; if (dd >= inf) continue;
      const w = (1 - Math.max(dd, 0) / inf) ** 2 * (o.k || 1);
      if (o.ci) { const px = -o.ci[3], pz = o.ci[2], sg = ((a.x - o.ci[0]) * px + (a.z - o.ci[1]) * pz) >= 0 ? 1 : -1; sx += px * sg * w * 1.2; sz += pz * sg * w * 1.2; continue; }   /* a driving car: always step SIDEWAYS off its line (it is much faster than a runner, so fleeing ahead of it never works) */
      let tx = -_ro[2], tz = _ro[1]; if (tx * dx + tz * dz < 0) { tx = -tx; tz = -tz; }
      sx += (_ro[1] + 1.4 * tx) * w; sz += (_ro[2] + 1.4 * tz) * w;
    }
    let ux = dx + 2.2 * sx, uz = dz + 2.2 * sz; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    let da = Math.atan2(uz, ux) - Math.atan2(a.hz, a.hx); da = Math.atan2(Math.sin(da), Math.cos(da));
    const turn = Math.max(-6 * dt, Math.min(6 * dt, da)), ca = Math.cos(turn), sa = Math.sin(turn); let nhx = a.hx * ca - a.hz * sa, nhz = a.hx * sa + a.hz * ca; const nl = Math.hypot(nhx, nhz) || 1; a.hx = nhx / nl; a.hz = nhz / nl;
    a.x += a.hx * a.v * dt; a.z += a.hz * a.v * dt;
    for (let it = 0; it < 3; it++) for (const o of solids) { polyNear(o.poly, a.x, a.z, _ro); if (_ro[0] < RUN_M) { const k = Math.min(RUN_M - _ro[0], 0.1); a.x += _ro[1] * k; a.z += _ro[2] * k; } }   // pushed out at most 6 units/s, so a solid that suddenly moves (the monster) shoves them smoothly, never teleports them
    a.x = Math.max(RUN_B.x0 + 0.4, Math.min(RUN_B.x1 - 0.4, a.x)); a.z = Math.max(RUN_B.z0 + 0.4, Math.min(RUN_B.z1 - 0.4, a.z));   // 0.4 in from the edge: the rendered weave (+-0.28) stays inside too
    a.pt += dt; if (a.pt > 1.4) { if (Math.hypot(a.x - a.px, a.z - a.pz) < 1.5) { runnerGoal(R, a); a.hx = -a.hx * 0.3 + dx * 0.7; a.hz = -a.hz * 0.3 + dz * 0.7; } a.px = a.x; a.pz = a.z; a.pt = 0; }   // not getting anywhere (a pocket between solids): pick a new goal
  }
  R.t += dt;
};
const _rc = new THREE.Color(), _rm0 = new THREE.Matrix4().makeScale(0, 0, 0), _rX = new THREE.Vector3(1, 0, 0), _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _rq2 = new THREE.Quaternion(), _rv = new THREE.Vector3(), _rsc = new THREE.Vector3(), _rY = new THREE.Vector3(0, 1, 0), _rZ = new THREE.Vector3(0, 0, 1);
// the jumper: every ~7 s one of three tall towers (front faces: burning tower (-24,-18), right tower (36,-4), left tower (-36,-6)) drops a figure from a window
const JUMP_B = [{ x: -24, z: -18, h: 15, yaw: 0.2 }, { x: 36, z: -4, h: 14.56, yaw: 0 }, { x: -36, z: -6, h: 13.44, yaw: 0 }];
const jhash = (k, m) => { const v = Math.sin(k * 127.1 + m * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------- projectiles: missiles and tank shells that fly at the monster and explode ----------
// First-surface rule (MAX, 2026-12-18): every face of the monster is a receptor. A shot stops at the
// FIRST surface along its path and explodes there - it never crosses the body to hit the far side.
// Round-2 fix (Claude A / GPT R02): the old fixed bodyBox missed the real silhouette (a missile sank
// ~1.1 in before bursting, shells burst 5-6.5 short in mid-air). Now raycast the monster's ACTUAL
// meshes, computed AT LAUNCH (at build time the monster is still folded flat). Beam/roar/rings are
// not solid. meshHit returns the TRUE surface point; the driver keeps the boom there (0.25 proud)
// and stops the projectile MODEL short by its tip length (GPT R02-2: the tip, not the origin, is
// what must touch the surface - missile tip 2.9*0.8=2.32, shell tip 1.25*0.85=1.06).
const _ray = new THREE.Raycaster(); let _solids = null;
const meshHit = (from, aim, fallback = true) => {
  if (!_solids) { const skip = new Set([anim.beam, anim.mouth, anim.roar, ...(anim.rings || [])]); _solids = [];
    const walk = (o) => { if (skip.has(o)) return; if (o.isMesh) _solids.push(o); o.children.forEach(walk); }; walk(monster); }
  const dir = aim.clone().sub(from).normalize(); monster.updateWorldMatrix(true, true); _ray.set(from, dir);
  const h = _ray.intersectObjects(_solids, false)[0];
  return h ? h.point.clone() : fallback ? aim.clone() : null;
};
const makeExplosion = (s = 1, seed = 500) => {
  const g = new THREE.Group();
  const star = (r, col, sd) => { const pts = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, rr = i % 2 ? r * 0.45 : r; pts.push([Math.cos(a) * rr, Math.sin(a) * rr + r]); } return P3.makeCard(pts, { ...cardOpts(), seed: sd, paint: (P) => { P.fill(col); P.innerShade(P2.shade(col, -0.35), { alpha: 0.35, blurPx: 4 }); }, glowColor: '#ffc45a', glow: 2 }); };
  g.add(star(1.6 * s, '#e8641e', seed)); const inner = star(1.05 * s, '#ffd94d', seed + 2); inner.position.z = 0.15; g.add(inner);
  const cross = star(1.6 * s, '#e8641e', seed + 4); cross.rotation.y = Math.PI / 2; g.add(cross);
  const smoke = P3.makeCard(P2.shape.mound(P2.rng(seed + 10), { w: 2.7 * s, h: 1.5 * s, lobes: 7, depth: 0.2 }), { ...cardOpts(), seed: seed + 11, paint: (P) => { P.fill('#6a6258'); P.innerShade('#33302a', { alpha: 0.4, blurPx: 5 }); } });
  smoke.position.y = 1.1 * s; g.add(smoke);
  g.visible = false; H.scene.add(g); return g;
};
const aimAt = (g, from, to) => { const d = to.clone().sub(from), L = d.length(); g.rotation.set(0, Math.atan2(-d.z, d.x), Math.asin(d.y / L)); };
{
  const mkMissile = (jetIdx, to, shots, seed) => {
    const g = new THREE.Group();
    const body = P3.makeCard([[-2.6, -0.3], [1.9, -0.3], [2.9, 0], [1.9, 0.3], [-2.6, 0.3], [-3.1, 0.62], [-3.3, 0], [-3.1, -0.62]], { ...cardOpts(), seed, paint: (P) => { P.fill('#e8e2d2'); P.draw(() => { const { box, g: gg } = P; gg.fillStyle = '#e8641e'; gg.beginPath(); gg.moveTo(box.x0 + box.w * 0.78, box.y0); gg.lineTo(box.x1, (box.y0 + box.y1) / 2); gg.lineTo(box.x0 + box.w * 0.78, box.y1); gg.closePath(); gg.fill(); }); P.innerShade('#8a7c5c', { alpha: 0.3, blurPx: 3 }); } });
    g.add(body);
    const trail = P3.makeCard(P2.shape.mound(P2.rng(seed + 20), { w: 7.5, h: 1.15, lobes: 9, depth: 0.3 }), { ...cardOpts(), seed: seed + 21, paint: (P) => { P.gradient('rgba(238,232,216,0.95)', 'rgba(238,232,216,0.55)', 0.1); P.innerShade('rgba(120,110,90,0.4)', { alpha: 0.3, blurPx: 5 }); } });
    trail.position.set(-6.6, -0.55, -0.06); g.add(trail);
    const target = new THREE.Vector3(...to);
    const start = new THREE.Vector3(0, 26, 0);
    g.scale.setScalar(0.8);   // MAX: missiles slightly too big
    g.position.copy(start); H.scene.add(g);
    const boom = makeExplosion(1.8, seed + 40); boom.position.copy(target);
    anim.missiles.push({ g, start, aim: target, to: target.clone(), shots, boom, jet: jetIdx, cur: -1, tip: 2.32 });   // tip: nose at local +2.9, scale 0.8
  };
  mkMissile(0, [-4.0, 17.5, -6.9], [{ t0: 5.3, fly: 1.2, boom: 0.65 }], 301);
  mkMissile(1, [2.2, 21.5, -0.5], [{ t0: 6.5, fly: 1.2, boom: 0.65 }], 331);
  mkMissile(0, [-3.5, 13, 0.6], [{ t0: 7.4, fly: 1.1, boom: 0.65 }], 361);
    // tank shells (round 13, MAX): bright tracers, but now each tank fires on its OWN repeating timer, all
  // cycle long, from wherever it currently roams - the launch point is the live barrel tip and the hit is
  // raycast at launch (first surface, tip compensation) exactly like the missiles. Periods 5.4-6.6 s per
  // tank, jittered x0.85-1.15, staggered first shots at 5.0-10.2 s: slower than the old 5-9 s volley
  // burst, but the fire never stops, moving or not.
  anim.loopShells = [];
  const SHELL_AIM = [[-2.5, 3, 1.2], [-1, 3.8, 1.5], [1.6, 3.5, 1.4], [-3, 8, -2], [3.5, 10, -6.6]];   // per tank A-E: the monster point each gun is laid on (the old volley's aim points)
  const SHELL_PERIOD = [6.2, 5.4, 5.9, 6.6, 5.7];
  const mkLoopShell = (ti, seed) => {
    const g = new THREE.Group();
    const s = P3.makeCard([[0, -0.16], [0.95, -0.1], [1.25, 0], [0.95, 0.1], [0, 0.16]], { ...cardOpts(), seed, paint: (P) => { P.fill('#ffe9a8'); P.innerShade('#e8641e', { alpha: 0.4, blurPx: 2 }); }, glowColor: '#ffc45a', glow: 2.6 });
    g.add(s);
    g.scale.setScalar(0.85); g.visible = false; H.scene.add(g);
    const boom = makeExplosion(0.6, seed + 40);
    anim.loopShells.push({ g, boom, aim: new THREE.Vector3(...SHELL_AIM[ti]), ti, period: SHELL_PERIOD[ti], nextT: 5.0 + ti * 1.3, state: 0, t: 0, n: 0, fly: 0.5, boomT: 0.35, from: new THREE.Vector3(), to: new THREE.Vector3() });
  };
  for (let ti = 0; ti < 5; ti++) mkLoopShell(ti, 601 + ti * 10);
}

// ---------- fighter jets circling overhead ----------
{
  const jetPaint = (P) => { P.fill('#646b73'); P.marks('stripe', { color: 'rgba(34,38,44,0.55)', alpha: 0.45, size: 0.08 }); P.innerShade('#26292e', { alpha: 0.4, blurPx: 3 }); };
  const mkJet = (seed) => {
    const g = new THREE.Group();
    const top = P3.makeCard([[-3.3, -0.35], [-2.9, -1.1], [-2.2, -1.15], [-1.2, -0.5], [-0.9, -2.3], [0.1, -2.3], [0.75, -0.45], [2.6, -0.28], [3.6, 0], [2.6, 0.28], [0.75, 0.45], [0.1, 2.3], [-0.9, 2.3], [-1.2, 0.5], [-2.2, 1.15], [-2.9, 1.1], [-3.3, 0.35], [-3.0, 0]], { ...cardOpts(), seed, paint: jetPaint });
    top.rotation.x = Math.PI / 2; g.add(top);
    const side = P3.makeCard([[-3.2, 0], [-3.0, 0.9], [-2.2, 0.95], [-1.6, 0.35], [2.8, 0.28], [3.6, 0], [2.8, -0.3], [-2.6, -0.32]], { ...cardOpts(), seed: seed + 2, paint: jetPaint });
    g.add(side);
    g.scale.setScalar(0.78); H.scene.add(g); return g;   // MAX: jets were too big
  };
  anim.jets = [
    { g: mkJet(701), r: 25, h: 24, speed: 0.22, dir: 1, phase: 0 },
    { g: mkJet(721), r: 29, h: 27, speed: 0.16, dir: -1, phase: 2.5 },
  ];
}

// ---------- round 9 (MAX, audience idea): two paper helicopters hover round the monster, each carrying a searchlight that sweeps over it ----------
anim.helis = [];
{
  const heliPaint = (P) => { P.fill('#5a6136'); P.marks('stripe', { color: 'rgba(30,34,18,0.5)', alpha: 0.4, size: 0.08 }); P.innerShade('#2b3018', { alpha: 0.4, blurPx: 3 }); };
  const darkPaint = (P) => { P.fill('#262a2f'); };
  const card = (pts, seed, paint) => P3.makeCard(pts, { ...cardOpts(), seed, paint });
  const mkHeli = (seed) => {
    const g = new THREE.Group();
    // side view (nose +x): cabin bubble, tail boom, tail fin; plan view: cabin oval + thin boom; one skid card; main rotor = one long spinning blade card; tail rotor = one small blade
    g.add(card([[2.1, -0.1], [1.9, -0.65], [1.0, -0.8], [-0.8, -0.8], [-1.2, -0.3], [-3.6, 0.0], [-3.9, 0.0], [-4.2, 0.95], [-3.8, 0.95], [-3.4, 0.25], [-1.2, 0.35], [-0.9, 0.9], [0.4, 1.05], [1.6, 0.8], [2.1, 0.3]], seed, heliPaint));
    const plan = card([[2.0, 0], [1.5, 0.7], [0.2, 0.85], [-1.0, 0.6], [-1.3, 0.15], [-3.9, 0.12], [-3.9, -0.12], [-1.3, -0.15], [-1.0, -0.6], [0.2, -0.85], [1.5, -0.7]], seed + 1, heliPaint); plan.rotation.x = Math.PI / 2; plan.position.y = 0.1; g.add(plan);
    const skid = card([[-1.6, -1.05], [1.4, -1.05], [1.85, -0.88], [1.4, -0.95], [0.8, -0.95], [0.8, -0.75], [0.6, -0.75], [0.6, -0.95], [-0.9, -0.95], [-0.9, -0.75], [-1.1, -0.75], [-1.1, -0.95], [-1.55, -0.95]], seed + 2, darkPaint); skid.position.z = 0.05; g.add(skid);
    const rotor = new THREE.Group(); rotor.position.set(0.1, 1.45, 0);
    { const bl = card([[-3.3, -0.14], [3.3, -0.14], [3.3, 0.14], [-3.3, 0.14]], seed + 3, darkPaint); bl.rotation.x = Math.PI / 2; rotor.add(bl); }   // one long blade card: spinning fast it reads as the rotor, and costs half the draws of a crossed pair
    g.add(rotor);
    const tail = card([[-0.55, -0.07], [0.55, -0.07], [0.55, 0.07], [-0.55, 0.07]], seed + 6, darkPaint); tail.position.set(-4.0, 0.7, 0.14); g.add(tail);
    g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });   // 28 units up: a shadow pass for them costs draws and shows nothing
    g.scale.setScalar(1.0); H.scene.add(g);
    return { g, rotor, tail, lamp: new THREE.Vector3(1.9, -0.75, 0) };
  };
  // each helicopter shares an orbit rate with one jet and sits 3 rad (about 170 deg) behind/ahead of it, so it NEVER meets that jet; against the other jet the heights differ by >= 2.5 (helicopter A 28.4 vs jets 24 and 27; B 22.2, whose rotor disc tops out near 24.3 even at its bob peak, under the banked 27 jet's lowest wing tip at about 25.4 (R9-01: measured by surface sampling))
  anim.helis.push(Object.assign(mkHeli(1101), { r: 30.5, h: 28.4, speed: 0.16, dir: -1, phase: 5.5, aimW: 0.55, aimPh: 0.0 }));
  anim.helis.push(Object.assign(mkHeli(1121), { r: 26.6, h: 22.2, speed: 0.22, dir: 1, phase: 3.1, aimW: -0.47, aimPh: 2.2 }));
  for (const hl of anim.helis) hl.g.visible = false;
}

// ---------- searchlights: beams from rooftops and the street, aimed at the monster ----------
anim.searchlights = [];
{
  const beamOf = (from, to, seed) => {
    const g = new THREE.Group();
    const S = new THREE.Vector3(...from), T = new THREE.Vector3(...to), L = S.distanceTo(T);
    const mk = (wid, sd) => P3.makeCard([[0, -0.35], [L * 0.96, -wid], [L, 0], [L * 0.96, wid], [0, 0.35]], { ...cardOpts(), seed: sd, paint: (P) => { P.gradient('rgba(232,240,255,0.5)', 'rgba(232,240,255,0.05)', 0.06); } });
    g.add(mk(1.7, seed));
    const hw = new THREE.Group(); hw.rotation.x = Math.PI / 2; hw.add(mk(1.7, seed + 1)); g.add(hw);
    const dot = P3.makeCard(P2.shape.mound(P2.rng(seed + 5), { w: 1.15, h: 1.15, lobes: 8, depth: 0.4 }), { ...cardOpts(), seed: seed + 6, paint: (P) => { P.fill('#eef4ff'); }, glowColor: '#dfeaff', glow: 3 });
    dot.position.set(0, -0.6, 0); g.add(dot);
    // translucent additive beams (Claude's prototype): no longer solid white swords, and the warm
    // H.lamp at each source is gone, so the light count drops and nothing fights the cold white
    g.traverse((o) => { if (o.isMesh && o !== dot) { o.castShadow = false; for (const m of o.material) Object.assign(m, { transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending }); } });
    g.position.copy(S); aimAt(g, S, T); H.scene.add(g);
    anim.searchlights.push({ g, y: g.rotation.y, z: g.rotation.z, ph: seed * 0.37, L });
  };
  beamOf([-32, 16.4, -22], [0, 13.5, -3], 901);
  beamOf([38, 17.5, -24], [0, 15, -3], 921);
  beamOf([27, 15.2, -19], [0, 12.5, -3], 941);
  // round 9 (MAX correction): the three building beams above are untouched; the helicopters carry two NEW, separate beams (built the same way, driven in the helicopter block below, never in anim.searchlights)
  { const n0 = anim.searchlights.length; beamOf([0, 25, -30], [0, 13, -3], 961); beamOf([0, 25, -30], [0, 13, -3], 981); anim.searchlights.splice(n0, 2).forEach((b, i) => { b.g.visible = false; anim.helis[i].beam = b; }); }
}

// ---------- extra rubble (review notes: fewer empty spots) ----------
{
  const shardPaint = (P) => { P.fill('#8d8577'); P.marks('speckle', { color: 'rgba(60,55,45,0.35)', alpha: 0.3, size: 0.06 }); P.innerShade('#4c463c', { alpha: 0.35, blurPx: 3 }); };
  const shards = [[[0, 0], [2.6, 0.2], [1.4, 1.5], [0.3, 0.9]], [[0, 0], [1.9, 0.1], [0.9, 2.1]]];
  place(P3.makeCard(shards[0], { ...cardOpts(), seed: 831, paint: shardPaint }), 1, 18.5, 3.0, 0.7);
  place(P3.makeCard(shards[1], { ...cardOpts(), seed: 833, paint: shardPaint }), 1, -14.5, 8.5, -0.4);
  place(P3.makeCard(shards[0], { ...cardOpts(), seed: 835, paint: shardPaint }), 1, 21, 17.5, 2.2);
  place(P3.makeCard(shards[1], { ...cardOpts(), seed: 837, paint: shardPaint }), 1, -25, -9, 1.1);
  place(block(2.2, 1.8, 1.1, { wall: shardPaint, roof: shardPaint }, 841), 1, 9.5, -8.5, 0.5);
  place(block(1.7, 1.5, 0.8, { wall: shardPaint, roof: shardPaint }, 843), 1, -10.5, 3.5, -0.8);
}
H.lamp(7, 4, 9, 0.7, 22);   // dimmed in the three-light pass: only spine blue, flame orange and searchlight cold white may shine

// ---------- foreground wreckage: collapsed buildings, each ONE flat card on a popup hinge ----------
// (MAX round 5: the zig-zag skyline read as mountains. These are read as broken buildings: flat-topped floor
//  stubs at different heights, a collapsed bay, bitten notches, real window holes, leaning wall panels, a fallen
//  beam and chunky rubble. Still single flat cards - the whole foreground folds perfectly flat.)
{
  const ruinPaint = (col) => (P) => {
    P.fill(col); P.marks('speckle', { color: 'rgba(34,30,24,0.5)', alpha: 0.4, size: 0.07 });
    P.draw(() => { const { box, g } = P; g.strokeStyle = 'rgba(70,64,54,0.32)'; g.lineWidth = 2; for (let k = 1; k < 9; k++) { const y = box.y1 - box.h * k * 0.115; g.beginPath(); g.moveTo(box.x0, y); g.lineTo(box.x1, y); g.stroke(); }   // floor slabs
      const gr = g.createLinearGradient(0, box.y1, 0, box.y1 - box.h * 0.45); gr.addColorStop(0, 'rgba(22,19,15,0.55)'); gr.addColorStop(1, 'rgba(22,19,15,0)'); g.fillStyle = gr; g.fillRect(box.x0, box.y1 - box.h * 0.45, box.w, box.h * 0.45); });   // round 10: soot creeping up from the foot of each piece
    P.innerShade('#1a1712', { alpha: 0.5, blurPx: 7 });   // dark broken edges
  };
  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const ruinBuilding = (w, h, seed) => {
    const r = P2.rng(seed), bays = 5, ws = [], tops = []; let tot = 0;
    for (let i = 0; i < bays; i++) { ws.push(0.7 + r()); tot += ws[i]; tops.push(h * (i === 0 ? 0.85 + 0.15 * r() : 0.35 + 0.6 * r())); }
    tops[1 + Math.floor(r() * (bays - 2))] = h * 0.17;   // one bay has collapsed to the first floor
    const pts = [[-w / 2, 0]], holes = []; let x = -w / 2;
    for (let i = 0; i < bays; i++) {
      const bw = ws[i] / tot * w, tl = (r() - 0.5) * 0.1 * bw;
      pts.push([x, tops[i] + tl]);
      if (tops[i] > h * 0.5 && i < bays - 1 && r() < 0.7) { const a = x + bw * 0.28, b = x + bw * 0.62, d = h * (0.14 + 0.1 * r()); pts.push([a, tops[i]], [a + bw * 0.04, tops[i] - d], [b, tops[i] - d * 0.8], [b + bw * 0.03, tops[i] - 0.02]); }   // a bite out of the roof line
      pts.push([x + bw, tops[i] - tl]);
      if (tops[i] > h * 0.4 && i < bays - 1) { const cols = bw > w * 0.22 ? 2 : 1, ww = bw * 0.55 / cols, wh = h * 0.075;
        for (let row = 0; row < 8; row++) { const y = h * (0.1 + row * 0.115); if (y + wh > tops[i] - h * 0.08) break; for (let c = 0; c < cols; c++) { if (r() < 0.3) continue; holes.push(rect(x + bw * 0.22 + c * (ww + bw * 0.04), y, ww * 0.9, wh)); } } }
      x += bw;
    }
    const a = tops[bays - 1] * 0.62, nd = ws[bays - 1] / tot * w * 0.3;   // a bite out of the right wall
    pts.push([w / 2, a], [w / 2 - nd, a - h * 0.03], [w / 2 - nd * 0.8, a - h * 0.2], [w / 2, a - h * 0.16], [w / 2, 0]);
    return { pts, holes };
  };
  const panel = (w, h, seed) => { const r = P2.rng(seed), sh = w * 0.3; return { pts: [[-w / 2, 0], [w / 2, 0], [w / 2 + sh, h * 0.9], [w * 0.12 + sh, h], [w * 0.0 + sh, h * 0.74], [-w * 0.28 + sh, h * 0.86], [-w / 2 + sh, h * (0.7 + 0.1 * r())]], holes: [rect(-w * 0.22 + sh * 0.35, h * 0.22, w * 0.18, h * 0.14), rect(w * 0.1 + sh * 0.35, h * 0.22, w * 0.18, h * 0.14), rect(-w * 0.08 + sh * 0.65, h * 0.55, w * 0.16, h * 0.13)] }; };
  const beam = (L, seed) => { const r = P2.rng(seed), a = 0.5, c = Math.cos(a), sn = Math.sin(a), t = 0.9; const base = [[0, 0], [L, 0.1], [L + 0.5, t * 0.6], [L - 0.2, t * 1.2], [L * 0.4, t * 1.05], [L * 0.32, t * 1.5], [0.4, t], [-0.3, t * 0.4]]; return { pts: base.map(([x, y]) => [x * c - y * sn, x * sn + y * c]), holes: [] }; };
  const chunk = (w, h, seed) => { const r = P2.rng(seed); return { pts: [[-w / 2, 0], [w / 2, 0], [w * 0.48, h * 0.55], [w * 0.2, h * (0.8 + 0.2 * r())], [-w * 0.05, h * 0.62], [-w * 0.28, h], [-w / 2, h * 0.45]], holes: [] }; };
  // [frame-x anchor, depth offset, kind, w, h, seed, yaw, colour]
  // round 7 (MAX): the ruins hug the avenue's near edge (world z ~ 15-21, not at the frame bottom), scattered unevenly (uneven x, depth, yaw, size - no
  // tidy rows), in deep blues; left and right sides only, the middle stays open (round 6 rule).
  const RZ = 20.4;   // round 8 (MAX): NOT on the road - the avenue asphalt is z 9..17 with its sidewalk at 17..17.8, so the ruins now sit on the near verge past the sidewalk (z ~17.9..23)
  // round 10 (MAX): collapsed-concrete colours (warm grey / pale grey, dark grey broken edges via the paint, charred beams and chunks), and two more pieces each side
  // (an outer building + a low panel and chunk nearer the middle) so the foreground is not just two heaps; R10-04: measured on the real card vertices, every card keeps |world x| >= 16 and world z >= 18.0
  const CON = '#9d9588', CON2 = '#8a8478', PALE = '#b8b1a3', DARK = '#615c53', CHAR = '#3a3631';
  for (const [sx, dz, kind, w, h, seed, yaw, col] of [
    [-1.18, 0.6, 'bld', 17, 17, 541, 0.34, CON], [-0.84, 0.4, 'bld', 12, 9, 511, -0.22, CON2],
    [-1.00, 2.4, 'panel', 8.5, 6.5, 561, 0.62, PALE], [-0.92, 1.6, 'beam', 9, 0, 581, 0.05, DARK], [-0.86, 3.5, 'chunk', 4.6, 2.4, 601, 0.3, CHAR],
    [-1.40, 1.2, 'bld', 12, 11, 521, 0.3, CON2], [-0.78, 1.0, 'panel', 5.2, 4.0, 631, 0.3, PALE], [-0.70, 2.6, 'chunk', 3.6, 1.9, 621, -0.2, '#7a746a'],
    [1.12, 0.2, 'bld', 15, 16, 551, -0.3, CON], [0.83, -0.5, 'bld', 11, 8, 531, 0.2, CON2],
    [0.95, 1.3, 'panel', 9, 7, 571, -0.55, PALE], [1.06, 3.0, 'beam', 10, 0, 591, -0.35, DARK], [0.86, 2.7, 'chunk', 5, 2.6, 611, 0.15, CHAR],
    [1.38, 1.0, 'bld', 11, 10, 527, -0.28, CON2], [0.72, 1.2, 'panel', 5.2, 4.0, 651, -0.3, PALE], [0.69, 2.8, 'chunk', 3.6, 1.9, 641, 0.2, '#7a746a']]) {
    const g = kind === 'bld' ? ruinBuilding(w, h, seed) : kind === 'panel' ? panel(w, h, seed) : kind === 'beam' ? beam(w, seed) : chunk(w, h, seed);
    const hh = Math.max(...g.pts.map((q) => q[1]));
    const p = H.groundAt(sx, -1); if (!p) continue;
    const card = P3.makeCard(g.pts, { ...cardOpts(), seed, paint: ruinPaint(col), pxPerUnit: 26, holes: g.holes });
    (anim.ruins ||= []).push(place(card, hh, p.x, RZ + dz, yaw));
  }
}

// ---------- paper clouds in three parallax layers (round 7): far = slowest, near = fastest, all drifting the same way ----------
// layer: 0 far (behind the towers), 1 mid, 2 near (high above the camera side, big, dark, only brushing the top corners); [x, y, z, width, seed, layer]
anim.clouds = [];
const CLOUD_L = [{ v: 0.2, wrap: 58, col: '#eef1f7', sh: '#b9c2d6' }, { v: 0.55, wrap: 46, col: '#f4f6fa', sh: '#c3cbdc' }, { v: 1.2, wrap: 32, col: '#fbfcfe', sh: '#cfd6e4' }];   // round 10 (MAX): all three layers white
const NEAR_Y = PORTRAIT ? 44 : 42;   // round 10 (MAX): near layer lowered from 46/58 to just above the monster's spine tips (about 25.3); tuned on screen
for (const [cx, cy, cz, cw, seed, ly] of [[-27, 6.5, -39, 15, 701, 0], [8, 8.5, -40, 18, 711, 0], [34, 6, -38, 12, 721, 0],
  [-18, PORTRAIT ? 27 : 23, -12, 13, 731, 1], [24, PORTRAIT ? 28.5 : 24.5, -10, 10, 741, 1],
  [-12, NEAR_Y, 24, 12, 751, 2], [30, NEAR_Y - 0.8, 22, 9, 761, 2]]) {
  const L = CLOUD_L[ly];
  const c = P3.makeCard(P2.shape.mound(P2.rng(seed), { w: cw, h: cw * 0.38, lobes: 7, depth: 0.28 }), { ...cardOpts(), seed, pxPerUnit: 18, paint: (P) => { P.fill(L.col); P.innerShade(L.sh, { alpha: 0.5, blurPx: 6 }); } });
  c.traverse((o) => { o.castShadow = false; o.receiveShadow = false; }); c.position.set(cx, cy, cz); c.visible = false; c.userData.base = [cx, ly]; H.scene.add(c); anim.clouds.push(c);
}

// ---------- life: smoke from the burning tower, dust at the feet ----------
if (!flags.TEST) {
  const life = createLife({ scene: H.scene, camera: H.camera, heroHeight: H.heroHeight, seed: 12, wind: [0.9, 0.25] });
  const smokePuffs = life.puffs({ at: [[burnPos[0], burnH + 0.6, burnPos[1]], [8, 18.6, -25]], perEmitter: 5, life: 5.5, rise: 0.55, size: [0.7, 1.6], colors: ['#6a6258', '#7d766a', '#57524a'] });
  const sidePuffs = life.puffs({ at: anim.sideFires.slice(1).map((f) => f.at).concat([[36, 15.6, -4], [-13, 13.3, -24]]),   // + the roof fires of the right-hand tower (36,-4) and the rear-left tower (-13,-24), which had no smoke of their own
     perEmitter: 3, life: 4.8, rise: 0.5, size: [0.5, 1.2], colors: ['#6a6258', '#7d766a', '#57524a'] });
  // round 8 (Muse, per MAX): the fire engine's target fire gets its OWN smoke on a tilt-marker (same trick as the ground fires),
  // so its smoke follows the burn/sprayed-out/reignite cycle instead of puffing from a flameless wall while the fire is out
  const trkMark = new THREE.Object3D(); trkMark.position.set(anim.sideFires[0].at[0], anim.sideFires[0].at[1] + 1.6, anim.sideFires[0].at[2]);   // round 11: higher, over the 1.6x flames H.scene.add(trkMark);
  const targetPuffs = life.puffs({ at: [{ object: trkMark, offset: [0, 0, 0] }], perEmitter: 3, life: 4.8, rise: 0.5, size: [0.5, 1.2], colors: ['#6a6258', '#7d766a', '#57524a'] });
  // ground fires (breath landing x3, sweep trail x3): small dark puffs from moving emitters (marker objects riding each fire; tilted = off), ramped in after the flames
  const gFires = [...anim.groundFires, ...anim.trailFires];
  const gMarks = gFires.map(() => { const o = new THREE.Object3D(); H.scene.add(o); return o; });
  const gAt = gMarks.map((o) => ({ object: o, offset: [0, 0, 0], ramp: 0 }));   /* round 7d: each emitter carries its OWN smoke ramp (set per frame from that fire's ignition time) */
  const burnActors=r14Vehicles(); burnActors.forEach((v,i)=>{v.burnSlot=RUN_CORP+i;});
  anim.burnAt=Array.from({length:RUN_CORP+burnActors.length},()=>{const o=new THREE.Object3D();o.rotation.x=Math.PI;H.scene.add(o);return {object:o,offset:[0,0,0],ramp:0};}); // one emitter per burnable identity, shared puff system
  gAt.push(...anim.burnAt);
  const groundPuffs = life.puffs({ at: gAt, perEmitter: 2, life: 3.2, rise: 0.55, size: [0.35, 0.8], colors: ['#5a544c', '#6a6258', '#4c4842'] });
  life.cloudShadows({ count: 3 });
  life.reset(H.target);
  const lifeGroup = H.scene.getObjectByName('life');
  // dynamic event lights (reviewers' note: light should change the space, not just tint props):
  // a blue (round 17: jet-coloured, was orange) breath light at the impact point and a blue charge light behind the spines
  const breathLight = new THREE.PointLight('#37b6ff', 0, 38, 1.1); breathLight.position.set(8.5, 3.5, 11); H.scene.add(breathLight);
  const chargeLight = new THREE.PointLight('#37b6ff', 0, 34, 1.1); chargeLight.position.set(10, 15, 4); H.scene.add(chargeLight);   // moved to the camera side of the spines (Claude round-2: behind the monster it changed 0.03% of pixels = invisible)
  const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  // CYCLE (MAX round 5): one spine starts growing every 0.5 s (tail tip -> neck -> head), each takes 0.9 s (neighbours overlap), so with
  // 19 spines the charge-up runs 8.95-18.85 s; everything after it is shifted by D (= 1.5 + 6.9 extra seconds vs round 4)
  const D = 8.4, E = 2.7, CYC = 30.6; // R14: append 3.5 s of embers; breath timing unchanged
  let animT = 0;   // animation clock: only advances while the paper world is fully standing
  // ---- SOUND EFFECTS (round 21, MAX): two AI-generated sounds on top of the kit's paper sound (which is untouched). Web Audio through the kit's own AudioContext (H.audioCtx), so the first-gesture unlock is the same.
  // Both are EVENT-triggered by the cycle clock `cyc` crossing a time while the world stands (live): nothing plays while folded, nothing is queued for later, nothing resumes after a fold / hidden tab / lock screen.
  const SFX_VOLUME = 0.8;                         /* master level of both sounds (conservative; MAX tunes by ear) */
  const SFX_CHARGE = { at: 8.95, climaxAt: 18.85, gain: 0.40, tail: 0.35, url: new URL('./assets/audio/SFX-0002_dorsal-charge_v03.wav', import.meta.url).href };   /* charge: starts with the first spine (cyc 8.95); its climax is stretched to land at 18.85 (the last spine is out); whatever follows the climax is faded within `tail` s so it cannot run into the roar / beam */
  const SFX_ROAR = { at: 10.55 + D, gain: 0.50, fadeIn: 0.03, fadeOut: 0.60, url: new URL('./assets/audio/SFX-0001_monster-growl_v01.wav', import.meta.url).href };   /* growl: starts with the first roar ring (cyc 18.95), plays its full 3.0 s at natural speed, soft 0.6 s fade-out */
  const sfx = createSfx({ getCtx: () => H.audioCtx && H.audioCtx(), volume: SFX_VOLUME }); anim.sfx = sfx;
  sfx.load('charge', SFX_CHARGE.url); sfx.load('growl', SFX_ROAR.url);
  let sfxPrev = { cyc: 0, live: false };
  anim.sfxState = () => sfxPrev;   // diagnosis only: the last cycle time and standing state the sound triggers saw
  const sfxStep = (cyc, live) => {
    sfx.poll();
    if (!live) { if (sfxPrev.live) sfx.stopAll(0.15); }   // folding (or still folded): silence, whatever is playing fades out
    else if (sfxPrev.live) {
      const a = sfxPrev.cyc, dc = cyc - a;
      if (dc > 0 && dc < 0.3) {   // an ordinary step forward: a trigger fires only when the clock really crosses it (no catch-up after a long frame, a wrap or a restart)
        if (a < SFX_CHARGE.at && SFX_CHARGE.at <= cyc) sfx.playExtended('charge', { gain: SFX_CHARGE.gain, length: SFX_CHARGE.climaxAt - SFX_CHARGE.at, tail: SFX_CHARGE.tail });
        if (a < SFX_ROAR.at && SFX_ROAR.at <= cyc) sfx.playOnce('growl', { gain: SFX_ROAR.gain, fadeIn: SFX_ROAR.fadeIn, fadeOut: SFX_ROAR.fadeOut });
      }
    }
    sfxPrev = { cyc, live };
  };
  let smokeClock = 0, standClock = 0, flameClock = 0, settleClock = 0;
  const landing = new THREE.Vector3(11.2, 0.05, 7.9), lastDrop = new THREE.Vector3(1e3, 0, 1e3), _lo = new THREE.Vector3(), _ld = new THREE.Vector3(); let dropIdx = 0, lastDropT = -9;   // breath landing point + burn-trail bookkeeping   // entrance-staging clocks (reset whenever the world folds)
  let lastHitT = -9;   // animT of the latest explosion ON the monster: the flinch keys off the event itself (GPT R04), not a fixed time list
  const chargeCards = Array.from({length: 12}, (_, i) => {
    const card = P3.makeCard([[-0.28,0],[0.8,1.3],[0.12,1.3],[1.05,3.0],[-0.8,1.05],[-0.12,1.05]], {
      ...cardOpts(), seed: 1400 + i, paint: P => { P.fill(i % 2 ? '#a7d5ec' : '#477ca9'); P.innerShade('#284a68', {alpha: 0.35, blurPx: 3}); }
    });
    card.visible = false; card.traverse(o => { o.castShadow = false; }); H.scene.add(card); return card;
  });
  anim.chargeCards = chargeCards;   /* round 18: registered so the focus picker can skip these effect cards */
  H.onStep((t, dt) => {
    const openK = H.openness ?? 1, standing = openK > 0.97, fx = openK > 0.5;
    if (standing) animT += dt;
    const tt = animT, live = standing;
    const cyc = tt % CYC;   // the four acts: 0-5 quiet, 5-9 volley, 9-14.5 charge+roar+breath, 14.5-17.5 embers
    sfxStep(cyc, live);
    // ENTRANCE STAGING (MAX, 2026-12-18): the cast enters in order - buildings finish rising, THEN the
    // flames catch, THEN the smoke climbs, searchlights switch on, and only then do the jets fly in.
    if (openK < 0.5) { smokeClock = 0; standClock = 0; }
    settleClock = openK > 0.995 ? settleClock + dt : 0;
    const stageFlame = settleClock > 0.6;   // round 5: the fire catches only once the paper world has stood fully open for 0.6 s
    if (stageFlame) smokeClock += dt;
    // ONE chained timeline (Claude B / GPT R01): smoke only after the flames, searchlights only after
    // the smoke, jets only after the searchlights - the old independent triggers let the beams and
    // jets arrive BEFORE the smoke. Static paper smoke is gated by the same cue as the dynamic smoke.
    const stageSmoke = smokeClock > 1.0, stageSearch = smokeClock > 3.0, smokeK = sstep(1.0, 4.5, smokeClock);   // smoke GROWS in over 3.5 s after the flames; beams and jets follow
    if (standing && smokeClock > 3.8) standClock += dt;
    const jetK = sstep(0.1, 2.6, standClock);
    flameClock = stageFlame ? flameClock + dt : 0; const flameK = Math.max(0.05, sstep(0, 0.7, flameClock));   // the flames flare up over 0.7 s instead of popping
    for (const f of anim.flameVis || []) f.visible = stageFlame;
    // round 11 (MAX): the glow of the four roof fires (the harness's warm point lights) used to be on from the first frame, before any flame stood. It now rides the flame body's own flare-up
    // (flameClock 0 -> 0.7 s, the same ramp as the flames' scale), so it is 0 until the fire catches, after every fold/re-open too
    if (H.lampLights) for (const P of H.lampLights) {
      const u = P.userData; if (u.fireLamp === undefined) u.fireLamp = FIRE_LAMPS.some(([lx, lz]) => Math.abs(P.position.x - lx) < 0.01 && Math.abs(P.position.z - lz) < 0.01);
      if (!u.fireLamp) continue; if (u.base === undefined || P.intensity !== u.last) u.base = P.intensity;
      P.intensity = u.last = u.base * (stageFlame ? sstep(0, 0.7, flameClock) : 0);
    }
    if (anim.smokeMound) { anim.smokeMound.visible = stageSmoke; anim.smokeMound.scale.setScalar(Math.max(0.02, smokeK)); }
    if (smokePuffs) smokePuffs.ramp = smokeK;
    if (sidePuffs) sidePuffs.ramp = smokeK;
    if (targetPuffs) targetPuffs.ramp = sstep(2.5, 7.5, smokeClock);   /* round 9 (MAX): the target fire's smoke grows on its own slower clock, 5 s from 2.5 (was the shared 3.5 s from 1.0), so it has burned a while before the spray */
    // R14 frame order: all visible flame transforms -> current hazards -> vehicle / runner contacts -> particles.
    anim.flames.forEach((f, i) => { f.scale.set((0.95 + 0.07 * Math.sin(tt * 13 + i * 1.3)) * flameK, (0.92 + 0.1 * Math.sin(tt * 11 + i * 1.7)) * flameK, 1); });
    updateBreath();
    r14UpdateHazards(live, tt, cyc, 15.6 + D + E + 3.5);
    if (openK < 0.5) r14ResetDeaths(false);
    else if (!live) for (const v of r14Vehicles()) if (v.dead && v.dead.shadow) v.dead.shadow.visible = false;
    if (groundPuffs) { gFires.forEach((f, i) => {
      const smoking=live&&f.visible&&!!anim.beam?.visible;
      gMarks[i].position.set(f.position.x, 1.3, f.position.z); gMarks[i].rotation.x = smoking ? 0 : Math.PI;
      const ign = i < anim.groundFires.length ? 11.2 + D : f.userData.t0;   /* breath-landing fires ignite with the fire window; sweep-trail fires at their own drop time t0 (-1 = not dropped yet) */
      gAt[i].ramp = !smoking || ign < 0 ? 0 : sstep(0.4, 2.4, cyc - ign); }); }
    if (lifeGroup) lifeGroup.visible = stageSmoke;
    (anim.clouds || []).forEach((c) => { const L = CLOUD_L[c.userData.base[1]]; c.visible = fx; c.position.x = (((c.userData.base[0] + L.v * tt + L.wrap) % (2 * L.wrap)) + 2 * L.wrap) % (2 * L.wrap) - L.wrap; });
    if (anim.truck) {   // fire engine: enters AFTER fire and smoke, parks, then sprays; stays (spraying) until the world folds
      const TR = anim.truck, g = TR.h.group, sf = anim.sideFires[0];
      if (openK > 0.5 && smokeClock < TRK.T0) { TR.latched = false; TR.sc = 0; }
      if (smokeClock >= TRK.T0) TR.latched = true;
      g.visible = TR.latched; if (openK > 0.5 && smokeClock >= TRK.T0) TR.sc = sstep(TRK.T0, TRK.T0 + 0.7, smokeClock); g.scale.setScalar(Math.max(0.02, TR.sc ?? 0));   // R7-03: it unfolds out of the gap mouth (starts inside the side street, z -22.6), never on the river side
      if (TR.latched && openK > 0.5) {   // round 11 (MAX): it drives in from the RIGHT edge (x 50) west along the corridor z -13 between the right-hand towers, then swings left (radius 5) onto its side street and stops at the old parking spot (14.6, -8) facing south; decelerating ease over TD
        const k = Math.min(1, (smokeClock - TRK.T0) / TRK.TD), Ls = TRK.XS - (TRK.X + TRK.R), La = Math.PI / 2 * TRK.R, d = (1 - (1 - k) * (1 - k)) * (Ls + La);
        if (d <= Ls) { g.position.x = TRK.XS - d; g.position.z = TRK.ZA; g.rotation.y = -Math.PI / 2; }
        else { const phi = (d - Ls) / TRK.R; g.position.x = TRK.X + TRK.R - TRK.R * Math.sin(phi); g.position.z = TRK.ZA + TRK.R - TRK.R * Math.cos(phi); g.rotation.y = -Math.PI / 2 + phi; }
      }
      // round 8 (MAX): the target fire CYCLES - it burns, the engine sprays it down to nothing, the water stops,
      // it smoulders a few seconds, then flares up again and the spraying resumes (period 14.5 s from first spray)
      const cycT = smokeClock - TRK.TS, cc = cycT > 0 ? cycT % 14.5 : -1;
      const fireK = cc < 0 ? 1 : cc < 3.0 ? 1 : cc < 8.5 ? 1 - sstep(3.0, 8.5, cc) : cc < 11.0 ? 0 : cc < 13.0 ? sstep(11.0, 13.0, cc) : 1;   // round 11 (MAX: put out too soon): holds full 3.0 s after the first water (was 1.5), burns down over 5.5 s (was 4.5), is out 2.5 s, re-ignites over 2.0 s; the 14.5 s period is kept
      let sprayK = 0;
      if (fx && TR.latched && cc >= 0) sprayK = cc < 9.3 ? 1 - sstep(8.5, 9.3, cc) : sstep(12.0, 12.6, cc);   // water runs while the fire is up, lingers 0.8 s after it dies, pauses, resumes as it reignites
      if (fx && TR.latched && cycT > 0 && cycT < 0.8) sprayK = Math.min(sprayK, sstep(0, 0.8, cycT));   // first-ever ramp-in only
      const nz = [TRK.X, 2.7, TRK.ZP - 1.6], tg = [sf.at[0], sf.at[1] - 0.6, sf.at[2] + 0.5], peak = 6.5;   // nozzle (ladder tip) -> flames, with a big arch between
      for (const rb of TR.ribbons) rb.visible = sprayK > 0.01;
      TR.waterTex.offset.y = -smokeClock * 0.9; TR.waterNormal.offset.y = -smokeClock * 0.9;   // the paper grain flows along the stream
      if (sprayK > 0.01) {
        _rC.set(0, 0, 1).applyQuaternion(H.camera.quaternion);   // camera forward
        for (let i = 0; i <= TR.SEG; i++) {
          const u = i / TR.SEG, wob = Math.sin(smokeClock * 1.6 + u * 5.0) * 0.6 * u * (1 - u);   // the whole arc sways gently
          _rP[i].set(nz[0] + (tg[0] - nz[0]) * u + wob, nz[1] + (tg[1] - nz[1]) * u + peak * 4 * u * (1 - u), nz[2] + (tg[2] - nz[2]) * u + wob);
        }
        for (let r = 0; r < 2; r++) {
          const pos = TR.ribbons[r].geometry.attributes.position, nor = TR.ribbons[r].geometry.attributes.normal;
          for (let i = 0; i <= TR.SEG; i++) {
            const u = i / TR.SEG, p = _rP[i];
            _rT.subVectors(_rP[Math.min(TR.SEG, i + 1)], _rP[Math.max(0, i - 1)]).normalize();
            _rS.crossVectors(_rT, _rC); if (_rS.lengthSq() < 0.001) _rS.set(1, 0, 0); else _rS.normalize();   // ribbon 0: camera-facing width
            _rS2.crossVectors(_rT, _rS).normalize();   // ribbon 1: the perpendicular width (the cross)
            const sd = r === 0 ? _rS : _rS2, w = (0.30 + 1.05 * Math.pow(u, 1.2)) * (0.9 + 0.13 * Math.sin(u * 22 - smokeClock * 20)) * sprayK;   // thin at the nozzle, spreading as it falls, with a flowing ripple
            pos.setXYZ(i * 2, p.x - sd.x * w, p.y - sd.y * w, p.z - sd.z * w);
            pos.setXYZ(i * 2 + 1, p.x + sd.x * w, p.y + sd.y * w, p.z + sd.z * w);
            _rN.crossVectors(_rT, sd).normalize(); nor.setXYZ(i * 2, _rN.x, _rN.y, _rN.z); nor.setXYZ(i * 2 + 1, _rN.x, _rN.y, _rN.z);
          }
          pos.needsUpdate = true; nor.needsUpdate = true;
        }
      }
      TR.splash.forEach((m, i) => { m.visible = sprayK > 0.01; if (!m.visible) return; m.position.set(tg[0] + (i - 1) * 0.7, tg[1] - 0.3 + i * 0.35, tg[2] + 0.5); m.scale.setScalar((1.5 + 0.5 * Math.sin(smokeClock * 9 + i * 2.1)) * sprayK); m.quaternion.copy(H.camera.quaternion); });
      sf.node.scale.setScalar(Math.max(0.02, fireK) * TRK.BIG);   // round 11: the target fire is 1.6x bigger (flames + width)
      sf.node.visible = fireK > 0.02;   // R8-01 (GPT): out means OUT - no 2% ember card left showing during the pause
      trkMark.rotation.x = fireK > 0.05 ? 0 : Math.PI;   // the target's smoke stops while its fire is out
      if (cc >= 0) targetPuffs.ramp = fireK <= 0.02 ? 0 : cc >= 11.0 ? sstep(11.4, 14.0, cc) : 1;   // R8-01: after a reignition the smoke re-grows on its own clock (0.4 s delay, ~2.4 s ramp), not the long-finished global smokeK
    }
    if (standing) r14UpdateVehicles(tt, dt);
    // Contacts are resolved before any new shell launch; airborne shells already launched may finish.
    for (const m of anim.missiles) {
      if (!fx) { m.g.visible = false; if (m.boom) m.boom.visible = false; m.cur = -1; continue; }
      let active = false;
      for (let si = 0; si < m.shots.length; si++) {
        const sh = m.shots[si], lt = cyc - sh.t0;
        if (lt < 0 || lt >= sh.fly + sh.boom) continue;
        active = true;
        if (lt < sh.fly) {
          if (m.cur !== si) { m.cur = si; m.boomed = false; if (m.jet != null && anim.jets) m.start.copy(anim.jets[m.jet].g.position); else if (m.src) m.start.fromArray(m.src()); const S = meshHit(m.start, m.aim), dir = m.aim.clone().sub(m.start).normalize(); m.boom.position.copy(S).addScaledVector(dir, -0.25); m.to.copy(S).addScaledVector(dir, -(0.25 + (m.tip || 0))); m.boom.rotation.y = Math.atan2(m.boom.position.x, m.boom.position.z + 3); aimAt(m.g, m.start, m.boom.position); }
          m.g.position.lerpVectors(m.start, m.to, lt / sh.fly); m.g.visible = true; if (m.boom) m.boom.visible = false;
        } else { if (!m.boomed) { m.boomed = true; if (!m.noFlinch) lastHitT = tt; } m.cur = -1; m.g.visible = false; if (m.boom) { m.boom.visible = true; const k = (lt - sh.fly) / sh.boom; m.boom.scale.setScalar(0.5 + k * 1.5); } }
        break;
      }
      if (!active) { m.cur = -1; m.g.visible = false; if (m.boom) m.boom.visible = false; }
    }
    for (const m of anim.loopShells || []) {   // round 13: the tanks' continuous fire - each shell is a small state machine on animT (idle -> fly 0.5 s -> boom 0.35 s -> re-arm at the tank's own period)
      if (!fx) { m.g.visible = false; m.boom.visible = false; m.state = 0; continue; }
      const r = anim.tankRig[m.ti];
      if (m.state === 0) {
        if (standing && r && !r.dead && tt >= m.nextT) {
          r.h.barrel.updateWorldMatrix(true, true);
          m.from.set(0, 2.3, 0); r.h.barrel.localToWorld(m.from);
          m.aim.set(0, 3.3, 0); r.h.barrel.localToWorld(m.aim);
          const dir = m.aim.clone().sub(m.from).normalize();
          m.aim.copy(m.from).addScaledVector(dir, Math.max(1.5, Math.hypot(MON_AIM[0]-m.from.x, MON_AIM[1]-m.from.z)));
          const hit = meshHit(m.from, m.aim, false), S = hit || m.aim; m.hit = !!hit;
          m.n++; m.nextT = tt + m.period * (0.85 + 0.3 * jhash(m.ti * 91 + m.n, 7));
          const distance=m.from.distanceTo(S); m.boom.position.copy(m.from).addScaledVector(dir,Math.max(0,distance-0.25)); m.to.copy(m.from).addScaledVector(dir,Math.max(0,distance-0.25-1.0625));
          m.boom.rotation.y=Math.atan2(m.boom.position.x,m.boom.position.z+3); aimAt(m.g,m.from,m.aim);
          m.state=1; m.t=0; r.flashT=tt; m.g.position.copy(m.from); m.g.visible=true; m.boom.visible=false;
        }
      } else if (m.state === 1) {
        m.t += dt;
        if (m.t < m.fly) { m.g.position.lerpVectors(m.from, m.to, m.t / m.fly); m.g.visible = true; m.boom.visible = false; }
        else { m.state = 2; m.t = 0; m.g.visible = false; if (m.hit) lastHitT = tt; } // a true ray hit flinches the monster
      } else {
        m.t += dt; m.boom.visible = true; const k = Math.min(1, m.t / m.boomT); m.boom.scale.setScalar(0.5 + k * 1.5);
        if (m.t >= m.boomT) { m.state = 0; m.boom.visible = false; }
      }
    }
    for (const j of anim.jets || []) {
      j.g.visible = standing && standClock > 0.1;   // jets fly IN from far/high once the city stands
      const a = j.phase + tt * j.speed * j.dir;
      const rr = j.r + (1 - jetK) * 26, hh = j.h + (1 - jetK) * 15;
      const px = Math.cos(a) * rr, pz = -6 + Math.sin(a) * rr * 0.72;
      const hx = -Math.sin(a) * j.dir, hz = Math.cos(a) * 0.72 * j.dir;
      j.g.position.set(px, hh + Math.sin(tt * 0.7 + j.phase) * 0.8, pz);
      j.g.rotation.set(0, Math.atan2(-hz, hx), 0.28 * j.dir);
    }
    // round 9: helicopters. They fly in together with the searchlight stage (smokeClock 3.0 -> 5.8: fire, smoke, then the building beams + helicopters, then the jets), hover-orbit
    // the monster, and each carries one of the two heli beams, aimed at a point that circles the monster body (so the light sweeps over it as the helicopter drifts).
    const heliK = sstep(3.0, 5.8, smokeClock);
    anim.helis.forEach((hl, i) => {
      const on = standing && smokeClock > 3.0; hl.g.visible = on;
      const sl = hl.beam; if (sl) sl.g.visible = on && heliK > 0.1;
      if (!on) return;
      const a = hl.phase + tt * hl.speed * hl.dir, rr = hl.r + (1 - heliK) * 30, hh = hl.h + (1 - heliK) * 16;
      const px = Math.cos(a) * rr, pz = -6 + Math.sin(a) * rr * 0.72, hx = -Math.sin(a) * hl.dir, hz = Math.cos(a) * 0.72 * hl.dir;
      hl.g.position.set(px, hh + Math.sin(tt * 0.8 + hl.phase) * 0.5, pz);
      hl.g.rotation.set(0, Math.atan2(-hz, hx), 0.10 * hl.dir + 0.03 * Math.sin(tt * 1.3 + i));
      hl.rotor.rotation.y = tt * 19 + i; hl.tail.rotation.z = tt * 27;
      if (sl) {
        hl.g.updateMatrixWorld(true); _hS.copy(hl.lamp); hl.g.localToWorld(_hS);
        const ang = hl.aimW * tt + hl.aimPh; _hT.set(5.6 * Math.cos(ang), 12.5 + 4.6 * Math.sin(0.7 * tt + hl.aimPh * 1.7), -3 + 4.6 * Math.sin(ang));   // the aim point circles the monster's body (x +-5.6, z +-4.6, y 8-17)
        _hD.subVectors(_hT, _hS); const dist = _hD.length(); _hD.divideScalar(dist);
        sl.g.position.copy(_hS); sl.g.quaternion.setFromUnitVectors(_hX, _hD); sl.g.scale.set(dist / sl.L, 1, 1);
      }
    });
    // round 10: the runners (20, roaming the whole ground, steering round solids - see RUN_B / runnerStep) and the jumper (instance 20). Time = smokeClock, so a fold restarts them; hidden when folded.
    if (anim.runners) {
      const R = anim.runners;
      if (standing && smokeClock > 0.8 && !R.obs) {   // footprints of every solid, from the real meshes of the fully standing city (0.8 s after it stood, so no hinge is still opening)
        const parked = new Set((anim.parkedCars || []).map(p => p.h));
        R.obs = [...(anim.obst || []), ...(anim.ruins || [])].filter(h => !parked.has(h)).map(h => ({ poly: worldHull(h.group) })).filter(o => o.poly.length);
      }
      const on = fx && smokeClock > 1.0 && !!R.obs; R.im.visible = on;
      if (!on) { R.started=false; R.mon=null; R.monT=-9; for (let i=0;i<RUN_CORP;i++) r14Smoke(i,null,tt); }
      if (on) {
        if (R.obs && anim.monsterH && smokeClock - R.monT > 0.2 || !R.mon) { R.mon = worldHull(anim.monsterH.group, 14, [anim.beam, anim.roar, ...(anim.rings || [])]); R.monT = smokeClock; }
        const TRg = anim.truck && anim.truck.h.group; R.truckPoly = null;
        if (TRg && TRg.visible) { const c = Math.cos(TRg.rotation.y), sn = Math.sin(TRg.rotation.y); R.truckPoly = [[-1.4, -3.45], [1.4, -3.45], [1.4, 3.25], [-1.4, 3.25]].map(([lx, lz]) => [TRg.position.x + lx * c + lz * sn, TRg.position.z - lx * sn + lz * c]); R.truckPoly = hull2(R.truckPoly); }
        R.tkPolys.length = 0; R.carPolys.length = 0; R.carInfo.length = 0;
        for (const r of anim.tankRig) if (!r.dead && r.h.group.visible) R.tkPolys.push(hull2(r14TankPoly(r).concat(r14Rect(r.x, r.z, r.yaw, 1.25, -2.1, 3.7))));
        for (const c of anim.cars) if (!c.dead && c.h.group.visible) { const g = c.h.group; R.carInfo.push([g.position.x, g.position.z, Math.sin(g.rotation.y), Math.cos(g.rotation.y)]); R.carPolys.push(r14Rect(g.position.x, g.position.z, g.rotation.y, 0.94, -1.76, 1.74 + 6.0)); }
        if (!R.started) { runnerInit(R); R.started = true; }
        if (live) for (let i = 0; i < R.N; i++) {
          const a = R.ag[i]; if (!a || a.dead) continue;
          const w = 0.20 * Math.sin(smokeClock * 12 + R.ph[i]), x = a.x-a.hz*w, z = a.z+a.hx*w;
          const roll=0.22*Math.sin(smokeClock*17+R.ph[i])+0.18*Math.max(-1,Math.min(1,a.hx)), b=r14ActorBounds(roll,R.sc[i]);
          if (r14PointHit(x,z,b.lo,b.hi,Math.min(R14_RUN_RADIUS,b.r))) a.dead = r14RunnerDeath(x,z,R.sc[i],tt);
        }
        // A waiting identity retries only after its own imprint has cleared. Never render a rejected spawn.
        for (let i = 0; i < R.N; i++) {
          const a = R.ag[i];
          if (!a || (live && a.dead && tt >= a.dead.clearAt)) { if (a && a.dead) r14Smoke(i,null,tt); R.resp++; const next=runnerNew(R,i,false,a?.dead); if(next)R.ag[i]=next; }
        }
        R.acc += Math.min(dt, 0.25); while (R.acc >= 1 / 60) { runnerStep(R, 1 / 60); R.acc -= 1 / 60; }
        const grow = sstep(1.0, 1.7, smokeClock), t = smokeClock, cam = H.camera.position;
        const put = (i, x, y, z, roll, sc) => { _rq.setFromAxisAngle(_rY, Math.atan2(cam.x - x, cam.z - z)); _rq2.setFromAxisAngle(_rZ, roll); _rq.multiply(_rq2); _rv.set(x, y, z); _rsc.setScalar(Math.max(0.0001, sc * RUN_SCALE)); R.im.setMatrixAt(i, _rm.compose(_rv, _rq, _rsc)); R.im.setColorAt(i,R.COL_RUN); };
        const black = (i,d) => {
          _rq.setFromAxisAngle(_rY,d.yaw); _rq2.setFromAxisAngle(_rX,-Math.PI/2); _rq.multiply(_rq2);
          _rv.set(d.x,R14_SHADOW_Y,d.z); _rsc.setScalar(d.sc*RUN_SCALE); R.im.setMatrixAt(i,_rm.compose(_rv,_rq,_rsc)); R.im.setColorAt(i,R.COL_CHAR); r14Smoke(i,d,tt);
        };
        R.ag.forEach((a,i) => {
          if (!a) { R.im.setMatrixAt(i,_rm0); r14Smoke(i,null,tt); return; }
          const wv = 0.20 * Math.sin(t * 12 + R.ph[i]);
          a.rx = a.x - a.hz * wv; a.rz = a.z + a.hx * wv;
          const roll=0.22*Math.sin(t*17+R.ph[i])+0.18*Math.max(-1,Math.min(1,a.hx)), b=r14ActorBounds(roll,R.sc[i]);
          if (live && !a.dead && r14PointHit(a.rx,a.rz,b.lo,b.hi,Math.min(R14_RUN_RADIUS,b.r))) a.dead = r14RunnerDeath(a.rx,a.rz,R.sc[i],tt);
          if (a.dead) { if (live&&tt<a.dead.clearAt) black(i,a.dead); else { R.im.setMatrixAt(i,_rm0); r14Smoke(i,null,tt); } return; }
          r14Smoke(i,null,tt);
          put(i,a.rx,Math.abs(Math.sin(t*7+R.ph[i]))*0.10,a.rz,0.22*Math.sin(t*17+R.ph[i])+0.18*Math.max(-1,Math.min(1,a.hx)),R.sc[i]*grow*Math.min(1,(R.t-a.born)/0.7));
        });
        // The airborne actor is an identity too: no new fall while its black card remains.
        const jt=t-4.2,k=Math.floor(jt/7),lt=jt-7*k-0.3*(jhash(k,1)-0.5)*2-0.3;
        if (live && R.jumperDead && tt >= R.jumperDead.clearAt) { R.jumperDead=null; R.skipJump=k; }
        let shown=false;
        if (!R.jumperDead && jt>=0 && lt>=0 && k>R.skipJump) {
          const b=JUMP_B[Math.floor(jhash(k,2)*3)%3],y0=b.h*(0.4+0.45*jhash(k,3)),ox=(jhash(k,4)-0.5)*6.4,G=13,T=Math.sqrt(2*y0/G);
          if (lt<T) { const oz=4.1+0.2+0.5*lt,c=Math.cos(b.yaw),sn=Math.sin(b.yaw),x=b.x+ox*c+oz*sn,z=b.z-ox*sn+oz*c,y=y0-0.5*G*lt*lt;
            const bnd=r14ActorBounds(lt*3.2,0.92);
            if (live && r14PointHit(x,z,y+bnd.lo,y+bnd.hi,bnd.r,true)) R.jumperDead=r14RunnerDeath(x,z,0.92,tt);
            else { put(R.N,x,y,z,lt*3.2,0.92); shown=true; }
          }
        }
        if (R.jumperDead && live) { black(R.N,R.jumperDead); shown=true; } else r14Smoke(R.N,null,tt);
        if (!shown) R.im.setMatrixAt(R.N,_rm0);
        if (R.im.instanceColor) R.im.instanceColor.needsUpdate=true;
        R.im.instanceMatrix.needsUpdate=true;
      }
    }
    for (const s of anim.searchlights || []) { s.g.visible = stageSearch; s.g.rotation.y = s.y + Math.sin(tt * 0.5 + s.ph) * 0.13; s.g.rotation.z = s.z + Math.cos(tt * 0.42 + s.ph) * 0.09; }
    anim.flashes.forEach((f,i) => { const r=anim.tankRig[i]; f.visible=live && !!r && !r.dead && tt-r.flashT<0.14; });
    if (live && stageSmoke) life.update(dt, H.target);
    function updateBreath() {
    // BREATH LEAN (MAX round 5): the whole upper body folds forward over the hips for the breath - upper pivot only, feet stay put
    const SWEEP_AMP = 0.15, SWEEP_W = 2 * Math.PI * 0.75, JET_K = 0.60, JET_FIX = 0.03;   // jet pitch coefficient (JET_K re-aimed in the Round-12 crouch); JET_FIX (round 19) = extra jet pitch x breath that returns the landing to the Round-17 trace after the mouth moved to the lid opening
    const BEAM_DZ = 0.2;   /* round 19: the jet's step forward out of the opening centre (clears the teeth) */
    const LEAN = 0.45, leanK = sstep(10.0 + D, 11.1 + D, cyc) * (1 - sstep(12.8 + D + E, 14.0 + D + E, cyc));   // folds forward just before the breath, holds through it, rises with the head-down
    const raise = sstep(9.7 + D, 10.6 + D, cyc) - sstep(12.9 + D + E, 13.9 + D + E, cyc);
    const breath = sstep(11.0 + D, 11.35 + D, cyc) * (1 - sstep(12.5 + D + E, 12.9 + D + E, cyc));
    // R7-01 (GPT): every standing-pose driver below is multiplied by poseK, the monster hinge's own openness (0 folded -> 1 standing), so folding in the
    // middle of the charge / roar / breath still drops head, jaw, lean, bob, flinch and spines to the flat pose together with the fold; re-opening ramps them back.
    const poseK = sstep(0.25, 0.97, anim.monsterH ? anim.monsterH.p : openK);
    if (anim.head) anim.head.rotation.y = poseK * SWEEP_AMP * breath * Math.sin((cyc - 11.0 - D) * SWEEP_W);   // round 5: small side-to-side sweep while breathing
    if (anim.head) anim.head.rotation.x = poseK * (-0.38 * raise + 0.52 * breath);
    // Jaw opens throughout the charge, holds through the unchanged beam window, then closes.
    const jawK=sstep(8.95,18.85,cyc)*(1-sstep(23.9,25.0,cyc));
    /* round 19: the lower jaw stays still; the upper head lifts about HEAD_HINGE (anim.setLid). Same timing as the old jaw (jawK); poseK = 0 folded -> lid exactly closed. */
    const lidAng = poseK * anim.HEAD_OPEN_MAX * jawK;
    if (anim.jawFollow && anim.monsterH) anim.jawFollow(anim.monsterH.p);
    if (anim.jaw) anim.jaw.rotation.x = 0;
    if (anim.setLid) anim.setLid(lidAng);
    if (anim.mouthAnchor && anim.lid) {   // opening centre = midpoint of the fixed jaw's top front edge (y JAW.py + JAW.h, z JAW.pz + JAW.d) and the lid's bottom front edge after its swing about HEAD_HINGE (head frame)
      const J = anim.JAW, Hh = anim.HEAD_HINGE, c = Math.cos(-lidAng), sn = Math.sin(-lidAng), ry = 0 - Hh.y, rz = J.front - Hh.z;
      const ly = Hh.y + ry * c - rz * sn, lz = Hh.z + ry * sn + rz * c;   // lid front-bottom edge (y 0, z J.front) rotated about the hinge
      anim.mouthAnchor.position.set(0, 0.5 * (J.py + J.h + ly), 0.5 * (J.pz + J.d + lz));
      if (anim.beam) anim.beam.position.set(0, anim.mouthAnchor.position.y, anim.mouthAnchor.position.z + BEAM_DZ); }
    if(anim.mouth){
      const charge=sstep(8.95,18.85,cyc),k=charge*(1-sstep(19.4,19.7,cyc));
      anim.mouth.visible=live&&poseK>0.97&&k>0.001;
      anim.mouth.scale.setScalar(Math.max(0.001,poseK*(0.25+0.75*charge)));
      anim.mouthCard.userData.setGlow(0.55*k);
    }
    if (anim.roar) anim.roar.visible = false;   // text card retired in favour of the rings (kept as fallback)
    (anim.rings || []).forEach((ring, i) => { const lt = cyc - (10.55 + D + i * 0.22); const on = live && lt > 0 && lt < 1.15; ring.visible = on; if (on) { const k = lt / 1.15; ring.scale.setScalar(0.35 + k * 1.95); ring.rotation.x = -0.38 * raise + 0.3 * breath; ring.position.z = 5.2 + lt * 2.6 * (1 - 0.25 * breath); ring.position.y = 15.1 - lt * 2.4 * breath; } });   // ring y is in upper-pivot space: 21.3 - 6.2
    // CHARGE-UP, physical not luminous (MAX, 2026-12-18: no glow wave - the spines themselves grow):
    // each spine sits retracted in its slit (30% stub) and pokes out in three ratchet steps, tail tip
    // first, neck last (8.95-10.45 s, once the stance below has settled); they stay out through the
    // roar and breath, then retract across the embers, tail first.
    const nSp = (anim.spines || []).length;
    (anim.spines || []).forEach((s) => {
      const p = Math.min(1, Math.max(0, (cyc - (8.95 + s.ord * (nSp - 1) * 0.5)) / 0.9));   // round 5 (MAX): 0.5 s between spine starts, 0.9 s per spine (three ratchet thirds inside it)
      const seg3 = Math.min(1, (Math.floor(p * 3) + sstep(0.1, 0.9, (p * 3) % 1)) / 3);
      const grown = seg3 * (1 - sstep(13.2 + D + E + s.ord * 0.35, 14.8 + D + E + s.ord * 0.35, cyc));
      s.node.scale.set(1, 0.10 + 1.18 * grown * poseK, 1);   // round 9 (MAX): hidden 10% stub -> 128% fully out (was 13% -> 108%): more reach, not just bigger cards
    });
    // crouch WITHOUT sinking (GPT R04 + R04-2): the old whole-body -0.5 drop pushed the feet through
    // the ground, and even a ground-origin pitch would dip the toe end of the foot blocks. So the
    // pitch AND the breathing bob act on the upper-body pivot only (anim.upper, hip height); the
    // legs, feet, claws and tail are not children of it and stay exactly where they were built.
    const crouchK = sstep(8.9, 9.7, cyc) * (1 - sstep(10.5 + D, 11.1 + D, cyc));
    // T-REX STANCE (MAX, 2026-12-18): before charging, the monster settles into its firing stance -
    // upper body leans a little further forward and the tail lifts OFF the ground from the butt pivot,
    // counter-swinging while it breathes. Feet never move: the lean is on anim.upper, the tail on its own pivot.
    const stanceK = sstep(8.2, 9.0, cyc) * (1 - sstep(13.0 + D + E, 14.0 + D + E, cyc));
    if (anim.upper) { anim.upper.rotation.x = poseK * (LEAN * leanK + 0.085 * crouchK + 0.055 * stanceK); anim.upper.position.y = 6.2 + poseK * Math.sin(tt * 0.9) * 0.12; }
    if (anim.tailPivot) { const tailK = sstep(0.3, 0.97, openK); anim.tailPivot.rotation.x = 0.42 * stanceK + 0.12 * breath; anim.tailPivot.rotation.y = 0.06 * Math.sin(tt * 1.7) * breath; for (const ts of anim.tailSegs || []) { ts.node.position.y = ts.y0 * tailK - anim.tailPivot.position.y; ts.node.rotation.x = -ts.pitch * tailK + 0.04 * ts.i * stanceK; } }
    // weight: the monster flinches at each impact and leans into the breath (reviewers: it read as a figurine)
    let flinch = 0; { const d = tt - lastHitT; if (d > 0 && d < 0.4) flinch = (1 - d / 0.4) * Math.sin(d * 42); }
    monster.rotation.z = 0.016 * flinch * poseK;
    const fadeK = sstep(0.5, 0.97, openK);
    breathLight.intensity = breath * 3.4 * fadeK;
    chargeLight.intensity = 0;   // retired with the glow wave (MAX: the charge is the spines growing, not light)
    const chargeEnd = 8.95 + (nSp - 1) * 0.5 + 0.9;
    monster.updateWorldMatrix(true, false);
    chargeCards.forEach((card, i) => {
      const start = 8.95 + i * 0.55;
      const k = sstep(start, start + 0.45, cyc) * (1 - sstep(chargeEnd, 11.0 + D, cyc));
      card.visible = live && k > 0.001 && cyc < 11.0 + D;
      if (!card.visible) return;
      const a = i * Math.PI * 2 / chargeCards.length;
      card.position.set(Math.cos(a) * 7.4, 8 + (i % 3) * 4, Math.sin(a) * 5.7);
      monster.localToWorld(card.position);
      const phase=tt*2*Math.PI*(12+i%3*2)+i*1.7;
      card.rotation.set(0.10*Math.sin(phase), -a+0.12*Math.cos(phase), 0.18*Math.sin(phase+0.8));
      card.scale.setScalar(k*poseK*(0.94+0.06*Math.sin(phase+1.1)));
    });
    if (anim.beam) { const on = live && cyc > 11.0 + D && cyc < 12.8 + D + E; anim.beam.visible = on; if (on) { anim.beam.rotation.x = (JET_K + JET_FIX) * breath; const grow = Math.min(1, (cyc - 11.0 - D) / 0.3) * (1 - sstep(12.5 + D + E, 12.8 + D + E, cyc));
      for (const part of anim.beamParts || []) {   // core steady, rolling layers pulsing out of phase
        if (part.kind !== 'core') part.g.rotation.z = tt * ({ roll: 4.2, roll2: -5.1, tongue: 3.3, tongue2: -2.7 }[part.kind] || 0);   // the ribbons twist about the jet axis: a curling tongue, not a cone
        if (part.kind === 'core') part.g.scale.set(0.97 + 0.05 * Math.sin(tt * 37), 0.97 + 0.05 * Math.cos(tt * 33), Math.max(0.05, grow));
        else if (part.kind === 'roll') part.g.scale.set(0.92 + 0.16 * Math.sin(tt * 23 + 1), 0.92 + 0.16 * Math.cos(tt * 19), Math.max(0.05, grow));
        else part.g.scale.set(0.94 + 0.13 * Math.sin(tt * 27 + 2.4), 0.94 + 0.13 * Math.cos(tt * 25 + 0.8), Math.max(0.05, grow));
      } } }
    // LANDING FOLLOW (MAX round 5): every frame while the jet is on, intersect the jet axis with the ground; the three
    // spread discs and the three ground-fire clusters ride that point, and fire clusters are dropped along the swept path
    const TRAIL_GAP = 1.0;   /* round 9: the 3 sweep-trail fires are spread over the longer sweep (>= 1.0 s apart) instead of all dropping in the first half second */
    const fireWin = live && cyc > 11.2 + D && cyc < 15.6 + D + E + 3.5;
    if (cyc < 11.0 + D) { landing.set(11.2, 0.05, 7.9); lastDrop.set(1e3, 0, 1e3); dropIdx = 0; lastDropT = -9; for (const t of anim.trailFires) t.userData.t0 = -1; }
    if (live && anim.beam && anim.beam.visible && breath > 0.9) {   // only on the breath plateau: while the head is still rising/lowering the axis is too shallow to give a landing on the discs
      monster.updateWorldMatrix(true, true); anim.beam.getWorldPosition(_lo); _ld.set(0, 0, 10); anim.beam.localToWorld(_ld); _ld.sub(_lo).normalize();
      if (_ld.y < -0.05) { const u = -_lo.y / _ld.y; landing.copy(_lo).addScaledVector(_ld, u); landing.y = 0.05;
        if (dropIdx < anim.trailFires.length && landing.distanceTo(lastDrop) > 2.0 && cyc - lastDropT > TRAIL_GAP) { const t = anim.trailFires[dropIdx++]; t.position.copy(landing); t.userData.t0 = cyc; lastDropT = cyc; lastDrop.copy(landing); } }
    }
    for (const d of anim.spread || []) { d.position.x = landing.x; d.position.z = landing.z; }
    for (const gf of anim.groundFires || []) { gf.visible = fireWin; gf.position.set(landing.x + gf.userData.off[0], 0.05, landing.z + gf.userData.off[1]); }
    /* round 17 (MAX): the landing fires are jet-blue while the splash lasts and turn into the orange embers in ONE step at SPLASH_END, the frame the blue discs
       finish fading (13.4 + D + E); before it nothing orange belongs to the splash, after it nothing blue is left (discs and beam are gone) - no blue/orange frame mix.
       Only the card material is swapped: visibility, position, scale, hulls and the scorch trigger (gs) are exactly the old ones. */
    { const blue = cyc < 13.4 + D + E; for (const gf of [...(anim.groundFires || []), ...(anim.trailFires || [])]) if (gf.userData.twins && gf.userData.isBlue !== blue) { gf.userData.isBlue = blue; for (const m of gf.userData.twins) m.material = blue ? m.userData.matB : m.userData.matO; } }
    for (const t of anim.trailFires || []) { const k = t.userData.t0 < 0 ? 0 : sstep(0, 0.5, cyc - t.userData.t0); t.visible = fireWin && k > 0; t.scale.setScalar(Math.max(0.05, k)); }
    (anim.spread || []).forEach((d, i) => { const on = live && cyc > 11.05 + D && cyc < 13.4 + D + E; d.visible = on; if (on) { const k = sstep(11.05 + D, 11.5 + D, cyc) * (1 - sstep(12.9 + D + E, 13.4 + D + E, cyc)); const s = Math.max(0.05, k) * (0.92 + 0.13 * Math.sin(tt * 21 + i * 2.1)); d.scale.set(s, s, s); } });
    }
  });
  H.onRestart(() => {
    animT = smokeClock = standClock = flameClock = settleClock = 0;
    dropIdx = 0; lastDropT = lastHitT = -9; lastDrop.set(1e3, 0, 1e3); landing.set(11.2, 0.05, 7.9);
    for (const f of gFires) { f.visible = false; f.userData.t0 = -1; }
    for (const d of anim.spread || []) d.visible = false;
    if (anim.beam) anim.beam.visible = false;
    anim.tankRig.forEach((r, i) => {
      [r.x, r.z, r.yaw] = r.home; r.tx = r.x; r.tz = r.z; r.rng = P2.rng(5200 + i * 17);
      r.state = 'wait'; r.wait = 1.2 + i * 0.8; r.moveT=0; r.flashT = -9;r.reviveExit=null;
      r.h.group.position.x = r.x; r.h.group.position.z = r.z; r.h.group.rotation.y = r.yaw;
      tkAim(r.x, r.z, r.yaw, r.aim); r.tip = [r.aim[3], 1.4, r.aim[4]];
      r.h.tg.rotation.y = 0; // hinge is reset flat; the live driver aims after it stands
    });
    for (const m of anim.loopShells) { m.state = m.t = m.n = 0; m.hit = false; m.nextT = 5.0 + m.ti * 1.3; m.g.visible = m.boom.visible = false; }
    for (const f of anim.flashes) f.visible = false;
    for (const m of anim.missiles) { m.cur = -1; m.boomed = false; m.g.visible = false; if (m.boom) m.boom.visible = false; }
    r14ResetDeaths(true); r14ClearHazards();r16SpawnFixed=null;
    if(anim.mouth)anim.mouth.visible=false;
    if(anim.jaw)anim.jaw.rotation.x=0;
    if(anim.setLid)anim.setLid(0);
    for (const card of chargeCards) card.visible=false;
    if (anim.runners) { const R=anim.runners; R.started=false; R.obs=R.mon=null; R.monT=-9; R.im.visible=false; }
    if (anim.truck) { const TR=anim.truck; TR.latched=false; TR.sc=0; TR.h.group.visible=false; TR.h.group.position.x=TRK.XS; TR.h.group.position.z=TRK.ZA; TR.h.group.rotation.y=-Math.PI/2; for (const m of [...TR.ribbons,...TR.splash]) m.visible=false; }
    life.reset(H.target);
  });
}

// R14 read-only/pose audit entry point, only explicitly enabled by the reviewer (not ?test, which disables the show).
if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('r14audit')) {
  window.__kaijuR14 = { H, anim, zones: TK_ZONE, homes: TK_HOME, envelopes: OBS, tkAim, tkWrap, roamStep, tankEnvelope, tankPoly: r14TankPoly, tankBodyPoly: r14TankBodyPoly, carPoly: r14CarPoly, slab: r14Slab, worldHull, gap: r14Gap, lanePlan, hazard: R14_HAZ, traffic: R14_TRAFFIC, constants: { RUN_SCALE, RUN_N, RUN_M, R14_CLEAR, R14_SHADOW_Y, R14_RUN_RADIUS, CAR_PAD, TK_BODY_PAD, TK_GUN_PAD } };
}
H.start();
