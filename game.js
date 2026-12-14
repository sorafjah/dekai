/* ローラー戦士 きょだいボスバトル（試作）  Three.js r128 */
(() => {
  'use strict';
  const T = THREE;
  const V3 = T.Vector3;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const DEBUG = /debug/.test(location.search);
  const ARENA_R = 44;

  // ================= 描画の準備 =================
  const canvas = $('c');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 500);
  const hemi = new T.HemisphereLight(0xffffff, 0x4a5868, 0.95);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xffffff, 0.85);
  sun.position.set(25, 45, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 140 });
  scene.add(sun);
  scene.add(sun.target);
  // 影は プレイヤーのまわりだけ きれいに出す
  function sunFollow(x, z) {
    sun.position.set(x + 25, 45, z + 18);
    sun.target.position.set(x, 0, z);
  }
  function castAll(obj) { obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }); }

  // 3Dが出ないときに 原因が わかるように 画面に出す
  function showErr(msg) {
    let el = document.getElementById('errBox');
    if (!el) {
      el = document.createElement('div'); el.id = 'errBox';
      el.style.cssText = 'position:fixed;left:8px;bottom:8px;max-width:70vw;background:rgba(120,0,0,.85);color:#fff;font:12px sans-serif;padding:6px 8px;border-radius:6px;z-index:99;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent = 'エラー: ' + msg;
  }
  window.addEventListener('error', (e) => showErr(e.message || String(e)));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); showErr('がめんの じゅんびが とぎれました（iPadの メモリ不足かも）。ページを よみこみなおしてください'); }, false);
  canvas.addEventListener('webglcontextrestored', () => { const el = document.getElementById('errBox'); if (el) el.remove(); }, false);
  // おもいときは 自動で 画面の こまかさを 下げる
  let prNow = Math.min(window.devicePixelRatio || 1, 1.5), slowSum = 0, slowN = 0;
  function autoQuality(dt) {
    slowSum += dt; slowN++;
    if (slowN >= 90) {
      const avg = slowSum / slowN;
      if (avg > 1 / 38 && prNow > 0.9) { prNow = Math.max(0.85, prNow - 0.2); renderer.setPixelRatio(prNow); resize(); }
      slowSum = 0; slowN = 0;
    }
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1.2 ? 72 : 60;
    camera.updateProjectionMatrix();
    const portraitPhone = h > w && w < 600;
    $('rotate').classList.toggle('hide', !portraitPhone);
  }
  window.addEventListener('resize', () => { resize(); stickHome(); });

  // ================= ゲームの状態 =================
  const G = {
    mode: 'title', stage: 0, story: false, diff: 'normal', sound: true,
    score: 0, stageScore: 0, time: 0, continues: 0, clock: 0,
    hitstop: 0, slow: 1, slowT: 0, shake: 0, paused: false,
  };
  const easy = () => G.diff === 'easy';

  // ================= 音（シンセで鳴らす） =================
  let AC = null;
  function audio() {
    if (!G.sound) return null;
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  function tone(freq, dur, type, vol, slide) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, a.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), a.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.12, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + dur + 0.02);
  }
  let noiseBuf = null;
  function noise(dur, vol, hp, lp) {
    const a = audio(); if (!a) return;
    if (!noiseBuf) {
      noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = a.createBufferSource(); s.buffer = noiseBuf;
    const f1 = a.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp || 200;
    const f2 = a.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp || 8000;
    const g = a.createGain();
    g.gain.setValueAtTime(vol || 0.2, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
    s.connect(f1); f1.connect(f2); f2.connect(g); g.connect(a.destination);
    s.start(); s.stop(a.currentTime + dur + 0.02);
  }
  // フィルターの周波数を うごかす ノイズ（風を切る音）
  function sweep(dur, vol, f0, f1, q, delay) {
    const a = audio(); if (!a) return;
    if (!noiseBuf) noise(0.001, 0.0001);
    const t0 = a.currentTime + (delay || 0);
    const s = a.createBufferSource(); s.buffer = noiseBuf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1.2;
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(a.destination);
    s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
  }
  // 金属が ひびく音（シャキーン）
  function ring(freqs, dur, vol) {
    const a = audio(); if (!a) return;
    freqs.forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, a.currentTime);
      g.gain.exponentialRampToValueAtTime(vol / (i + 1), a.currentTime + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur / (1 + i * 0.4));
      o.connect(g); g.connect(a.destination);
      o.start(); o.stop(a.currentTime + dur + 0.05);
    });
  }
  const SFX = {
    // ソードをふる：ヒュンッ
    slash() { sweep(0.2, 0.35, 4200, 700, 1.4); },
    // ソードが当たる：ザシュッ＋シャキーン
    slashHit() { sweep(0.12, 0.45, 2200, 500, 0.8); tone(140, 0.12, 'sine', 0.22, 60); ring([2350, 3420, 5150], 0.35, 0.05); },
    shot() { noise(0.25, 0.3, 80, 1200); tone(160, 0.2, 'sine', 0.2, 50); },
    hit() { tone(110, 0.18, 'sine', 0.28, 45); noise(0.18, 0.25, 60, 1400); },
    weak() { ring([1568, 2093, 3136], 0.45, 0.07); },
    kabutoCharge() { ring([1046, 1568], 0.3, 0.05); sweep(0.3, 0.25, 600, 3500, 2); },
    kabutoHit() { tone(70, 0.7, 'sine', 0.4, 28); noise(0.7, 0.4, 30, 1500); sweep(0.4, 0.4, 3000, 300, 0.8); ring([1318, 1975, 2637], 0.8, 0.06); },
    empty() { tone(260, 0.08, 'square', 0.06); setTimeout(() => tone(200, 0.1, 'square', 0.06), 90); },
    boom() { noise(0.6, 0.35, 40, 900); tone(90, 0.5, 'sine', 0.25, 30); },
    jump() { tone(300, 0.15, 'triangle', 0.1, 600); },
    hurt() { tone(220, 0.25, 'sawtooth', 0.14, 90); noise(0.15, 0.2, 200, 3000); },
    warn() { tone(660, 0.18, 'square', 0.1); setTimeout(() => tone(660, 0.18, 'square', 0.1), 260); },
    rage() { tone(120, 0.7, 'sawtooth', 0.15, 60); },
    clear() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.14), i * 130)); },
    tick() { tone(1000, 0.05, 'square', 0.06); },
    ok() { tone(784, 0.1, 'triangle', 0.12); setTimeout(() => tone(1046, 0.15, 'triangle', 0.12), 90); },
  };

  // ================= 入力 =================
  const inp = { x: 0, y: 0, jump: false, atk: false, jumpP: false, atkP: false, touchStick: false };
  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (e.repeat) { keys[e.code] = true; return; }
    keys[e.code] = true;
    if (e.code === 'Space') { inp.jump = true; inp.jumpP = true; e.preventDefault(); }
    if (e.code === 'KeyJ' || e.code === 'KeyK' || e.code === 'Enter') { inp.atk = true; inp.atkP = true; }
    if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
    audio();
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'Space') inp.jump = false;
    if (e.code === 'KeyJ' || e.code === 'KeyK' || e.code === 'Enter') inp.atk = false;
  });
  function keyAxes() {
    let x = 0, y = 0;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) y += 1;
    if (keys.KeyS || keys.ArrowDown) y -= 1;
    const l = Math.hypot(x, y);
    return l > 1 ? [x / l, y / l] : [x, y];
  }

  // スティック（さわった所に出る）
  const zone = $('stickZone'), base = $('stickBase'), knob = $('stickKnob');
  let stickId = null, sx = 0, sy = 0;
  function stickHome() {
    const r = zone.getBoundingClientRect();
    base.style.left = Math.min(150, r.width * 0.4) + 'px';
    base.style.top = (r.height - Math.min(150, r.height * 0.4)) + 'px';
    knob.style.transform = 'translate(0,0)';
  }
  zone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    e.preventDefault();
    stickId = e.pointerId;
    try { zone.setPointerCapture(e.pointerId); } catch (_) { /* なし */ }
    const r = zone.getBoundingClientRect();
    sx = e.clientX; sy = e.clientY;
    base.style.left = (sx - r.left) + 'px';
    base.style.top = (sy - r.top) + 'px';
    inp.touchStick = true;
    audio();
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    const R = base.offsetWidth * 0.42;
    let dx = e.clientX - sx, dy = e.clientY - sy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    inp.x = dx / R; inp.y = -dy / R;
  });
  const stickEnd = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null; inp.x = 0; inp.y = 0; inp.touchStick = false;
    stickHome();
  };
  zone.addEventListener('pointerup', stickEnd);
  zone.addEventListener('pointercancel', stickEnd);

  function bindBtn(el, key) {
    const ids = new Set();
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* なし */ }
      ids.add(e.pointerId);
      inp[key] = true; inp[key + 'P'] = true;
      el.classList.add('down');
      audio();
    });
    const up = (e) => {
      ids.delete(e.pointerId);
      if (ids.size === 0) { inp[key] = false; el.classList.remove('down'); }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  bindBtn($('btnJump'), 'jump');
  bindBtn($('btnAtk'), 'atk');
  $('btnPause').addEventListener('pointerdown', (e) => { e.preventDefault(); togglePause(); });
  // iPadのダブルタップ拡大・ピンチを止める
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouchEnd < 350 && !e.target.closest('.ui')) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });

  // ================= つぶ（エフェクト） =================
  const partGeo = new T.BoxGeometry(1, 1, 1);
  const parts = [];
  for (let i = 0; i < 260; i++) {
    const m = new T.Mesh(partGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
    m.visible = false;
    scene.add(m);
    parts.push({ m, v: new V3(), life: 0, max: 1, g: 0, s: 1, on: false, o: null });
  }
  let partIdx = 0;
  // opt: { streak: 速さの向きに のびる火花, grow: けむりのように ふくらむ, dir: とぶ向き }
  function burst(pos, color, n, speed, size, life, grav, opt) {
    for (let i = 0; i < n; i++) {
      const p = parts[partIdx++ % parts.length];
      p.on = true; p.m.visible = true; p.o = opt || null;
      p.m.material.blending = opt && opt.add ? T.AdditiveBlending : T.NormalBlending;
      p.m.position.copy(pos);
      p.v.set(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize();
      if (opt && opt.dir) p.v.multiplyScalar(0.55).add(opt.dir).normalize();
      p.v.multiplyScalar(speed * rnd(0.4, 1));
      p.life = p.max = life * rnd(0.6, 1);
      p.g = grav == null ? 12 : grav;
      p.s = size * rnd(0.6, 1.2);
      p.m.material.color.set(color);
      p.m.rotation.set(rnd(0, 3), rnd(0, 3), 0);
    }
  }
  function updateParts(dt) {
    parts.forEach((p) => {
      if (!p.on) return;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; p.m.visible = false; return; }
      p.v.y -= p.g * dt;
      p.m.position.addScaledVector(p.v, dt);
      if (p.m.position.y < 0.05) { p.m.position.y = 0.05; p.v.y *= -0.3; p.v.x *= 0.7; p.v.z *= 0.7; }
      const k = p.life / p.max;
      if (p.o && p.o.streak) {
        p.m.lookAt(p.m.position.x + p.v.x, p.m.position.y + p.v.y, p.m.position.z + p.v.z);
        const L = Math.min(2.5, p.v.length() * 0.06);
        p.m.scale.set(p.s * 0.35 * k, p.s * 0.35 * k, p.s * 0.3 + L * k);
      } else if (p.o && p.o.grow) {
        p.v.multiplyScalar(Math.pow(0.3, dt));
        p.m.scale.setScalar(p.s * (1 + (1 - k) * 2.2));
        p.m.rotation.y += dt;
      } else {
        p.m.scale.setScalar(p.s * (0.3 + 0.7 * k));
        p.m.rotation.x += dt * 5;
      }
      p.m.material.opacity = Math.min(1, k * 1.5) * (p.o && p.o.grow ? 0.5 : 1);
    });
  }
  // 地面にひろがる輪
  const rings = [];
  function shockRing(pos, r, color) {
    const m = new T.Mesh(new T.RingGeometry(0.8, 1, 40), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.12, pos.z);
    scene.add(m);
    rings.push({ m, t: 0, r });
  }
  function updateRings(dt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const R = rings[i];
      R.t += dt;
      const k = R.t / 0.5;
      R.m.scale.setScalar(0.5 + R.r * k);
      R.m.material.opacity = 0.8 * (1 - k);
      if (k >= 1) { scene.remove(R.m); R.m.geometry.dispose(); R.m.material.dispose(); rings.splice(i, 1); }
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      const F = fx[i];
      F.t += dt;
      const k = Math.min(1, F.t / F.dur);
      F.up(k, dt);
      if (k >= 1) { scene.remove(F.obj); if (F.obj.geometry && !F.keepGeo) F.obj.geometry.dispose(); if (F.obj.material) F.obj.material.dispose(); fx.splice(i, 1); }
    }
  }

  // ---------- 光るエフェクト ----------
  const fx = [];
  function makeGlowTex(star) {
    const [c, ctx] = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; return [cv, cv.getContext('2d')]; })();
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(star ? 0.12 : 0.25, 'rgba(255,255,255,0.8)');
    g.addColorStop(star ? 0.3 : 0.6, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    if (star) {
      // 十字の キラッ
      ctx.globalCompositeOperation = 'lighter';
      [[128, 6], [6, 128]].forEach(([w, h]) => {
        const lg = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        lg.addColorStop(0, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg; ctx.fillRect(64 - w / 2, 64 - h / 2, w, h);
      });
    }
    return new T.CanvasTexture(c);
  }
  const GLOW = makeGlowTex(false), STAR = makeGlowTex(true);
  function flash(pos, color, size, dur, star) {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: star ? STAR : GLOW, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, depthTest: !star }));
    sp.position.copy(pos);
    sp.renderOrder = 20;
    scene.add(sp);
    const rot = rnd(0, 3);
    fx.push({ obj: sp, t: 0, dur: dur || 0.25, up(k) {
      sp.scale.setScalar(size * (0.35 + 0.65 * Math.sqrt(k)) * (star ? 1.6 - k * 0.6 : 1));
      sp.material.opacity = 1 - k * k;
      sp.material.rotation = rot + k * 0.6;
    } });
  }
  // ソードの きどう（三日月）
  const arcGeo = new T.RingGeometry(1.5, 2.6, 28, 1, -1.3, 2.6);
  function slashArc(pos, yaw, tilt, color) {
    const m = new T.Mesh(arcGeo, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false }));
    const holder = new T.Group();
    holder.position.copy(pos);
    holder.rotation.set(0, yaw, 0);
    m.rotation.set(-Math.PI / 2 + tilt, 0, Math.PI / 2);
    holder.add(m);
    scene.add(holder);
    fx.push({ obj: holder, keepGeo: true, t: 0, dur: 0.22, up(k) {
      holder.scale.setScalar(1 + k * 0.35);
      m.rotation.z = Math.PI / 2 - (k - 0.5) * 0.9;
      m.material.opacity = 0.9 * (1 - k);
    } });
    fx[fx.length - 1].obj.material = m.material;
  }
  // 光の柱（かぶとわり）
  function pillar(pos, color, r, h) {
    const m = new T.Mesh(new T.CylinderGeometry(r, r * 1.4, h, 20, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false }));
    m.position.set(pos.x, h / 2, pos.z);
    scene.add(m);
    fx.push({ obj: m, t: 0, dur: 0.7, up(k) {
      m.scale.set(1 + k * 0.6, 0.2 + Math.min(1, k * 4) * 0.8, 1 + k * 0.6);
      m.position.y = m.scale.y * h / 2;
      m.material.opacity = 0.8 * (1 - k);
    } });
  }
  // 当たったときの まとめ
  function hitFx(pos, kind, weak) {
    const col = kind === 'baz' ? 0xffa040 : kind === 'kabuto' ? 0x9be8ff : 0xcff6ff;
    flash(pos, weak ? 0xffe14a : col, kind === 'kabuto' ? 9 : kind === 'sword' ? 5 : 4, 0.22, true);
    flash(pos, weak ? 0xffb020 : col, kind === 'kabuto' ? 12 : 6, 0.3);
    burst(pos, weak ? 0xffe680 : col, kind === 'kabuto' ? 30 : 16, kind === 'kabuto' ? 26 : 18, 0.35, 0.35, 10, { streak: true, add: true });
    if (kind === 'baz') burst(pos, 0x55504a, 8, 3, 1.0, 0.9, -2, { grow: true });
  }

  // ================= 数字のポップ =================
  const popsEl = $('pops');
  const pops = [];
  function popup(pos, text, cls, sub) {
    const d = document.createElement('div');
    d.className = 'pop ' + (cls || '');
    d.innerHTML = sub ? `${sub}<span>${text}</span>` : text;
    popsEl.appendChild(d);
    pops.push({ d, p: pos.clone(), t: 0 });
  }
  const tmpV = new V3();
  function updatePops(dt) {
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = pops.length - 1; i >= 0; i--) {
      const P = pops[i];
      P.t += dt;
      P.p.y += dt * 1.5;
      tmpV.copy(P.p).project(camera);
      P.d.style.left = ((tmpV.x + 1) / 2 * w) + 'px';
      P.d.style.top = ((1 - tmpV.y) / 2 * h) + 'px';
      P.d.style.opacity = String(Math.max(0, 1 - Math.max(0, P.t - 0.6) / 0.4));
      if (tmpV.z > 1 || P.t > 1) { P.d.remove(); pops.splice(i, 1); }
    }
  }
  let bannerT = 0;
  function banner(html, sec, danger) {
    const b = $('banner');
    b.innerHTML = html;
    b.classList.add('on');
    b.classList.toggle('danger', !!danger);
    bannerT = sec || 1.6;
  }

  // ================= テクスチャ（コードで描く） =================
  const TEXC = {};
  function seeded(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
  function canv(S) { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; }
  // つなげても境目が出ないように、はしをまわりこませて描く
  function wrap(ctx, S, fn) { for (let dx = -S; dx <= S; dx += S) for (let dy = -S; dy <= S; dy += S) { ctx.save(); ctx.translate(dx, dy); fn(); ctx.restore(); } }
  function blobs(ctx, S, R, n, cols, r0, r1, alpha) {
    for (let i = 0; i < n; i++) {
      const x = R() * S, y = R() * S, r = r0 + R() * (r1 - r0), c = cols[Math.floor(R() * cols.length)];
      ctx.globalAlpha = alpha; ctx.fillStyle = c;
      wrap(ctx, S, () => { ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.6 + R() * 0.4), R() * 3, 0, 7); ctx.fill(); });
    }
    ctx.globalAlpha = 1;
  }
  function strokes(ctx, S, R, n, col, len, w, alpha, dirY) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = alpha; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = R() * S, y = R() * S, a = dirY ? -1.57 + (R() - 0.5) * 0.8 : R() * 6.28, l = len * (0.5 + R());
      wrap(ctx, S, () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); });
    }
    ctx.globalAlpha = 1;
  }
  function mkTex(name, S, rep, draw) {
    const key = name + rep;
    if (TEXC[key]) return TEXC[key];
    const [c, ctx] = canv(S);
    draw(ctx, S, seeded(name.length * 977 + S));
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    if (Array.isArray(rep)) t.repeat.set(rep[0], rep[1]); else t.repeat.set(rep, rep);
    TEXC[key] = t;
    return t;
  }
  const TEXDEF = {
    practice(ctx, S, R) {
      ctx.fillStyle = '#7fa36a'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'; ctx.fillRect(0, i * S / 4, S, S / 4); }   // しばかりの しま
      blobs(ctx, S, R, 140, ['#6c9658', '#90b678', '#6a9157', '#86ad70'], 6, 26, 0.35);
      strokes(ctx, S, R, 900, '#5c8449', 9, 1.6, 0.45, true);
      strokes(ctx, S, R, 500, '#a6c78a', 8, 1.4, 0.4, true);
    },
    swamp(ctx, S, R) {
      // ぬかるんだ どろ＋こけ
      ctx.fillStyle = '#4a4630'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 160, ['#3b3824', '#57523a', '#40462a', '#4f4a33', '#353a26'], 8, 40, 0.45);
      blobs(ctx, S, R, 60, ['#2c3a2a', '#26352c'], 6, 22, 0.55);   // しめった くぼみ
      blobs(ctx, S, R, 90, ['#5d6e34', '#6b7c3a', '#4f6430'], 2, 8, 0.55); // こけ
      strokes(ctx, S, R, 260, '#2a2618', 12, 1.6, 0.35, false);
      strokes(ctx, S, R, 300, '#6e7a3c', 6, 1.2, 0.45, true);         // かれ草
    },
    water(ctx, S, R) {
      // にごった 水＋うきくさ
      ctx.fillStyle = '#2b3f30'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 50, ['#24382a', '#33493a', '#2f4532'], 20, 60, 0.4);
      blobs(ctx, S, R, 70, ['#5f7f34', '#6f8f3c', '#4f6f2c'], 6, 22, 0.35);
      blobs(ctx, S, R, 900, ['#7fa040', '#8fb048', '#6a8a36'], 1, 3, 0.75);
    },
    wood(ctx, S, R) {
      ctx.fillStyle = '#8a6a44'; ctx.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += S / 6) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, y, S, 4); }
      strokes(ctx, S, R, 400, '#5e4528', 40, 1.2, 0.4, false);
      blobs(ctx, S, R, 40, ['#6e5232', '#9a7a50'], 4, 16, 0.4);
    },
    bark(ctx, S, R) {
      ctx.fillStyle = '#3c3428'; ctx.fillRect(0, 0, S, S);
      strokes(ctx, S, R, 500, '#22201a', 40, 2.4, 0.6, true);
      strokes(ctx, S, R, 300, '#5a5040', 30, 1.4, 0.4, true);
      blobs(ctx, S, R, 50, ['#4a5a30'], 4, 14, 0.4);
    },
    factory(ctx, S, R) {
      ctx.fillStyle = '#5d636b'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 80, ['#555b63', '#676d75', '#4f555d'], 10, 40, 0.3);
      blobs(ctx, S, R, 14, ['#2e2f30', '#3a3530'], 10, 34, 0.35);   // あぶらの しみ
      blobs(ctx, S, R, 30, ['#7a5a40'], 2, 8, 0.35);                // さび
      strokes(ctx, S, R, 160, '#8c929a', 30, 1, 0.25, false);
      const P = S / 4;
      ctx.strokeStyle = '#2b2f35'; ctx.lineWidth = 4;
      for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * P, 0); ctx.lineTo(i * P, S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * P); ctx.lineTo(S, i * P); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { ctx.strokeRect(i * P + 5, j * P + 5, P - 10, P - 10); }
      ctx.fillStyle = '#2b2f35';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) [[14, 14], [P - 14, 14], [14, P - 14], [P - 14, P - 14]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(i * P + x, j * P + y, 3.2, 0, 7); ctx.fill(); });
    },
    ice(ctx, S, R) {
      // 風で できた 雪のもよう＋青いかげ
      ctx.fillStyle = '#dbe5ee'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 120, ['#c9d6e3', '#eef4f9', '#b9cadb', '#d3dfea'], 14, 60, 0.45);
      ctx.lineCap = 'round';
      for (let i = 0; i < 70; i++) {
        const x = R() * S, y = R() * S, l = 30 + R() * 90, w = 3 + R() * 7;
        ctx.globalAlpha = 0.35; ctx.strokeStyle = R() < 0.5 ? '#a9bfd4' : '#f7fbff'; ctx.lineWidth = w;
        wrap(ctx, S, () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - 6, x + l, y + 2); ctx.stroke(); });
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#8eaecb'; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.55;
      for (let i = 0; i < 10; i++) {
        let x = R() * S, y = R() * S, a = R() * 6.28;
        const pts = [[x, y]];
        for (let k = 0; k < 6; k++) { a += (R() - 0.5) * 1.2; x += Math.cos(a) * 26; y += Math.sin(a) * 26; pts.push([x, y]); }
        wrap(ctx, S, () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach((q) => ctx.lineTo(q[0], q[1])); ctx.stroke(); });
      }
      ctx.globalAlpha = 1;
      blobs(ctx, S, R, 120, ['#ffffff'], 1, 2.5, 0.9);
    },
    rock(ctx, S, R) {
      ctx.fillStyle = '#c9c9c9'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 90, ['#b4b4b4', '#dcdcdc', '#a6a6a6'], 6, 30, 0.5);
      strokes(ctx, S, R, 40, '#808080', 40, 1.6, 0.6, false);
    },
    corrugated(ctx, S, R) {
      ctx.fillStyle = '#e8e8e8'; ctx.fillRect(0, 0, S, S);
      for (let x = 0; x < S; x += 16) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x, 0, 5, S); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 8, 0, 3, S); }
      blobs(ctx, S, R, 50, ['#cfcfcf', '#f4f4f4'], 8, 24, 0.4);
      strokes(ctx, S, R, 40, '#9a9a9a', 20, 1, 0.3, true);
    },
    frost(ctx, S, R) {
      ctx.fillStyle = '#d8e4ee'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 100, ['#c4d6e6', '#eaf4fc', '#b8cde0'], 8, 36, 0.5);
      strokes(ctx, S, R, 60, '#8fb3d0', 34, 1.4, 0.5, true);
    },
  };
  const getTex = (name, rep) => mkTex(name, 512, rep, TEXDEF[name]);

  // ================= ステージの地面と景色 =================
  let arena = null;
  const THEMES = {
    practice: { top: 0x5fa8e0, hor: 0xcfe6f5, fog: [60, 170], hemi: [0xffffff, 0x4a5868, 0.95], sun: [0xffffff, 0.85] },
    swamp: { top: 0x4e6858, hor: 0x9aa98c, fog: [18, 95], hemi: [0xd8e8c8, 0x3a4028, 0.85], sun: [0xfff0c8, 0.7] },
    factory: { top: 0x4f5963, hor: 0xa3acb4, fog: [45, 140], hemi: [0xe8eef4, 0x40464e, 0.9], sun: [0xfff4e0, 0.8] },
    ice: { top: 0x587a9c, hor: 0xbccbd8, fog: [22, 105], hemi: [0xd8e8ff, 0x6a7a8c, 0.8], sun: [0xe8f0ff, 0.75] },
  };
  function M(color, o) { return new T.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.8 }, o || {})); }
  // 空（上と地平線の グラデーション）
  const skyMat = new T.ShaderMaterial({
    uniforms: { top: { value: new T.Color() }, hor: { value: new T.Color() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vP; void main(){ float h = normalize(vP).y; float k = smoothstep(-0.05, 0.55, h); gl_FragColor = vec4(mix(hor, top, k), 1.0); }',
    side: T.BackSide, depthWrite: false, fog: false,
  });
  const sky = new T.Mesh(new T.SphereGeometry(400, 24, 12), skyMat);
  sky.renderOrder = -10;
  scene.add(sky);
  function buildArena(theme) {
    if (arena) {
      scene.remove(arena);
      arena.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    arena = new T.Group();
    arena.userData.anim = [];
    const th = THEMES[theme];
    skyMat.uniforms.top.value.set(th.top);
    skyMat.uniforms.hor.value.set(th.hor);
    scene.background = new T.Color(th.hor);
    scene.fog = new T.Fog(th.hor, th.fog[0], th.fog[1]);
    hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2];
    sun.color.set(th.sun[0]); sun.intensity = th.sun[1];
    const gTint = { practice: 0xffffff, swamp: 0xffffff, factory: 0xffffff, ice: 0xd8e2ec }[theme];
    const gRep = theme === 'factory' ? 20 : 40;
    const ground = new T.Mesh(new T.CircleGeometry(160, 48), new T.MeshStandardMaterial({ color: gTint, map: getTex(theme, gRep), roughness: theme === 'ice' ? 0.55 : 0.95, metalness: theme === 'factory' ? 0.25 : 0 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    arena.add(ground);
    // うごける範囲の線
    const edge = new T.Mesh(new T.RingGeometry(ARENA_R + 0.6, ARENA_R + 1.2, 64), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 }));
    edge.rotation.x = -Math.PI / 2; edge.position.y = 0.03;
    arena.add(edge);
    const add = (m, x, y, z) => { m.position.set(x, y, z); arena.add(m); m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return m; };
    const ringProps = (n, fn, r0, r1) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rnd(-0.08, 0.08); const r = ARENA_R + rnd(r0 || 4, r1 || 14); fn(Math.cos(a) * r, Math.sin(a) * r, i); } };
    const inside = (r0, r1) => { const a = rnd(0, 6.28), r = rnd(r0, r1); return [Math.cos(a) * r, Math.sin(a) * r]; };
    // ただよう もや・ゆき（板を カメラに向ける）
    function mists(n, color, op, size, y0, y1, speed) {
      for (let i = 0; i < n; i++) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: op, depthWrite: false, fog: true }));
        const [x, z] = inside(0, 60);
        sp.position.set(x, rnd(y0, y1), z);
        sp.scale.set(size * rnd(0.7, 1.3), size * rnd(0.25, 0.45), 1);
        arena.add(sp);
        const vx = speed * rnd(0.6, 1.2), vz = speed * rnd(-0.3, 0.3);
        arena.userData.anim.push((dt) => {
          sp.position.x += vx * dt; sp.position.z += vz * dt;
          if (sp.position.x > 65) sp.position.x -= 130;
        });
      }
    }
    if (theme === 'practice') {
      ringProps(26, (x, z) => { const h = rnd(3, 7); add(new T.Mesh(new T.ConeGeometry(rnd(1.5, 2.5), h, 6), M(0x3f8a4a)), x, h / 2, z); });
    } else if (theme === 'swamp') {
      // にごった 水たまり（大きめ）＋うきくさ
      const wMat = new T.MeshStandardMaterial({ color: 0xffffff, map: getTex('water', 6), roughness: 0.12, metalness: 0.35 });
      for (let i = 0; i < 14; i++) {
        const r = rnd(5, 12);
        const geo = new T.CircleGeometry(r, 14);
        const pos = geo.attributes.position;
        for (let k = 1; k < pos.count; k++) { const f = rnd(0.75, 1.15); pos.setX(k, pos.getX(k) * f); pos.setY(k, pos.getY(k) * f); }
        const w = new T.Mesh(geo, wMat);
        w.rotation.x = -Math.PI / 2;
        w.receiveShadow = true;
        const [x, z] = i < 4 ? inside(30, 42) : inside(10, 40);
        w.position.set(x, 0.04 + i * 0.003, z);
        arena.add(w);
        // はす の 葉
        for (let k = 0; k < 5; k++) {
          const lp = new T.Mesh(new T.CircleGeometry(rnd(0.5, 1.0), 10, 0.4, 5.6), M(0x4f7a2c, { side: T.DoubleSide }));
          lp.rotation.set(-Math.PI / 2, 0, rnd(0, 6.28));
          const a = rnd(0, 6.28), rr = rnd(0, r * 0.7);
          lp.position.set(x + Math.cos(a) * rr, 0.1 + i * 0.003, z + Math.sin(a) * rr);
          arena.add(lp);
        }
        // ぶくぶく あわ
        arena.userData.anim.push(() => { if (Math.random() < 0.012) burst(new V3(x + rnd(-r, r) * 0.5, 0.15, z + rnd(-r, r) * 0.5), 0xa8c090, 3, 1.2, 0.16, 0.9, -1.5); });
      }
      // かれた木（まわり）
      ringProps(16, (x, z) => {
        const g = new T.Group();
        const h = rnd(8, 14);
        const bark = M(0x6a5a48, { map: getTex('bark', [1, 2]) });
        const trunk = new T.Mesh(new T.CylinderGeometry(0.35, 0.9, h, 7), bark); trunk.position.y = h / 2; g.add(trunk);
        for (let k = 0; k < 3; k++) {
          const br = new T.Mesh(new T.CylinderGeometry(0.12, 0.3, h * 0.45, 5), bark);
          br.position.set(0, h * rnd(0.55, 0.85), 0);
          br.rotation.set(rnd(-0.9, 0.9), rnd(0, 6), rnd(0.6, 1.1) * (k % 2 ? 1 : -1));
          br.translateY(h * 0.2);
          g.add(br);
        }
        for (let k = 0; k < 4; k++) { const moss = new T.Mesh(new T.ConeGeometry(0.25, rnd(1.5, 3), 4), M(0x5f7040)); moss.rotation.x = Math.PI; moss.position.set(rnd(-1.5, 1.5), h * rnd(0.6, 0.8), rnd(-1.5, 1.5)); g.add(moss); }
        g.rotation.z = rnd(-0.15, 0.15);
        add(g, x, 0, z);
      }, 2, 16);
      ringProps(24, (x, z, i) => {
        if (i % 2) { const h = rnd(1.5, 3.5); add(new T.Mesh(new T.DodecahedronGeometry(h, 0), M(0x5d5848, { map: getTex('rock', 2) })), x, h * 0.3, z); }
      }, 1, 8);
      // ガマ（茶色の ほ）
      for (let i = 0; i < 26; i++) {
        const [cx, cz] = inside(8, 42);
        for (let k = 0; k < 6; k++) {
          const h = rnd(1.4, 2.6), x = cx + rnd(-1.2, 1.2), z = cz + rnd(-1.2, 1.2);
          const st = new T.Mesh(new T.CylinderGeometry(0.03, 0.05, h, 3), M(0x6f7f3a)); st.position.set(x, h / 2, z); arena.add(st);
          const hd = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.45, 5), M(0x5a3a22)); hd.position.set(x, h + 0.1, z); arena.add(hd);
        }
      }
      mists(26, 0xc8d4b8, 0.35, 22, 0.5, 3.5, 1.2);
    } else if (theme === 'factory') {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const s2 = new T.Mesh(new T.BoxGeometry(2.2, 0.06, 0.8), M(i % 2 ? 0x222222 : 0xd8ae22));
        s2.rotation.y = -a; s2.position.set(Math.cos(a) * (ARENA_R + 2.5), 0.05, Math.sin(a) * (ARENA_R + 2.5)); arena.add(s2);
      }
      // おちついた色の コンテナ
      const cols = [0x5d6f7c, 0x7f5240, 0x66704f, 0x8c7b5c, 0x6b6f73];
      ringProps(22, (x, z, i) => {
        const c = new T.Mesh(new T.BoxGeometry(6, 5, 12), M(cols[i % cols.length], { map: getTex('corrugated', [3, 1]), roughness: 0.7 }));
        c.rotation.y = Math.atan2(x, z); add(c, x, 2.5, z);
        if (i % 3 === 1) { const c2 = new T.Mesh(c.geometry.clone(), M(cols[(i + 2) % cols.length], { map: getTex('corrugated', [3, 1]), roughness: 0.7 })); c2.rotation.y = c.rotation.y + 0.08; add(c2, x, 7.5, z); }
      });
      // 木の箱と ドラム缶
      ringProps(18, (x, z, i) => {
        const k = 0.92;
        if (i % 2) { for (let j = 0; j < 3; j++) { const b = new T.Mesh(new T.BoxGeometry(1.8, 1.8, 1.8), M(0x9a7a50, { map: getTex('wood', 1) })); b.rotation.y = rnd(0, 1); add(b, x * k + rnd(-1.5, 1.5), 0.9 + (j === 2 ? 1.8 : 0), z * k + rnd(-1.5, 1.5)); } }
        else { for (let j = 0; j < 3; j++) { const d = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 1.6, 12), M(j % 2 ? 0x8a3a28 : 0x3f5868, { roughness: 0.5, metalness: 0.4 })); add(d, x * k + rnd(-1.4, 1.4), 0.8, z * k + rnd(-1.4, 1.4)); } }
      }, 0, 2);
      // 柱と 天井クレーン（シルエット）
      const steel = M(0x4c535b, { metalness: 0.5, roughness: 0.5 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.2; add(new T.Mesh(new T.BoxGeometry(1.6, 34, 1.6), steel), Math.cos(a) * 62, 17, Math.sin(a) * 62); }
      [-20, 20].forEach((z) => { const beam = new T.Mesh(new T.BoxGeometry(130, 1.6, 1.2), steel); beam.position.set(0, 32, z); arena.add(beam); });
      const crane = new T.Mesh(new T.BoxGeometry(2.2, 1.4, 44), M(0xb08a20, { metalness: 0.3 })); crane.position.set(10, 30.8, 0); crane.userData.noMerge = true; arena.add(crane);
      arena.userData.anim.push((dt) => { crane.position.x = Math.sin(G.clock * 0.08) * 40; });
      // ゆかの 黄色い線
      [[-30, 0, 0.6, 50], [30, 0, 0.6, 50], [0, -30, 50, 0.6], [0, 30, 50, 0.6]].forEach(([x, z, w, d]) => { const l = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ color: 0xc8a020, transparent: true, opacity: 0.55 })); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.03, z); arena.add(l); });
      mists(10, 0xb8bec4, 0.18, 30, 2, 8, 0.6);
    } else if (theme === 'ice') {
      // 雪をかぶった 黒い岩
      ringProps(28, (x, z, i) => {
        const g = new T.Group();
        const h = rnd(5, 14);
        const rock = new T.Mesh(new T.DodecahedronGeometry(h * 0.6, 0), M(0x4f5a66, { map: getTex('rock', 2) }));
        rock.scale.y = rnd(1.1, 1.8); rock.position.y = h * 0.4; g.add(rock);
        const cap = new T.Mesh(new T.DodecahedronGeometry(h * 0.5, 0), M(0xeef4fa));
        cap.scale.set(1.05, 0.35, 1.05); cap.position.y = h * 0.4 + h * 0.6 * rock.scale.y * 0.55; g.add(cap);
        g.rotation.y = rnd(0, 6);
        add(g, x, 0, z);
      }, 3, 16);
      // 光る 氷のはしら
      ringProps(14, (x, z) => {
        const h = rnd(6, 12);
        const m = new T.Mesh(new T.OctahedronGeometry(h * 0.45, 0), M(0x7fc8f0, { roughness: 0.1, metalness: 0.2, emissive: 0x2a8ac0, emissiveIntensity: 0.45, transparent: true, opacity: 0.92 }));
        m.scale.y = 2; m.rotation.set(rnd(-0.25, 0.25), rnd(0, 3), rnd(-0.25, 0.25));
        add(m, x * 0.97, h * 0.5, z * 0.97);
      }, 0, 6);
      for (let i = 0; i < 18; i++) { const [x, z] = inside(8, 42); const h = rnd(0.6, 1.8); const m = add(new T.Mesh(new T.OctahedronGeometry(h * 0.4, 0), M(0x9fd8ff, { roughness: 0.1, emissive: 0x2a7ab0, emissiveIntensity: 0.25 })), x, h * 0.3, z); m.scale.y = 1.7; m.rotation.z = rnd(-0.4, 0.4); }
      // ふぶき：つぶ＋すじ
      const n = 1600, arr = new Float32Array(n * 3), spd = new Float32Array(n);
      for (let i = 0; i < n; i++) { arr[i * 3] = rnd(-45, 45); arr[i * 3 + 1] = rnd(0, 26); arr[i * 3 + 2] = rnd(-45, 45); spd[i] = rnd(0.7, 1.3); }
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(arr, 3));
      const snow = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0.9, depthWrite: false }));
      snow.frustumCulled = false;
      arena.add(snow);
      const ns = 160, la = new Float32Array(ns * 6);
      const sl = new T.BufferGeometry(); sl.setAttribute('position', new T.BufferAttribute(la, 3));
      const streaks = new T.LineSegments(sl, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }));
      streaks.frustumCulled = false;
      arena.add(streaks);
      const sp0 = []; for (let i = 0; i < ns; i++) sp0.push([rnd(-40, 40), rnd(0.3, 14), rnd(-40, 40), rnd(2.5, 6)]);
      arena.userData.anim.push((dt) => {
        const gust = 1 + 0.6 * Math.max(0, Math.sin(G.clock * 0.5));
        const wx = 16 * gust, wz = 5 * gust;
        const cx = camera.position.x, cz = camera.position.z;
        const a = sg.attributes.position;
        for (let i = 0; i < n; i++) {
          let x = a.getX(i) + wx * spd[i] * dt, y = a.getY(i) - 3 * spd[i] * dt, z = a.getZ(i) + wz * spd[i] * dt + Math.sin(G.clock * 2 + i) * dt;
          if (y < 0) y += 26;
          if (x - cx > 45) x -= 90; if (x - cx < -45) x += 90;
          if (z - cz > 45) z -= 90; if (z - cz < -45) z += 90;
          a.setXYZ(i, x, y, z);
        }
        a.needsUpdate = true;
        const b = sl.attributes.position;
        sp0.forEach((q, i) => {
          q[0] += wx * 2.2 * dt; q[2] += wz * 2.2 * dt;
          if (q[0] - cx > 40) { q[0] -= 80; q[1] = rnd(0.3, 14); q[2] = cz + rnd(-40, 40); }
          if (q[2] - cz > 40) q[2] -= 80; if (q[2] - cz < -40) q[2] += 80;
          const L = q[3] * gust;
          b.setXYZ(i * 2, q[0], q[1], q[2]);
          b.setXYZ(i * 2 + 1, q[0] - L * 0.95, q[1] + 0.15, q[2] - L * 0.3);
        });
        b.needsUpdate = true;
        streaks.material.opacity = 0.25 + 0.3 * (gust - 1);
      });
      mists(30, 0xffffff, 0.4, 26, 0.3, 3, 9);   // 地面を はう 雪けむり
    }
    // うごかない 景色は まとめて 1つに
    mergeMeshes(arena, { flatten: true });
    scene.add(arena);
  }


  // ================= 軽くする：うごかない パーツを まとめる =================
  // iPadは「パーツの数（描く回数）」が多いと 重くなる。三角形の数より こちらが きく。
  function matKey(m) {
    const c = (x) => (x ? x.getHexString() : '-');
    return [m.type, c(m.color), c(m.emissive), m.emissiveIntensity, m.roughness, m.metalness, m.flatShading, m.side, m.transparent, m.opacity, m.map ? m.map.uuid : '-', m.depthWrite, m.blending].join('|');
  }
  const mInv = new T.Matrix4(), mRel = new T.Matrix4();
  function mergeMeshes(root, opt) {
    opt = opt || {};
    const skip = opt.skip || new Set();
    const dyn = opt.dynamic || new Set();
    root.updateMatrixWorld(true);
    const groups = new Map();
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry || Array.isArray(o.material)) return;
      if (o.children.length || skip.has(o) || dyn.has(o) || !o.visible || (o.userData && o.userData.noMerge)) return;
      if (o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length) return;
      const g = o.geometry;
      const attrs = ['position', 'normal', 'uv', 'color'].filter((a) => g.attributes[a]).join(',');
      if (Object.keys(g.attributes).some((a) => !['position', 'normal', 'uv', 'color'].includes(a))) return;
      if (!g.attributes.position || !g.attributes.normal) return;
      const par = opt.flatten ? root : o.parent;
      const key = par.uuid + '#' + attrs + '#' + matKey(o.material);
      if (!groups.has(key)) groups.set(key, { par, attrs: attrs.split(','), list: [] });
      groups.get(key).list.push(o);
    });
    let saved = 0;
    groups.forEach(({ par, attrs, list }) => {
      if (list.length < 2) return;
      mInv.copy(par.matrixWorld).invert();
      const parts2 = list.map((o) => {
        let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        mRel.multiplyMatrices(mInv, o.matrixWorld);
        g.applyMatrix4(mRel);
        return g;
      });
      const total = parts2.reduce((n, g) => n + g.attributes.position.count, 0);
      const out = new T.BufferGeometry();
      attrs.forEach((a) => {
        const size = parts2[0].attributes[a].itemSize;
        const arr = new Float32Array(total * size);
        let off = 0;
        parts2.forEach((g) => { arr.set(g.attributes[a].array, off); off += g.attributes[a].count * size; });
        out.setAttribute(a, new T.BufferAttribute(arr, size));
      });
      out.computeBoundingSphere();
      const m = new T.Mesh(out, list[0].material);
      m.castShadow = list.some((o) => o.castShadow);
      m.receiveShadow = list.some((o) => o.receiveShadow);
      m.renderOrder = list[0].renderOrder;
      par.add(m);
      list.forEach((o) => { o.parent.remove(o); });
      parts2.forEach((g) => g.dispose());
      saved += list.length - 1;
    });
    return saved;
  }
  // ためしに 動かして、うごく パーツを みつける
  function findDynamic(model, exercise) {
    const meshes = [];
    model.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const snap = (o) => {
      const m = o.material || {};
      return [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z, o.visible,
        m.color ? m.color.getHex() : 0, m.emissive ? m.emissive.getHex() : 0, m.opacity, m.emissiveIntensity, o.geometry && o.geometry.attributes.position ? o.geometry.attributes.position.version : 0].map((v) => (typeof v === 'number' ? v.toFixed(4) : v)).join(',');
    };
    const base = new Map();
    meshes.forEach((o) => base.set(o, snap(o)));
    const dyn = new Set();
    for (let i = 0; i < 70; i++) {
      exercise(i);
      meshes.forEach((o) => { if (!dyn.has(o) && snap(o) !== base.get(o)) dyn.add(o); });
    }
    return dyn;
  }
  // parts に 名前がある ものは まとめない（ゲームや モデルが 直接 うごかす）
  function partRefs(parts) {
    const set = new Set();
    const walk = (v, d) => {
      if (!v || d > 4) return;
      if (v.isObject3D) { set.add(v); return; }
      if (Array.isArray(v)) v.forEach((x) => walk(x, d + 1));
      else if (typeof v === 'object') Object.values(v).forEach((x) => walk(x, d + 1));
    };
    walk(parts, 0);
    return set;
  }
  // モデルの中の ライトを はずす（光の計算が へって 軽くなる）
  function dropLights(model) {
    const ls = [];
    model.traverse((o) => { if (o.isLight) ls.push(o); });
    ls.forEach((l) => l.parent.remove(l));
  }
  function optimizeModel(model, exercise, reset) {
    dropLights(model);
    const dyn = findDynamic(model, exercise);
    if (reset) reset();
    model.userData.update(1000);
    return mergeMeshes(model, { dynamic: dyn, skip: partRefs(model.userData.parts) });
  }
  // ================= 主人公 =================
  const hero = Models.skater();
  hero.userData.mode = 'game';
  optimizeModel(hero, (i) => {
    const ip = hero.userData.input;
    ip.speed = (i % 20) / 20; ip.strafe = Math.sin(i * 0.7); ip.air = i % 30 > 15; ip.boost = i % 10 > 5 ? 1 : 0;
    if (i === 5 || i === 40) hero.userData.slash();
    hero.userData.update(i * 0.05);
  }, () => { Object.assign(hero.userData.input, { speed: 0, strafe: 0, air: false, boost: 0 }); });
  scene.add(hero);
  castAll(hero);
  const blob = (r) => { const m = new T.Mesh(new T.CircleGeometry(r, 20), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false })); m.rotation.x = -Math.PI / 2; scene.add(m); return m; };
  const heroShadow = blob(0.7);   // ジャンプ中の 位置が わかるように うすく のこす
  const P = {
    pos: new V3(), vel: new V3(), yaw: 0, hp: 100, max: 100, boost: 100,
    grounded: true, invuln: 0, hurtT: 0, down: false, downT: 0,
    dash: false, dashHold: 0, dashDir: new V3(), dashInv: 0,
    jumpHoldT: 0, flying: false,
    atkHoldT: 0, plunge: false, plungeArmed: false,
    swordT: -1, swordHit: false, swordCd: 0, bazCd: 0, kbT: 0,
    ammo: 5, ammoT: 0, combo: 0, lastSword: -9, kabuto: 0,
  };
  const AMMO_MAX = 5;
  const BASE_SPEED = 10, DASH_SPEED = 18, GRAV = 28;

  // ================= ボス共通 =================
  let boss = null;
  const tele = new T.Group();
  scene.add(tele);
  const projs = [];

  // 当たり判定の球をつける（obj のローカル座標 c、ローカル半径 r）
  function addHit(b, obj, c, r, weak) {
    const h = { obj, c: new V3().fromArray(c), r, weak: !!weak, w: new V3(), wr: 0 };
    b.hits.push(h);
    if (weak) {
      // じゃくてんの 光（からだの 一部が ぼうっと 光る）
      const mk = new T.Sprite(new T.SpriteMaterial({ map: GLOW, color: 0xffb020, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
      mk.renderOrder = 10;
      const holder = new T.Group();
      holder.position.copy(h.c);
      holder.add(mk);
      obj.add(holder);
      h.mk = mk; h.holder = holder;
    }
    if (DEBUG) {
      const s = new T.Mesh(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ color: weak ? 0xffff00 : 0xff00ff, wireframe: true }));
      scene.add(s); h.dbg = s;
    }
    return h;
  }
  const wsV = new V3();
  function updateHits(b) {
    b.model.updateMatrixWorld(true);
    b.hits.forEach((h) => {
      h.w.copy(h.c);
      h.obj.localToWorld(h.w);
      h.obj.getWorldScale(wsV);
      h.wr = h.r * wsV.x;
      if (h.mk) {
        const pulse = 0.5 + 0.5 * Math.sin(G.clock * 5);
        const s = (h.r * 3.2 * (0.85 + 0.25 * pulse));
        h.mk.scale.set(s, s, s);
        h.mk.material.opacity = 0.35 + 0.45 * pulse;
      }
      if (h.dbg) { h.dbg.position.copy(h.w); h.dbg.scale.setScalar(h.wr); }
    });
  }
  function nearestHit(b, p) {
    let best = null, bd = 1e9;
    b.hits.forEach((h) => { const d = h.w.distanceTo(p) - h.wr; if (d < bd) { bd = d; best = h; } });
    return { h: best, d: bd };
  }
  function weakHit(b) { return b.hits.find((h) => h.weak); }
  function bodyHit(b) { return b.hits[0]; }

  // マテリアルを複製して、光らせられるようにする
  function prepFlash(model) {
    const list = [];
    model.traverse((o) => {
      if (o.isMesh && o.material && o.material.emissive) {
        o.material = o.material.clone();
        list.push({ m: o.material, e: o.material.emissive.clone(), ei: o.material.emissiveIntensity });
      }
    });
    return list;
  }
  function setFlash(b, k, color) {
    b.mats.forEach((x) => {
      if (k <= 0.001) { x.m.emissive.copy(x.e); x.m.emissiveIntensity = x.ei; }
      else { x.m.emissive.copy(x.e).lerp(color, Math.min(1, k)); x.m.emissiveIntensity = Math.max(x.ei, k * 1.4); }
    });
    // じゃくてんの パーツは いつも 光らせる
    if (b.weakMats && !b.dead) {
      const pulse = 0.5 + 0.5 * Math.sin(G.clock * 5);
      b.weakMats.forEach((x) => { x.m.emissive.copy(x.e).lerp(WEAKC, 0.55 + 0.4 * pulse); x.m.emissiveIntensity = Math.max(x.m.emissiveIntensity, 0.5 + 0.6 * pulse); });
    }
  }
  const WEAKC = new T.Color(0xffa418);
  // じゃくてんの まわりの パーツを さがす
  const bsV = new V3();
  function findWeakMats(b) {
    const h = weakHit(b);
    if (!h) return [];
    const out = [];
    b.model.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      bsV.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
      if (bsV.distanceTo(h.w) < h.wr * 1.35) { const e = b.mats.find((x) => x.m === o.material); if (e) out.push(e); }
    });
    return out;
  }

  // ---------- 予告（地面の赤いエリア） ----------
  const teleMat = (strong) => new T.MeshBasicMaterial({ color: strong ? 0xff1a1a : 0xff5a2a, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide });
  function makeTele(shape, strong) {
    const g = new T.Group();
    let geo;
    if (shape.type === 'circle') geo = new T.CircleGeometry(shape.r, 40);
    else if (shape.type === 'sector') geo = new T.CircleGeometry(shape.r, 32, Math.PI / 2 - shape.half, shape.half * 2);
    else if (shape.type === 'rect') { geo = new T.PlaneGeometry(shape.w, shape.len); geo.translate(0, shape.len / 2, 0); }
    const outer = new T.Mesh(geo, teleMat(strong));
    const fill = new T.Mesh(geo, teleMat(strong)); fill.material.opacity = 0.35;
    const edges = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: strong ? 0xff0000 : 0xff6a2a }));
    [outer, fill, edges].forEach((m) => { m.rotation.x = -Math.PI / 2; g.add(m); });
    fill.position.y = 0.01; edges.position.y = 0.02;
    g.position.set(shape.c.x, 0.08, shape.c.z);
    g.rotation.y = shape.ang || 0;
    // sector/rect の向き：ローカル +y（回転後 -z）が ang 方向になるよう調整
    if (shape.type !== 'circle') g.rotation.y = shape.ang + Math.PI;
    g.userData = { fill, shape, strong };
    fill.scale.setScalar(0.01);
    tele.add(g);
    return g;
  }
  function teleProgress(g, k) {
    if (!g) return;
    const s = Math.max(0.01, k);
    if (g.userData.shape.type === 'rect') g.userData.fill.scale.set(1, s, 1); else g.userData.fill.scale.setScalar(s);
    g.children[0].material.opacity = 0.15 + 0.12 * Math.abs(Math.sin(G.clock * (g.userData.strong ? 14 : 8)));
  }
  function killTele(g) {
    if (!g) return;
    tele.remove(g);
    g.traverse((o) => { if (o.material) o.material.dispose(); });
    g.children[0].geometry.dispose();
  }
  function inShape(s, p, h) {
    if (p.y > (h != null ? h : (s.h || 2.6))) return false;
    const dx = p.x - s.c.x, dz = p.z - s.c.z;
    const d = Math.hypot(dx, dz);
    if (s.type === 'circle') return d <= s.r + 0.4 && d >= (s.r0 || 0);
    if (s.type === 'sector') {
      if (d > s.r + 0.4) return false;
      if (d < 1) return true;
      const a = Math.atan2(dx, dz);
      let da = Math.abs(((a - s.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      return da <= s.half + 0.1;
    }
    if (s.type === 'rect') {
      const fx = Math.sin(s.ang), fz = Math.cos(s.ang);
      const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      return along >= -1 && along <= s.len && side <= s.w / 2 + 0.4;
    }
    return false;
  }

  // ---------- プレイヤーへのダメージ ----------
  function hurtPlayer(dmg, from, kb) {
    if (P.invuln > 0 || P.down || P.dashInv > 0 || G.mode !== 'play') return false;
    if (easy()) dmg = Math.ceil(dmg * 0.5);
    P.hp = Math.max(0, P.hp - dmg);
    P.invuln = 1.1; P.hurtT = 0.35;
    const away = new V3(P.pos.x - from.x, 0, P.pos.z - from.z);
    if (away.lengthSq() < 0.01) away.set(0, 0, 1);
    away.normalize().multiplyScalar(kb || 12);
    P.vel.x = away.x; P.vel.z = away.z;
    if (P.grounded) P.vel.y = 5;
    P.plunge = false; P.flying = false;
    G.shake = 0.5;
    SFX.hurt();
    popup(P.pos.clone().add(new V3(0, 2.4, 0)), '-' + dmg, 'hurt');
    const f = $('dmgFlash'); f.style.transition = 'none'; f.style.opacity = '1';
    requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = '0'; });
    if (P.hp <= 0) playerDown();
    return true;
  }

  // ---------- ボスへのダメージ ----------
  function hitBoss(h, base, at, kind) {
    const b = boss;
    if (!b || b.dead || b.inv > 0) return;
    let dmg = base;
    // ソードの れんげき：つづけて 当てるほど 強くなる
    let combo = 0;
    if (kind === 'sword') {
      P.combo = G.clock - P.lastSword < 1.8 ? P.combo + 1 : 1;
      P.lastSword = G.clock;
      combo = P.combo;
      dmg = Math.round(dmg * (1 + 0.25 * Math.min(4, combo - 1)));
      // ソードを 当てると バズーカの たまが もどる
      P.ammo = Math.min(AMMO_MAX, P.ammo + 1);
    }
    if (h.weak) dmg = Math.round(dmg * (kind === 'baz' ? 1.5 : 2.5));
    if (!h.weak && kind === 'baz') dmg = Math.round(dmg * 0.7);
    if (b.def.armor && !h.weak) dmg = Math.round(dmg * b.def.armor);
    b.hp = Math.max(0, b.hp - dmg);
    const pts = dmg * (h.weak ? 3 : 1) * (kind === 'kabuto' ? 2 : 1) * (kind === 'sword' ? 1 + 0.2 * Math.min(4, combo - 1) : 1);
    G.stageScore += Math.round(pts);
    b.flash = 1;
    G.hitstop = kind === 'kabuto' ? 0.2 : kind === 'sword' ? 0.08 : 0.03;
    G.shake = Math.max(G.shake, kind === 'kabuto' ? 1.0 : kind === 'sword' ? 0.35 : 0.2);
    const pp = at.clone();
    if (h.weak) { popup(pp, dmg, 'weak', 'じゃくてん！'); SFX.weak(); }
    else popup(pp, dmg, kind === 'sword' && combo >= 2 ? 'combo' : '', kind === 'sword' && combo >= 2 ? combo + 'れんげき！' : null);
    if (kind === 'sword') SFX.slashHit(); else if (kind === 'kabuto') SFX.kabutoHit(); else SFX.hit();
    hitFx(at, kind, h.weak);
    if (b.def.onHit) b.def.onHit(b, h, kind);
    if (b.practice) tutDone(kind === 'sword' ? 'sword' : kind === 'baz' ? 'baz' : 'kabuto');
    if (!b.rage && !b.practice && b.hp <= b.max * 0.5) {
      b.rage = true;
      $('bossBar').classList.add('rage');
      banner('おこった！<small>こうげきが はやくなるぞ</small>', 1.8, true);
      SFX.rage();
    }
    if (b.hp <= 0) bossDefeat();
  }

  // ================= ボスたち =================
  // 共通の動き：プレイヤーとの距離をたもつ
  function faceTo(b, tx, tz, rate, dt) {
    const want = Math.atan2(tx - b.pos.x, tz - b.pos.z);
    let d = ((want - b.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    b.yaw += clamp(d, -rate * dt, rate * dt);
    return Math.abs(d);
  }
  function fwd(b) { return new V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); }
  function keepRange(b, dt, near, far, speed) {
    const dx = P.pos.x - b.pos.x, dz = P.pos.z - b.pos.z;
    const d = Math.hypot(dx, dz);
    let mv = 0;
    if (d > far) mv = 1; else if (d < near) mv = -0.6;
    const f = fwd(b);
    b.pos.addScaledVector(f, mv * speed * dt * b.spd);
    return mv;
  }
  function angTo(b) { return Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z); }

  // ---------- 練習用のまと ----------
  function makeDummy() {
    const g = new T.Group();
    const post = new T.Mesh(new T.CylinderGeometry(0.5, 0.7, 3, 8), M(0x8a6a4a)); post.position.y = 1.5; g.add(post);
    const body = new T.Mesh(new T.SphereGeometry(2, 12, 10), M(0xd8d8d8, { roughness: 0.5 })); body.position.y = 4.4; g.add(body);
    [-1, 1].forEach((s) => { const arm = new T.Mesh(new T.BoxGeometry(2.6, 0.5, 0.5), M(0x8a6a4a)); arm.position.set(s * 2.6, 4.4, 0); g.add(arm); });
    const ring = new T.Mesh(new T.TorusGeometry(1.2, 0.18, 6, 20), M(0xe04a3a)); ring.rotation.x = Math.PI / 2; ring.position.y = 6.3; g.add(ring);
    const top = new T.Group(); top.position.y = 6.6; g.add(top);
    const bodyG = new T.Group(); bodyG.position.y = 4.4; g.add(bodyG);
    g.userData.update = () => {};
    return { g, top, bodyG };
  }
  const BOSSES = {
    dummy: {
      name: 'れんしゅう ロボ', hp: 99999, radius: 2.4, height: 7,
      build(b) {
        const d = makeDummy();
        b.model = d.g; b.S = 1;
        addHit(b, d.bodyG, [0, 0, 0], 2.3);
        addHit(b, d.top, [0, 0, 0], 1.0, true);
        b.practice = true;
      },
      attacks: [],
      move() {},
    },

    // ---------- ザリガニ ----------
    cray: {
      name: 'きょだいザリガニ', hp: 1100, radius: 4.2, height: 4.5, cam: 8, theme: 'swamp', par: 100,
      build(b) {
        b.model = Models.crayfish(); b.S = 4.2;
        b.model.scale.setScalar(b.S);
        const pt = b.model.userData.parts;
        b.pt = pt;
        addHit(b, pt.body, [0, 0.05, -0.05], 0.55);
        addHit(b, pt.tail[1], [0, 0, -0.15], 0.38);
        addHit(b, pt.tail[3], [0, 0, -0.15], 0.3);
        pt.claws.forEach((c) => addHit(b, c.j, [0, 0, 1.1], 0.35));
        addHit(b, pt.body, [0, 0.3, 0.95], 0.2, true);   // じゃくてん：あたま
        b.pose = { up: 0, thrust: 0, spin: 0 };
      },
      exercise(b, i) { b.model.userData.update(i * 0.06); },
      move(b, dt) {
        faceTo(b, P.pos.x, P.pos.z, 1.6, dt);
        b.moving = keepRange(b, dt, 7, 13, 4.5);
      },
      post(b) {
        const { up, thrust } = b.pose;
        b.pt.claws.forEach(({ arm, j, s }) => {
          arm.rotation.x = lerp(arm.rotation.x, -0.9, up) + thrust * 0.5;
          arm.rotation.y = lerp(arm.rotation.y, s * 0.55, Math.max(up, thrust));
          j.rotation.y = lerp(j.rotation.y, -s * 0.3, thrust);
          j.rotation.x = lerp(j.rotation.x, -0.9, up) + thrust * 0.6;
        });
        b.model.position.y = Math.max(0, b.jumpY || 0);
      },
      attacks: [
        { name: 'はさみパンチ', range: [0, 11], w: 3, tw: 0.85, ta: 0.3, tr: 0.6,
          start(b, a) { a.shape = { type: 'sector', c: b.pos.clone(), ang: b.yaw, half: 0.55, r: 11 }; },
          wind(b, a, k) { b.pose.up = k; },
          onAct(b, a) { b.pose.up = 0; b.pose.thrust = 1; b.pos.addScaledVector(fwd(b), 1.5); if (inShape(a.shape, P.pos)) hurtPlayer(15, b.pos); SFX.slash(); },
          rec(b, a, k) { b.pose.thrust = 1 - k; } },
        { name: 'きゅうせっきん', gap: true, range: [11, 99], w: 5, tw: 0.45, ta: 0.5, tr: 0.05, next: 'はさみパンチ',
          start(b, a) {
            faceTo(b, P.pos.x, P.pos.z, 99, 1);
            const d = Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
            a.from = b.pos.clone();
            a.to = b.pos.clone().addScaledVector(fwd(b), Math.max(0, d - 6.5));
            a.shape = { type: 'rect', c: b.pos.clone(), ang: b.yaw, len: Math.max(4, d - 4), w: 6, h: 3 };
          },
          wind(b, a, k) { b.pose.up = k * 0.5; b.jumpY = -k * 0.3; },
          onAct(b) { sweep(0.4, 0.3, 900, 200, 0.7); },
          act(b, a, k) {
            const e = 1 - (1 - k) * (1 - k);
            b.pos.lerpVectors(a.from, a.to, e);
            b.jumpY = Math.sin(k * Math.PI) * 1.6;
            if (Math.random() < 0.6) burst(b.pos.clone().add(new V3(rnd(-3, 3), 0.2, rnd(-3, 3))), 0x4a4630, 2, 5, 0.4, 0.6);
            if (!a.hitDone && Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z) < b.def.radius + 1.2 && P.pos.y < 3) a.hitDone = hurtPlayer(14, b.pos, 14);
          },
          end(b) { b.jumpY = 0; SFX.boom(); shockRing(b.pos, 5, 0x8a8060); } },
        { name: 'あわ', range: [9, 99], w: 3, tw: 0.7, ta: 0.2, tr: 0.7,
          wind(b, a, k) { b.pose.up = k * 0.3; },
          onAct(b) {
            b.pose.up = 0;
            const n = b.rage ? 7 : 5;
            const mouth = b.pt.body.localToWorld(new V3(0, 0.1, 1.1));
            const base = angTo(b);
            for (let i = 0; i < n; i++) {
              const a = base + (i - (n - 1) / 2) * 0.22;
              spawnProj({ pos: mouth.clone(), vel: new V3(Math.sin(a), 0.05, Math.cos(a)).multiplyScalar(b.rage ? 13 : 10), r: 0.9, dmg: 10, life: 3.5, kind: 'bubble' });
            }
            noise(0.4, 0.2, 400, 2000);
          } },
        { name: 'とっしん', gap: true, range: [12, 99], w: 2, tw: 1.0, ta: 0.85, tr: 0.9,
          start(b, a) { faceTo(b, P.pos.x, P.pos.z, 99, 1); a.shape = { type: 'rect', c: b.pos.clone(), ang: b.yaw, len: 24, w: 7 }; },
          wind(b, a, k) { b.pose.up = k * 0.6; b.jumpY = 0; },
          onAct(b) { b.pose.up = 0; b.pose.thrust = 1; },
          act(b, a, k, dt) {
            b.pos.addScaledVector(fwd(b), 26 * dt * b.spd);
            if (!a.hitDone && P.pos.distanceTo(b.pos) < b.def.radius + 1.6 && P.pos.y < 4) { a.hitDone = hurtPlayer(20, b.pos, 16); }
          },
          rec(b, a, k) { b.pose.thrust = 1 - k; } },
        { name: 'はさみ だいかいてん', strong: true, range: [0, 15], w: 4, tw: 1.6, ta: 1.0, tr: 1.3,
          start(b, a) { a.shape = { type: 'circle', c: b.pos.clone(), r: 12, h: 3.2 }; },
          wind(b, a, k) { b.pose.up = k; b.jumpY = Math.sin(k * Math.PI) * 0.6; },
          onAct(b) { b.pose.up = 0; b.pose.thrust = 1; SFX.boom(); },
          act(b, a, k, dt) {
            b.yaw += 12.6 * dt * b.spd;
            if (!a.hitDone && inShape(a.shape, P.pos)) a.hitDone = hurtPlayer(30, b.pos, 18);
            if (Math.random() < 0.5) burst(b.pos.clone().add(new V3(rnd(-8, 8), 0.3, rnd(-8, 8))), 0x5f6a3a, 2, 6, 0.4, 0.5);
          },
          rec(b, a, k) { b.pose.thrust = 1 - k; } },
      ],
    },

    // ---------- キャタピラロボ ----------
    tank: {
      name: 'キャタピラロボ', appear: 'きょだいメカ', hp: 1400, radius: 4.6, height: 10, theme: 'factory', par: 120, armor: 0.85,
      build(b) {
        b.model = Models.tankBot(); b.S = 3.1;
        b.model.scale.setScalar(b.S);
        b.model.userData.mode = 'game';
        const pt = b.model.userData.parts;
        b.pt = pt;
        addHit(b, pt.body, [0, 0.55, 0], 1.25);
        addHit(b, pt.chest, [0, 0.1, 0], 0.62);
        addHit(b, pt.head, [0, 0.1, 0], 0.32);
        addHit(b, pt.armL.wr, [0, -0.3, 0], 0.4);
        addHit(b, pt.armR.wr, [0, -0.3, 0], 0.4);
        addHit(b, pt.eng, [0, 0.05, -0.05], 0.4, true);  // じゃくてん：せなかの エンジン
        b.waist = 0;
        b.pose = { raise: 0, spread: 0, slam: 0 };
      },
      exercise(b, i) { const ip = b.model.userData.input; ip.move = Math.sin(i * 0.3); ip.turn = Math.cos(i * 0.4); ip.waist = Math.sin(i * 0.2); ip.grab = (i % 20) / 20; b.model.userData.update(i * 0.06); },
      reset(b) { Object.assign(b.model.userData.input, { move: 0, turn: 0, waist: 0, grab: 0 }); },
      move(b, dt) {
        const turn = faceTo(b, P.pos.x, P.pos.z, b.rage ? 0.9 : 0.7, dt);
        b.moving = turn > 0.5 ? 0.3 : keepRange(b, dt, 8, 14, 5);
        b.turnIn = turn > 0.05 ? 1 : 0;
      },
      anim(b, dt) {
        const ud = b.model.userData;
        ud.input.move = clamp((b.moving || 0) + (b.rush ? 1 : 0), -1, 1);
        ud.input.turn = b.turnIn || 0;
        // 上半身はプレイヤーを見る（ゆっくり）
        if (!b.spin) {
          let want = angTo(b) - b.yaw;
          want = ((want + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          want = clamp(want, -1.3, 1.3);
          b.waist += clamp(want - b.waist, -1.5 * dt, 1.5 * dt);
        } else b.waist += b.spin * dt;
        ud.input.waist = b.waist;
        ud.input.grab = b.pose.slam;
      },
      post(b) {
        const { raise, spread, slam } = b.pose;
        const A = b.pt.armR, L = b.pt.armL;
        if (raise > 0) { A.sh.rotation.x = lerp(A.sh.rotation.x, -2.6, raise) + slam * 2.2; A.el.rotation.x = lerp(A.el.rotation.x, -0.3, raise); }
        if (spread > 0) {
          [A, L].forEach((X, i) => { const s = i === 0 ? -1 : 1; X.sh.rotation.x = lerp(X.sh.rotation.x, -1.5, spread); X.sh.rotation.z = lerp(X.sh.rotation.z, s * 1.2, spread); X.el.rotation.x = lerp(X.el.rotation.x, 0, spread); });
        }
      },
      attacks: [
        { name: 'クロー', range: [0, 10], w: 3, tw: 0.8, ta: 0.3, tr: 0.7,
          start(b, a) { a.shape = { type: 'sector', c: b.pos.clone(), ang: b.yaw + b.waist, half: 0.6, r: 10, h: 4 }; b.spinLock = true; },
          wind(b, a, k) { b.pose.raise = k; },
          onAct(b, a) { b.pose.slam = 1; if (inShape(a.shape, P.pos)) hurtPlayer(16, b.pos); SFX.boom(); const f = new V3(Math.sin(a.shape.ang), 0, Math.cos(a.shape.ang)); shockRing(b.pos.clone().addScaledVector(f, 6), 4, 0xffffff); },
          rec(b, a, k) { b.pose.raise = 1 - k; b.pose.slam = 1 - k; } },
        { name: 'ミサイル', gap: true, range: [8, 99], w: 3, tw: 0.8, ta: 0.6, tr: 0.6,
          wind(b, a, k) { b.pose.spread = k * 0.4; },
          onAct(b, a) { a.n = 0; a.max = b.rage ? 8 : 5; },
          act(b, a, k) {
            const want = Math.floor(k * a.max);
            while (a.n < want) {
              a.n++;
              const from = b.pt.chest.localToWorld(new V3(rnd(-0.4, 0.4), 0.6, -0.2));
              const tgt = P.pos.clone().add(new V3(rnd(-5, 5), 0, rnd(-5, 5)));
              if (a.n === 1) tgt.copy(P.pos);
              spawnMissile(from, tgt, 1.5 + a.n * 0.12);
              SFX.shot();
            }
          },
          rec(b, a, k) { b.pose.spread = 0.4 * (1 - k); } },
        { name: 'とっしん', gap: true, range: [13, 99], w: 2, tw: 1.1, ta: 1.1, tr: 1.0,
          start(b, a) { faceTo(b, P.pos.x, P.pos.z, 99, 1); a.shape = { type: 'rect', c: b.pos.clone(), ang: b.yaw, len: 26, w: 8 }; },
          onAct(b) { b.rush = true; },
          act(b, a, k, dt) {
            b.pos.addScaledVector(fwd(b), 24 * dt * b.spd);
            if (Math.random() < 0.6) burst(b.pos.clone().add(new V3(rnd(-3, 3), 0.3, rnd(-3, 3))), 0x666666, 2, 4, 0.5, 0.6);
            if (!a.hitDone && P.pos.distanceTo(b.pos) < b.def.radius + 1.6 && P.pos.y < 6) a.hitDone = hurtPlayer(20, b.pos, 18);
          },
          rec(b) { b.rush = false; } },
        { name: 'なぎはらい だいかいてん', strong: true, range: [0, 14], w: 4, tw: 1.6, ta: 1.2, tr: 1.4,
          start(b, a) { a.shape = { type: 'circle', c: b.pos.clone(), r: 11.5, h: 4.5 }; },
          wind(b, a, k) { b.pose.spread = k; },
          onAct(b) { b.spin = 15; SFX.boom(); },
          act(b, a) { if (!a.hitDone && inShape(a.shape, P.pos)) a.hitDone = hurtPlayer(30, b.pos, 20); },
          rec(b, a, k) { b.spin = 0; b.pose.spread = 1 - k; },
          end(b) { b.waist = ((b.waist + Math.PI) % (Math.PI * 2)) - Math.PI; } },
      ],
    },

    // ---------- こおりのドラゴン ----------
    dragon: {
      name: 'こおりのドラゴン', hp: 1600, radius: 3.8, height: 7, theme: 'ice', par: 140,
      build(b) {
        b.model = Models.iceDragon(); b.S = 1.6;
        b.model.scale.setScalar(b.S);
        b.model.userData.fire = false;
        b.model.userData.fireRange = 1.5;
        const pt = b.model.userData.parts;
        b.pt = pt;
        addHit(b, pt.fly, [0, 0, -0.6], 1.9);
        if (pt.neck.length) addHit(b, pt.neck[Math.floor(pt.neck.length / 2)], [0, 0, 0], 0.8);
        if (pt.tail.length > 2) { addHit(b, pt.tail[1], [0, 0, 0], 0.9); addHit(b, pt.tail[Math.min(4, pt.tail.length - 1)], [0, 0, 0], 0.7); }
        b.alt = 0; b.altWant = 0;
        b.baseY = null;
        b.walk = 0;
      },
      exercise(b, i) { const ud = b.model.userData; if (i === 3) ud.act('breath'); ud.flap = 1 + (i % 3) * 0.5; ud.update(i * 0.06); },
      reset(b) { b.model.userData.flap = 1; },
      // じゃくてん：せなかの まんなか（かたの すこし うしろ）から つき出る 大きな 氷のツノ
      afterOpt(b) {
        const pt = b.pt;
        b.model.updateMatrixWorld(true);
        const o = pt.fly.localToWorld(new V3(0, 0, 0.3));
        const rc = new T.Raycaster(new V3(o.x, o.y + 40, o.z), new V3(0, -1, 0));
        const hit = rc.intersectObject(pt.fly, true).find((h) => h.object.isMesh);
        const top = hit ? hit.point : o.clone().add(new V3(0, b.S * 0.7, 0));
        const local = pt.fly.worldToLocal(top.clone());
        const cm = new T.MeshStandardMaterial({ color: 0xbff4ff, emissive: 0x2a9ad0, emissiveIntensity: 0.6, flatShading: true, roughness: 0.1, metalness: 0.2 });
        const crys = new T.Group();
        crys.position.copy(local);
        // 根もとが 太く 体に うまった 円すい（せなかの トゲと 同じ むき）
        // [x, y, z, 根もとの太さ, 長さ, 前後のかたむき, 左右のかたむき]
        [[0, -0.12, 0, 0.26, 1.15, -0.5, 0], [0.24, -0.1, 0.12, 0.12, 0.55, -0.55, -0.5], [-0.24, -0.1, 0.12, 0.12, 0.55, -0.55, 0.5]].forEach(([x, y, z, r, h, rx, rz]) => {
          const g = new T.ConeGeometry(r, h, 5, 1);
          g.translate(0, h / 2, 0);
          const m = new T.Mesh(g, cm);
          m.position.set(x, y, z); m.rotation.set(rx, 0, rz);
          m.castShadow = true;
          crys.add(m);
        });
        pt.fly.add(crys);
        addHit(b, crys, [0, 0.4, -0.2], 0.45, true);
      },
      move(b, dt) {
        faceTo(b, P.pos.x, P.pos.z, 1.8, dt);
        b.moving = keepRange(b, dt, 9, 15, 6);
      },
      anim(b, dt) {
        b.alt = lerp(b.alt, b.altWant, 1 - Math.pow(0.05, dt));
        b.model.userData.flap = b.alt > 2 ? 1.6 : 0.6;
        b.walk += dt * 6 * Math.abs(b.moving || 0) * b.spd;
      },
      post(b) {
        const pt = b.pt;
        // 地面に 立つ ポーズ（飛ぶときは モデルの 羽ばたき）
        const st = 1 - clamp(b.alt / 2.5, 0, 1);
        if (st > 0) {
          pt.fly.position.y *= 1 - st;
          pt.fly.rotation.x *= 1 - st;
          const mv = clamp(Math.abs(b.moving || 0), 0, 1);
          pt.legs.forEach((L, i) => {
            const sw = Math.sin(b.walk + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.38 * mv;
            const want = L.front ? [-0.1 + sw, 0.18, -0.08] : [0.1 + sw, -0.2, 0.1];
            L.hip.rotation.x = lerp(L.hip.rotation.x, want[0], st);
            L.knee.rotation.x = lerp(L.knee.rotation.x, want[1], st);
            L.foot.rotation.x = lerp(L.foot.rotation.x, want[2], st);
            L.hip.rotation.z = L.s * 0.08;
          });
          pt.wings.forEach(({ pv, s: sg }) => {
            // たたんで 横に ねかせる（せなかの 結晶が 見えるように）
            pv.rotation.z = lerp(pv.rotation.z, sg * (0.12 + 0.05 * Math.sin(G.clock * 1.5)), st);
            pv.rotation.y = lerp(pv.rotation.y, sg * 0.95, st);
            pv.rotation.x = lerp(pv.rotation.x, -0.1, st);
          });
        }
        // 足のうらが 地面に つく高さを はじめに しらべる
        if (b.baseY == null) {
          b.model.position.y = 0;
          b.model.updateMatrixWorld(true);
          let minY = 1e9;
          pt.legs.forEach((L) => { minY = Math.min(minY, L.foot.localToWorld(new V3(0, -0.12, 0)).y); });
          b.baseY = -minY;
        }
        b.model.position.y = b.baseY + b.alt;
        if (b.bite) pt.head.rotation.x -= 0.5 * b.bite;
        if (b.roar) { pt.head.rotation.x -= 0.6 * b.roar; pt.jaw.rotation.x += 0.5 * b.roar; }
        // 氷の かたまりは 出さない（見えない所へ）
        pt.boulder.visible = false;
        pt.boulder.position.set(0, -200, 0);
      },
      attacks: [
        { name: 'かみつき', range: [0, 10], w: 3, tw: 0.75, ta: 0.3, tr: 0.6,
          start(b, a) { a.shape = { type: 'sector', c: b.pos.clone(), ang: b.yaw, half: 0.5, r: 11, h: 5 }; },
          wind(b, a, k) { b.bite = k; },
          onAct(b, a) { b.pos.addScaledVector(fwd(b), 2.5); if (inShape(a.shape, P.pos)) hurtPlayer(15, b.pos); SFX.slash(); },
          rec(b, a, k) { b.bite = 1 - k; } },
        { name: 'こおりのブレス', range: [7, 22], w: 3, tw: 0.9, ta: 1.5, tr: 0.7,
          start(b, a) { a.shape = { type: 'sector', c: b.pos.clone(), ang: b.yaw, half: 0.3, r: 20, h: 6 }; a.tick = 0; },
          onAct(b) { b.model.userData.act('breath'); noise(1.4, 0.2, 2000, 9000); },
          act(b, a, k, dt) {
            a.tick -= dt;
            if (a.tick <= 0 && inShape(a.shape, P.pos)) { a.tick = 0.5; hurtPlayer(7, b.pos, 8); }
          } },
        { name: 'つらら おとし', gap: true, range: [12, 99], w: 2, tw: 0.7, ta: 1.0, tr: 0.6,
          wind(b, a, k) { b.roar = k; },
          onAct(b, a) { a.n = 0; a.max = b.rage ? 10 : 6; tone(200, 0.6, 'sawtooth', 0.12, 80); },
          act(b, a, k) {
            const want = Math.floor(k * a.max);
            while (a.n < want) {
              a.n++;
              const tgt = P.pos.clone().add(a.n === 1 ? new V3() : new V3(rnd(-7, 7), 0, rnd(-7, 7)));
              spawnIcicle(tgt, 1.3);
            }
          },
          rec(b, a, k) { b.roar = 1 - k; } },
        { name: 'しっぽ かいてん', range: [0, 9], w: 2, tw: 0.9, ta: 0.6, tr: 0.7,
          start(b, a) { a.shape = { type: 'circle', c: b.pos.clone(), r: 10, h: 2.8 }; },
          act(b, a, k, dt) { b.yaw += 10.5 * dt * b.spd; if (!a.hitDone && inShape(a.shape, P.pos)) a.hitDone = hurtPlayer(18, b.pos, 16); } },
        { name: 'きゅうこうか', strong: true, range: [0, 99], w: 4, tw: 2.4, ta: 0.45, tr: 1.6,
          start(b, a) { a.shape = { type: 'circle', c: P.pos.clone(), r: 9, h: 3 }; a.from = b.pos.clone(); },
          wind(b, a, k) {
            b.altWant = 16 * Math.min(1, k * 2);
            if (k < 0.7) { a.shape.c.x = P.pos.x; a.shape.c.z = P.pos.z; if (a.tele) a.tele.position.set(P.pos.x, 0.08, P.pos.z); }
            faceTo(b, a.shape.c.x, a.shape.c.z, 3, 1 / 60);
          },
          onAct(b, a) { a.from = b.pos.clone(); a.fromAlt = b.alt; },
          act(b, a, k) {
            b.pos.lerpVectors(a.from, new V3(a.shape.c.x, 0, a.shape.c.z), k);
            b.alt = b.altWant = a.fromAlt * (1 - k * k);
          },
          end(b, a) {
            b.alt = b.altWant = 0;
            SFX.boom(); G.shake = 0.9;
            shockRing(a.shape.c, 10, 0xbfeaff);
            burst(a.shape.c.clone().add(new V3(0, 0.5, 0)), 0xbfeaff, 30, 16, 0.5, 0.8);
            if (inShape(a.shape, P.pos)) hurtPlayer(32, a.shape.c, 20);
          },
          endAtAct: true },
      ],
    },
  };

  // ---------- 弾 ----------
  const bubbleMat = new T.MeshStandardMaterial({ color: 0xcfefff, transparent: true, opacity: 0.6, roughness: 0.1, metalness: 0.2 });
  const shellMat = new T.MeshBasicMaterial({ color: 0xffa030 });
  const missileMat = new T.MeshStandardMaterial({ color: 0xdddddd, flatShading: true });
  const iceMat = new T.MeshStandardMaterial({ color: 0x9fe0ff, flatShading: true, roughness: 0.1, emissive: 0x2a7ab0, emissiveIntensity: 0.3 });
  function spawnProj(o) {
    let m;
    if (o.kind === 'bubble') m = new T.Mesh(new T.IcosahedronGeometry(o.r, 1), bubbleMat);
    else if (o.kind === 'shell') { m = new T.Mesh(new T.SphereGeometry(0.28, 8, 6), shellMat); }
    else if (o.kind === 'missile') { m = new T.Mesh(new T.ConeGeometry(0.35, 1.4, 6), missileMat); }
    else if (o.kind === 'ice') { m = new T.Mesh(new T.OctahedronGeometry(1.1, 0), iceMat); m.scale.y = 2; }
    m.position.copy(o.pos);
    scene.add(m);
    const p = Object.assign({ m, t: 0, g: 0 }, o);
    projs.push(p);
    return p;
  }
  function spawnMissile(from, tgt, time) {
    const g = 22;
    const v = new V3((tgt.x - from.x) / time, (tgt.y - from.y + 0.5 * g * time * time) / time, (tgt.z - from.z) / time);
    const sh = { type: 'circle', c: tgt.clone(), r: 3, h: 3 };
    const tg = makeTele(sh, false);
    spawnProj({ pos: from, vel: v, g, r: 0.6, dmg: 14, life: time + 0.2, kind: 'missile', shape: sh, tele: tg, tTot: time });
  }
  function spawnIcicle(tgt, time) {
    const sh = { type: 'circle', c: tgt.clone(), r: 3, h: 3 };
    const tg = makeTele(sh, false);
    const from = tgt.clone().add(new V3(0, 22, 0));
    spawnProj({ pos: from, vel: new V3(0, -22 / time, 0), g: 0, r: 1, dmg: 14, life: time + 0.2, kind: 'ice', shape: sh, tele: tg, tTot: time });
  }
  function explodeAt(p, color, r) {
    burst(p, color, 16, 10, 0.4, 0.5);
    shockRing(p, r, color);
  }
  function removeProj(i) {
    const p = projs[i];
    scene.remove(p.m);
    if (p.m.geometry) p.m.geometry.dispose();
    if (p.tele) killTele(p.tele);
    projs.splice(i, 1);
  }
  const heroCenter = new V3();
  function updateProjs(dt) {
    heroCenter.copy(P.pos); heroCenter.y += 1.1;
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      p.t += dt;
      p.vel.y -= p.g * dt;
      p.m.position.addScaledVector(p.vel, dt);
      if (p.tele) teleProgress(p.tele, p.t / p.tTot);
      if (p.kind === 'missile') { p.m.lookAt(p.m.position.clone().add(p.vel)); p.m.rotateX(Math.PI / 2); if (Math.random() < 0.7) burst(p.m.position, 0xbbbbbb, 1, 1, 0.3, 0.4, -2); }
      if (p.kind === 'bubble') p.m.scale.setScalar(1 + 0.08 * Math.sin(p.t * 12));
      let gone = p.t > p.life;
      if (p.kind === 'shell') {
        if (Math.random() < 0.8) burst(p.m.position, 0xffc060, 1, 1, 0.22, 0.25, 0);
        if (boss && !boss.dead) {
          let hit = null;
          for (const h of boss.hits) { if (h.w.distanceTo(p.m.position) < h.wr + p.r) { if (!hit || h.weak) hit = h; } }
          if (hit) { hitBoss(hit, 22, p.m.position, 'baz'); explodeAt(p.m.position, 0xffa030, 3); SFX.boom(); gone = true; }
        }
        if (p.m.position.y < 0) { explodeAt(p.m.position, 0xffa030, 2); gone = true; }
      } else if (p.kind === 'missile' || p.kind === 'ice') {
        if (p.m.position.y <= 0.3 || p.t >= p.tTot) {
          explodeAt(new V3(p.m.position.x, 0.3, p.m.position.z), p.kind === 'ice' ? 0xbfeaff : 0xff8a3a, 3);
          noise(0.3, 0.2, 60, 1500);
          if (inShape(p.shape, P.pos)) hurtPlayer(p.dmg, p.shape.c, 10);
          gone = true;
        }
      } else if (p.kind === 'bubble') {
        if (p.m.position.distanceTo(heroCenter) < p.r + 0.7) { hurtPlayer(p.dmg, p.m.position, 8); burst(p.m.position, 0xffffff, 10, 5, 0.25, 0.4); gone = true; }
      }
      if (gone) removeProj(i);
    }
  }

  // ---------- ボスを作る ----------
  function makeBoss(key) {
    const def = BOSSES[key];
    const b = { key, def, hits: [], pos: new V3(0, 0, -20), yaw: 0, hp: def.hp, max: def.hp, atk: null, cool: 2.2, strongCd: 2, rage: false, dead: false, deadT: 0, flash: 0, spd: 1, inv: 0 };
    def.build(b);
    if (def.exercise) optimizeModel(b.model, (i) => def.exercise(b, i), () => def.reset && def.reset(b));
    if (def.afterOpt) def.afterOpt(b);
    b.mats = prepFlash(b.model);
    scene.add(b.model);
    castAll(b.model);
    b.model.traverse((o) => { if (o.isSprite) o.castShadow = false; });
    b.shadow = blob(def.radius * 0.9);
    b.shadow.visible = false;   // ほんものの 影を 使う
    b.yaw = 0;
    b.farT = 0;
    b.model.updateMatrixWorld(true);
    updateHits(b);
    b.weakMats = findWeakMats(b);
    return b;
  }
  function removeBoss() {
    if (!boss) return;
    scene.remove(boss.model);
    scene.remove(boss.shadow);
    boss.hits.forEach((h) => { if (h.dbg) scene.remove(h.dbg); });
    boss = null;
    while (tele.children.length) killTele(tele.children[0]);
  }

  function chooseAttack(b, dist) {
    const list = b.def.attacks.filter((a) => dist >= a.range[0] && dist <= a.range[1] && (!a.strong || b.strongCd <= 0));
    if (!list.length) return null;
    // とおくから うってばかりだと、つめよる わざが ふえる
    const wt = (a) => a.w + (a.strong ? 3 : 0) + (a.gap && b.farT > 2 ? 6 : 0);
    let sum = 0; list.forEach((a) => (sum += wt(a)));
    let r = Math.random() * sum;
    for (const a of list) { r -= wt(a); if (r <= 0) return a; }
    return list[0];
  }
  function bossUpdate(b, dt) {
    const def = b.def;
    b.spd = b.rage ? 1.25 : 1;
    if (b.inv > 0) b.inv -= dt;
    if (b.dead) {
      b.deadT += dt;
      b.model.rotation.z = Math.min(0.5, b.deadT * 0.3);
      b.model.position.y -= dt * 0.6;
      if (Math.random() < 0.25) { const h = b.hits[Math.floor(Math.random() * b.hits.length)]; explodeAt(h.w.clone(), 0xffa030, 4); }
    } else if (!b.practice) {
      const dist = Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
      b.farT = dist > 15 ? b.farT + dt : Math.max(0, b.farT - dt * 2);
      if (!b.atk) {
        def.move(b, dt);
        b.cool -= dt * b.spd * (b.farT > 2 ? 1.8 : 1);
        if (b.cool <= 0 && !P.down && G.mode === 'play') {
          const a = chooseAttack(b, dist);
          if (a) startAttack(b, a); else b.cool = 0.3;
        }
      } else runAttack(b, dt);
    }
    // 位置をモデルへ
    b.pos.y = 0;
    const r = Math.hypot(b.pos.x, b.pos.z);
    if (r > ARENA_R - 2) b.pos.multiplyScalar((ARENA_R - 2) / r);
    b.model.position.x = b.pos.x; b.model.position.z = b.pos.z;
    if (!b.dead) b.model.position.y = 0;
    b.model.rotation.y = b.yaw;
    if (def.anim) def.anim(b, dt);
    b.model.userData.update(G.clock);
    if (def.post && !b.dead) def.post(b);
    b.shadow.position.set(b.pos.x, 0.04, b.pos.z);
    b.flash = Math.max(0, b.flash - dt * 6);
    const tellK = b.atk && b.atk.phase === 'wind' ? (b.atk.def.strong ? 0.5 + 0.5 * Math.sin(G.clock * 20) : 0.25 + 0.25 * Math.sin(G.clock * 14)) : 0;
    if (b.flash > 0.01) setFlash(b, b.flash * 0.45, WHITE);
    else if (tellK > 0) setFlash(b, tellK, RED);
    else setFlash(b, b.rage ? 0.12 : 0, RED);
    updateHits(b);
  }
  const WHITE = new T.Color(0xffffff), RED = new T.Color(0xff2a1a);
  function startAttack(b, a, quick) {
    const A = { def: a, t: 0, phase: 'wind' };
    const winMul = (easy() ? 1.3 : 1) * (b.rage ? 0.85 : 1) * (quick || 1);
    A.wind = a.tw * winMul; A.act = a.ta; A.rec = a.tr * (b.rage ? 0.75 : 1);
    b.atk = A;
    if (a.start) a.start(b, A);
    if (A.shape) A.tele = makeTele(A.shape, a.strong);
    if (a.strong) { banner('あぶない！<small>' + a.name + '</small>', A.wind, true); SFX.warn(); b.strongCd = 3; }
    else b.strongCd--;
  }
  function runAttack(b, dt) {
    const A = b.atk, a = A.def;
    A.t += dt * b.spd;
    if (A.phase === 'wind') {
      const k = Math.min(1, A.t / A.wind);
      if (a.wind) a.wind(b, A, k, dt);
      teleProgress(A.tele, k);
      if (A.t >= A.wind) { A.phase = 'act'; A.t = 0; if (a.onAct) a.onAct(b, A); }
    } else if (A.phase === 'act') {
      const k = Math.min(1, A.t / A.act);
      if (a.act) a.act(b, A, k, dt);
      if (A.t >= A.act) {
        A.phase = 'rec'; A.t = 0; killTele(A.tele); A.tele = null;
        if (a.endAtAct && a.end) { a.end(b, A); A.ended = true; }
      }
    } else {
      const k = Math.min(1, A.t / A.rec);
      if (a.rec) a.rec(b, A, k, dt);
      if (A.t >= A.rec) {
        if (a.end && !A.ended) a.end(b, A);
        b.atk = null;
        b.cool = (b.rage ? 0.7 : 1.3) * (easy() ? 1.4 : 1) + rnd(0, 0.6);
        // つづけて 出す わざ（急接近 → はさみパンチ）
        if (a.next && !P.down && G.mode === 'play') { const nx = b.def.attacks.find((x) => x.name === a.next); if (nx) startAttack(b, nx, 0.7); }
      }
    }
  }

  // ================= 主人公の動き =================
  const fV = new V3(), rV = new V3(), mv = new V3();
  function heroUpdate(dt) {
    const ud = hero.userData;
    // 入力
    let ix = inp.x, iy = inp.y;
    if (!inp.touchStick) { const k = keyAxes(); ix = k[0]; iy = k[1]; }
    const mag = Math.min(1, Math.hypot(ix, iy));
    const jumpP = inp.jumpP, atkP = inp.atkP;
    inp.jumpP = false; inp.atkP = false;

    // ボスへの向き
    const tgt = boss ? boss.pos : new V3(0, 0, -10);
    fV.set(tgt.x - P.pos.x, 0, tgt.z - P.pos.z);
    const dB = fV.length();
    if (dB > 0.5) fV.normalize(); else fV.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    rV.set(-fV.z, 0, fV.x);

    P.invuln = Math.max(0, P.invuln - dt);
    P.dashInv = Math.max(0, P.dashInv - dt);
    P.hurtT = Math.max(0, P.hurtT - dt);
    P.swordCd -= dt; P.bazCd -= dt;

    if (P.down) {
      P.downT += dt;
      hero.rotation.x = -Math.min(1.4, P.downT * 4);
      P.vel.x *= Math.pow(0.05, dt); P.vel.z *= Math.pow(0.05, dt);
      P.vel.y -= GRAV * dt;
      P.pos.addScaledVector(P.vel, dt);
      if (P.pos.y < 0) { P.pos.y = 0; P.vel.y = 0; }
      ud.input.speed = 0; ud.input.strafe = 0; ud.input.boost = 0; ud.input.air = false;
      placeHero();
      ud.update(G.clock);
      return;
    }
    hero.rotation.x = 0;

    // 移動方向（カメラから見て）
    mv.set(0, 0, 0).addScaledVector(fV, iy).addScaledVector(rV, ix);
    if (mv.lengthSq() > 1) mv.normalize();
    // ダッシュ：同じ方向に たおしつづける
    if (mag > 0.7 && !P.plunge) {
      if (P.dashHold > 0 && mv.clone().normalize().dot(P.dashDir) < 0.75) P.dashHold = 0;
      if (P.dashHold === 0) P.dashDir.copy(mv).normalize();
      P.dashHold += dt;
      if (!P.dash && P.dashHold >= 0.5) {
        P.dash = true; P.dashInv = 0.35;
        noise(0.3, 0.15, 300, 3000);
        burst(P.pos.clone().add(new V3(0, 0.3, 0)), 0xffb03a, 10, 6, 0.25, 0.4, 2);
        if (boss && boss.practice) tutDone('dash');
      }
      P.dashDir.lerp(mv.clone().normalize(), 1 - Math.pow(0.001, dt)).normalize();
    } else { P.dashHold = 0; P.dash = false; }
    $('stickBase').classList.toggle('dash', P.dash);
    if (mag > 0.3 && boss && boss.practice) { P.moveT = (P.moveT || 0) + dt; if (P.moveT > 1) tutDone('move'); }

    const spd = P.dash ? DASH_SPEED : BASE_SPEED;
    const want = mv.clone().multiplyScalar(spd);
    const acc = P.grounded ? 12 : 4;
    // くうちゅうで アタックを おしている間は その場で かまえる（かぶとわりの ため）
    const charging = !P.grounded && inp.atk && P.atkHoldT > 0.08;
    if (charging) { want.set(0, 0, 0); }
    if (P.hurtT <= 0 && !P.plunge) {
      P.vel.x = lerp(P.vel.x, want.x, 1 - Math.exp(-acc * dt));
      P.vel.z = lerp(P.vel.z, want.z, 1 - Math.exp(-acc * dt));
    }

    // ジャンプ・とぶ
    if (jumpP && P.grounded && !P.plunge) {
      P.vel.y = 11; P.grounded = false; P.jumpHoldT = 0;
      SFX.jump();
      if (boss && boss.practice) tutDone('jump');
    }
    if (inp.jump && !P.grounded && !P.plunge) {
      P.jumpHoldT += dt;
      if (P.jumpHoldT > 0.22 && P.boost > 0) {
        P.flying = true;
        P.vel.y = lerp(P.vel.y, P.pos.y < 15 ? 7 : 0, 1 - Math.exp(-6 * dt));
        P.boost = Math.max(0, P.boost - 32 * dt);
        if (boss && boss.practice && P.pos.y > 4) tutDone('fly');
      } else P.flying = false;
    } else { P.flying = false; if (!inp.jump) P.jumpHoldT = P.grounded ? 0 : 0.3; }
    if (P.grounded) P.boost = Math.min(100, P.boost + 30 * dt);
    // バズーカの たまは すこしずつ もどる
    if (P.ammo < AMMO_MAX) { P.ammoT += dt; if (P.ammoT > (easy() ? 1.2 : 2.0)) { P.ammo++; P.ammoT = 0; } } else P.ammoT = 0;
    if (P.kabT > 0) P.kabT -= dt;

    // こうげき
    if (atkP && !P.plunge) attackPress();
    if (inp.atk) P.atkHoldT += dt; else P.atkHoldT = 0;
    if (P.grounded && P.atkHoldT < 0) P.atkHoldT = -99;
    const wantDown = easy() ? true : iy < -0.45;
    if (!P.grounded && !P.plunge && P.pos.y > 1.2 && inp.atk && P.atkHoldT > 0.3 && wantDown) startPlunge();

    // 重力
    if (P.plunge === 'charge') {
      // 空中で 一瞬 ためる
      P.vel.y = lerp(P.vel.y, 2, 1 - Math.exp(-12 * dt));
      P.vel.x *= Math.pow(0.02, dt); P.vel.z *= Math.pow(0.02, dt);
      P.plungeT -= dt;
      kabHome(dt, 5);
      if (P.plungeT <= 0) { P.plunge = 'drop'; sweep(0.35, 0.4, 3500, 400, 1); }
    } else if (P.plunge) {
      P.vel.y = -42;
      burst(P.pos.clone().add(new V3(0, 1.4, 0)), 0x9be8ff, 2, 3, 0.35, 0.3, -6, { add: true });
      P.vel.x *= 0.5; P.vel.z *= 0.5;
      kabHome(dt, 9);
    }
    else if (!P.flying) P.vel.y -= GRAV * dt;
    P.pos.addScaledVector(P.vel, dt);
    if (P.plunge === 'drop') plungeCheck();
    if (P.pos.y <= 0) {
      if (!P.grounded) { burst(P.pos.clone().add(new V3(0, 0.1, 0)), 0xdddddd, 5, 3, 0.2, 0.3); }
      if (P.plunge === 'drop') plungeLand(); else if (P.plunge) P.plunge = false;
      P.pos.y = 0; P.vel.y = 0; P.grounded = true;
    } else P.grounded = false;

    // ボスと重ならない（かぶとわり中は 上から させる）
    if (boss && !boss.dead && !P.plunge) {
      const dx = P.pos.x - boss.pos.x, dz = P.pos.z - boss.pos.z;
      const d = Math.hypot(dx, dz), R = boss.def.radius + 0.6;
      const topY = boss.def.height + (boss.alt || 0);
      if (d < R && P.pos.y < topY && P.pos.y + 2 > (boss.alt || 0)) { P.pos.x = boss.pos.x + dx / (d || 1) * R; P.pos.z = boss.pos.z + dz / (d || 1) * R; }
    }
    const r = Math.hypot(P.pos.x, P.pos.z);
    if (r > ARENA_R) { P.pos.x *= ARENA_R / r; P.pos.z *= ARENA_R / r; }

    // 向き：ボスを見る
    const wantYaw = Math.atan2(fV.x, fV.z);
    let dy = ((wantYaw - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    P.yaw += dy * (1 - Math.exp(-12 * dt));

    // 剣のあたり
    if (P.swordT >= 0) {
      P.swordT += dt;
      if (!P.swordHit && P.swordT > 0.12 && P.swordT < 0.34 && boss && !boss.dead) {
        const c = P.pos.clone().addScaledVector(fV, 1.8); c.y += 1.3;
        let hit = null, bd = 1e9;
        boss.hits.forEach((h) => {
          const d = h.w.distanceTo(c) - h.wr;
          if (d >= 1.9) return;
          if (!hit || (h.weak && !hit.weak) || (h.weak === hit.weak && d < bd)) { hit = h; bd = d; }
        });
        if (hit) { P.swordHit = true; const at = c.clone().lerp(hit.w, 0.5); hitBoss(hit, 40, at, 'sword'); }
      }
      if (P.swordT > 0.5) P.swordT = -1;
    }
    // れんげきが とぎれたら リセット
    if (P.combo && G.clock - P.lastSword > 1.8) P.combo = 0;

    // 見た目
    const local = new V3(P.vel.x, 0, P.vel.z);
    const sp = local.length();
    ud.input.speed = clamp(sp / BASE_SPEED, 0, 1);
    ud.input.strafe = clamp(local.dot(rV) / BASE_SPEED, -1, 1);
    ud.input.air = !P.grounded;
    ud.input.boost = P.flying ? 1 : P.dash ? 0.7 : P.plunge ? 1 : 0;
    placeHero();
    ud.update(G.clock);
    if (P.plunge) plungePose();
    hero.visible = !(P.invuln > 0 && Math.floor(P.invuln * 15) % 2 === 0);
  }
  function placeHero() {
    hero.position.copy(P.pos);
    hero.rotation.y = P.yaw;
    heroShadow.position.set(P.pos.x, 0.05, P.pos.z);
    heroShadow.scale.setScalar(Math.max(0.4, 1 - P.pos.y / 20));
  }
  function distToBoss() {
    if (!boss || boss.dead) return 99;
    const c = P.pos.clone(); c.y += 1.2;
    return nearestHit(boss, c).d;
  }
  function attackPress() {
    const d = distToBoss();
    if (d < 3.4) {
      if (P.swordCd > 0) return;
      P.swordCd = 0.36; P.swordT = 0; P.swordHit = false;
      hero.userData.slash();
      SFX.slash();
      // 三日月の きどう
      const fw = new V3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
      P.arcSide = -(P.arcSide || 1);
      slashArc(P.pos.clone().addScaledVector(fw, 0.9).add(new V3(0, 1.25, 0)), P.yaw, 0.45 * P.arcSide, P.combo >= 3 ? 0xffe680 : 0x8fe8ff);
      // すこし ふみこむ
      if (boss) { const f = new V3(boss.pos.x - P.pos.x, 0, boss.pos.z - P.pos.z).normalize(); P.vel.addScaledVector(f, 5); }
    } else {
      if (P.bazCd > 0) return;
      if (P.ammo <= 0) {
        P.bazCd = 0.3;
        SFX.empty();
        popup(P.pos.clone().add(new V3(0, 2.6, 0)), 'ちかづいて ソード！', 'hurt', 'たまぎれ');
        return;
      }
      P.ammo--;
      P.bazCd = 0.5;
      const mz = hero.userData.parts.muzzle.getWorldPosition(new V3());
      // からだの まん中を ねらって、じゃくてんの ほうへ すこし（WEAK_PULL）よせる
      let aim = mz.clone().add(new V3(0, 0, -10));
      if (boss) { aim = bodyHit(boss).w.clone(); const wk = weakHit(boss); if (wk) aim.lerp(wk.w, WEAK_PULL); aim.add(new V3(rnd(-0.7, 0.7), rnd(-0.5, 0.5), rnd(-0.7, 0.7))); }
      const v = aim.sub(mz).normalize().multiplyScalar(42);
      spawnProj({ pos: mz, vel: v, r: 0.35, dmg: 18, life: 2, kind: 'shell' });
      flash(mz, 0xffc070, 2.2, 0.12);
      burst(mz, 0x8a8478, 5, 2, 0.5, 0.7, -1, { grow: true });
      SFX.shot();
      P.vel.addScaledVector(v.clone().normalize(), -3);
    }
  }
  // かぶとわりの ねらい：目の前の いちばん ちかい ところ → じゃくてんの ほうへ すこし（WEAK_PULL）
  const WEAK_PULL = 0.35;
  function kabTarget() {
    if (!boss || boss.dead) return null;
    const dxz = (h) => Math.hypot(h.w.x - P.pos.x, h.w.z - P.pos.z);
    let best = null, bd = 1e9;
    boss.hits.forEach((h) => { if (h.weak) return; const d = dxz(h); if (d < bd) { bd = d; best = h; } });
    if (!best || bd > 13) return null;
    return { near: best, weak: weakHit(boss) };
  }
  const kabP = new V3();
  function kabPoint() {
    const t = P.kabTgt;
    kabP.copy(t.near.w);
    if (t.weak) kabP.lerp(t.weak.w, WEAK_PULL);
    return kabP;
  }
  function kabHome(dt, rate) {
    if (!P.kabTgt) return;
    const w = kabPoint();
    const k = 1 - Math.exp(-rate * dt);
    P.pos.x += (w.x - P.pos.x) * k;
    P.pos.z += (w.z - P.pos.z) * k;
  }
  function startPlunge() {
    P.kabTgt = kabTarget();
    // ねらいより 低いときは すこし 上へ
    if (P.kabTgt && P.pos.y < kabPoint().y + 1) P.vel.y = 9;
    P.plunge = 'charge'; P.plungeT = 0.28; P.flying = false; P.plungeHit = false; P.atkHoldT = -99;
    P.dashInv = Math.max(P.dashInv, 0.9);   // てんめつ させずに むてき
    P.kabT = 1.6;
    G.slow = 0.45; G.slowT = 0.3;
    SFX.kabutoCharge();
    banner('かぶとわり！', 1.1);
    flash(P.pos.clone().add(new V3(0, 3.2, 0)), 0xcff6ff, 4, 0.35, true);
  }
  const qA = new T.Quaternion(), m4 = new T.Matrix4();
  function plungePose() {
    const pt = hero.userData.parts;
    const up = P.plunge === 'charge';
    // ためる：剣を 頭の上へ ／ おちる：剣を 真下へ
    pt.armR.sh.rotation.set(up ? -2.9 : -1.4, 0, up ? 0.25 : 0.1);
    pt.armR.el.rotation.x = up ? -0.2 : -0.4;
    if (pt.armL) { pt.armL.sh.rotation.set(up ? -2.7 : -1.2, 0, up ? -0.25 : -0.1); }
    hero.updateMatrixWorld(true);
    const f = new V3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    const z = new V3(0, up ? 1 : -1, 0), y = f.clone().multiplyScalar(up ? -1 : 1), x = new V3().crossVectors(y, z);
    m4.makeBasis(x, y, z);
    const qd = new T.Quaternion().setFromRotationMatrix(m4);
    pt.sword.parent.getWorldQuaternion(qA);
    pt.sword.quaternion.copy(qA.invert().multiply(qd));
    const tip = pt.swordTip.getWorldPosition(new V3());
    burst(tip, 0x9be8ff, up ? 2 : 3, 2, 0.3, 0.35, -5, { add: true });
    if (up && Math.random() < 0.5) flash(tip, 0xffffff, 2.5, 0.15, true);
  }
  function plungeCheck() {
    if (!boss || boss.dead || P.plungeHit) return;
    const tip = hero.userData.parts.swordTip.getWorldPosition(new V3());
    let hit = null;
    boss.hits.forEach((h) => { if (h.w.distanceTo(tip) < h.wr + 0.9) { if (!hit || h.weak) hit = h; } });
    if (hit) {
      P.plungeHit = true;
      hitBoss(hit, 110, tip, 'kabuto');
      kabutoImpact(tip);
      // はねかえる
      P.plunge = false; P.vel.y = 9; P.invuln = Math.max(P.invuln, 0.5);
      const away = new V3(P.pos.x - boss.pos.x, 0, P.pos.z - boss.pos.z).normalize().multiplyScalar(7);
      P.vel.x = away.x; P.vel.z = away.z;
    }
  }
  function kabutoImpact(at) {
    pillar(new V3(at.x, 0, at.z), 0x9be8ff, 1.4, 22);
    flash(at, 0xffffff, 16, 0.35);
    flash(at, 0x9be8ff, 11, 0.3, true);
    shockRing(new V3(at.x, 0, at.z), 9, 0x9be8ff);
    shockRing(new V3(at.x, 0, at.z), 5, 0xffffff);
    burst(new V3(at.x, 0.4, at.z), 0x9be8ff, 26, 20, 0.35, 0.5, 8, { streak: true, add: true });
    G.slow = 0.3; G.slowT = 0.55;
    G.shake = Math.max(G.shake, 1.1);
    P.kabT = Math.max(P.kabT, 0.8);
  }
  function plungeLand() {
    P.plunge = false;
    SFX.boom();
    G.shake = Math.max(G.shake, 0.5);
    shockRing(new V3(P.pos.x, 0, P.pos.z), 6, 0x9be8ff);
    burst(new V3(P.pos.x, 0.3, P.pos.z), 0x9be8ff, 16, 10, 0.3, 0.5);
    flash(new V3(P.pos.x, 0.6, P.pos.z), 0x9be8ff, 7, 0.3);
    // 着地のしょうげきは（足元のボスに当たる）
    if (boss && !boss.dead && !P.plungeHit) {
      const c = new V3(P.pos.x, 0.5, P.pos.z);
      const n = nearestHit(boss, c);
      if (n.d < 3.5) { hitBoss(n.h, 70, c, 'kabuto'); kabutoImpact(c); }
    }
  }

  // ================= カメラ =================
  const camPos = new V3(0, 6, 12), camLook = new V3();
  function updateCamera(dt, snap) {
    const tgt = boss ? boss.pos : new V3(0, 0, -10);
    const f = new V3(tgt.x - P.pos.x, 0, tgt.z - P.pos.z);
    const d = f.length();
    if (d > 0.5) f.normalize(); else f.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    const big = boss ? (boss.def.cam || boss.def.height) : 4;
    const D = 8 + big * 0.35 + Math.max(0, 6 - d) * 0.4;
    const H = 3.4 + big * 0.18 + P.pos.y * 0.9;
    const want = new V3(P.pos.x - f.x * D, H, P.pos.z - f.z * D);
    const bossY = boss ? (boss.hits[0] ? boss.hits[0].w.y : 3) : 2;
    const look = new V3(P.pos.x, P.pos.y + 1.6, P.pos.z).lerp(new V3(tgt.x, bossY, tgt.z), clamp(0.45 - Math.max(0, 8 - d) * 0.03 - P.pos.y * 0.015, 0.15, 0.45));
    if (P.kabT > 0 && G.mode === 'play') {
      // かぶとわりは 横から 見せる
      const side = new V3(-f.z, 0, f.x);
      want.set(P.pos.x + side.x * 9 - f.x * 4, Math.max(2.5, P.pos.y * 0.55 + 2.5), P.pos.z + side.z * 9 - f.z * 4);
      look.set(P.pos.x + f.x * 1.5, Math.max(1.5, P.pos.y * 0.6 + 0.8), P.pos.z + f.z * 1.5);
    }
    if (G.mode === 'intro' && boss) {
      // 登場：ボスのまわりをまわる
      const a = G.introT * 0.5 + boss.yaw + 0.5;
      const R = boss.def.radius * 3.2 + big * 1.2 + 4;
      want.set(boss.pos.x + Math.sin(a) * R, big * 0.8 + 3, boss.pos.z + Math.cos(a) * R);
      look.set(boss.pos.x, big * 0.45, boss.pos.z);
    }
    if (G.mode === 'clear' && boss) {
      const R = boss.def.radius * 3.2 + big * 1.2 + 4;
      want.set(boss.pos.x + Math.sin(G.clock * 0.3) * R, big * 0.9 + 3, boss.pos.z + Math.cos(G.clock * 0.3) * R);
      look.set(boss.pos.x, big * 0.4, boss.pos.z);
    }
    const k = snap ? 1 : 1 - Math.exp(-6 * dt);
    camPos.lerp(want, k);
    camLook.lerp(look, snap ? 1 : 1 - Math.exp(-8 * dt));
    camera.position.copy(camPos);
    if (G.shake > 0) {
      camera.position.add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(G.shake * 0.5));
      G.shake = Math.max(0, G.shake - dt * 2.5);
    }
    camera.lookAt(camLook);
  }

  // ================= れんしゅう =================
  const TUT = [
    ['move', 'スティックで うごく'],
    ['dash', 'ながく たおして ダッシュ'],
    ['jump', 'ジャンプ'],
    ['fly', 'ジャンプ ながおしで とぶ'],
    ['sword', 'ちかくで アタック（ソード）'],
    ['baz', 'とおくで アタック（バズーカ）'],
    ['kabuto', 'かぶとわり'],
  ];
  let tutState = {};
  function tutDone(k) {
    if (!boss || !boss.practice || tutState[k]) return;
    tutState[k] = true;
    SFX.ok();
    renderTut();
    if (TUT.every(([key]) => tutState[key])) setTimeout(() => { if (boss && boss.practice && G.mode === 'play') stageClear(); }, 900);
  }
  function renderTut() {
    const el = $('tut');
    let firstOpen = true;
    el.innerHTML = TUT.map(([k, t]) => {
      if (tutState[k]) return `<div class="ok">✔ ${t}</div>`;
      const cls = firstOpen ? 'now' : ''; firstOpen = false;
      const extra = k === 'kabuto' ? (easy() ? '<br>　（くうちゅうで アタック ながおし）' : '<br>　（くうちゅうで スティック した＋アタック ながおし）') : '';
      return `<div class="${cls}">□ ${t}${cls ? extra : ''}</div>`;
    }).join('');
  }

  // ================= ステージの流れ =================
  const STAGES = [
    { key: 'dummy', theme: 'practice', title: 'れんしゅう' },
    { key: 'cray', theme: 'swamp', title: 'ステージ1　ぬま' },
    { key: 'tank', theme: 'factory', title: 'ステージ2　こうじょう' },
    { key: 'dragon', theme: 'ice', title: 'ステージ3　こおりの たにま' },
  ];
  function startStage(i) {
    G.stage = i;
    const st = STAGES[i];
    removeBoss();
    while (projs.length) removeProj(0);
    buildArena(st.theme);
    boss = makeBoss(st.key);
    boss.pos.set(0, 0, -16);
    boss.yaw = 0;
    P.pos.set(0, 0, 14); P.vel.set(0, 0, 0); P.yaw = Math.PI;
    P.hp = P.max; P.boost = 100; P.down = false; P.plunge = false; P.flying = false; P.invuln = 0;
    hero.rotation.x = 0; hero.visible = true;
    G.time = 0; G.stageScore = 0; G.continues = 0; G.slow = 1;
    $('bossName').textContent = boss.def.name;
    $('bossBar').classList.remove('rage');
    $('bossBox').classList.toggle('hide', !!boss.practice);
    tutState = {};
    $('tut').classList.toggle('hide', !boss.practice);
    if (boss.practice) renderTut();
    showScreen(null);
    $('hud').classList.remove('hide');
    $('ctrl').classList.add('hide');
    bossUpdate(boss, 0);
    if (boss.practice) { G.mode = 'play'; $('ctrl').classList.remove('hide'); stickHome(); banner('れんしゅう<small>みぎの リストを やってみよう</small>', 2.2); updateCamera(0, true); }
    else { G.mode = 'intro'; G.introT = 0; banner(st.title + '<small>' + (boss.def.appear || boss.def.name) + ' が あらわれた！</small>', 2.6); updateCamera(0, true); SFX.warn(); }
    updateHud(true);
  }
  function bossDefeat() {
    if (boss.dead) return;
    boss.dead = true; boss.atk = null;
    while (tele.children.length) killTele(tele.children[0]);
    G.mode = 'clear';
    G.slow = 0.35; G.slowT = 1.2;
    banner('げきは！', 2.2);
    SFX.boom(); setTimeout(SFX.clear, 600);
    $('ctrl').classList.add('hide');
    setTimeout(stageClear, 3200);
  }
  function stageClear() {
    G.mode = 'result';
    const st = STAGES[G.stage];
    $('ctrl').classList.add('hide');
    const el = $('resultIn');
    if (boss.practice) {
      SFX.clear();
      el.innerHTML = `<h2>れんしゅう クリア！</h2><div class="res">これで じゅんびは ばっちり！</div>
        <div class="row"><button class="ui big" id="rNext">ステージ1へ</button></div>
        <div class="row"><button class="ui" id="rAgain">もういちど</button><button class="ui gray" id="rTitle">タイトルへ</button></div>`;
    } else {
      const par = boss.def.par;
      const hpR = P.hp / P.max;
      const timeBonus = Math.max(0, Math.round((par * 2 - G.time) * 10));
      const hpBonus = Math.round(hpR * 1000);
      const total = G.stageScore + timeBonus + hpBonus;
      G.score += total;
      let rank = 'B';
      if (G.continues === 0 && G.time <= par && hpR >= 0.5) rank = 'S';
      else if (G.continues === 0 && (G.time <= par * 1.6 || hpR >= 0.4)) rank = 'A';
      const last = G.stage === 3;
      el.innerHTML = `<h2>${boss.def.name} を たおした！</h2>
        <div class="rank">${rank}</div>
        <div class="res">タイム ${fmtTime(G.time)}　のこり たいりょく ${Math.round(hpR * 100)}%<br>
        こうげき ${G.stageScore}　＋ タイム ${timeBonus}　＋ たいりょく ${hpBonus}<br>
        ${G.continues ? 'コンティニュー ' + G.continues + 'かい<br>' : ''}このステージ <b style="color:#ffd35c">${total}</b> ポイント</div>
        <div class="row">${G.story && !last ? '<button class="ui big" id="rNext">つぎの ステージへ</button>' : ''}${G.story && last ? '<button class="ui big" id="rEnd">エンディング</button>' : ''}</div>
        <div class="row"><button class="ui" id="rAgain">もういちど</button><button class="ui gray" id="rTitle">タイトルへ</button></div>`;
    }
    showScreen('result');
    const nx = $('rNext'), ag = $('rAgain'), tt = $('rTitle'), en = $('rEnd');
    if (nx) nx.onclick = () => { if (boss && boss.practice) { G.story = true; G.score = 0; } startStage(G.stage + 1); };
    if (ag) ag.onclick = () => startStage(G.stage);
    if (tt) tt.onclick = toTitle;
    if (en) en.onclick = ending;
  }
  function ending() {
    $('resultIn').innerHTML = `<h1>ぜんぶ クリア！</h1><div class="res">きょだいボスを ぜんぶ たおした！<br>ごうけい スコア</div><div class="rank">${G.score}</div>
      <div class="row"><button class="ui big" id="rTitle2">タイトルへ</button></div>`;
    $('rTitle2').onclick = toTitle;
    SFX.clear();
  }
  // やられた → 10びょう つづける？
  let contT = 0, contLastSec = 0;
  function playerDown() {
    P.down = true; P.downT = 0; P.plunge = false; P.flying = false;
    G.mode = 'down';
    $('ctrl').classList.add('hide');
    setTimeout(() => {
      if (G.mode !== 'down') return;
      G.mode = 'cont'; contT = 10; contLastSec = 10;
      $('contNum').textContent = '10';
      showScreen('cont');
    }, 1400);
  }
  function doContinue() {
    if (G.mode !== 'cont') return;
    G.continues++;
    P.hp = P.max; P.boost = 100; P.down = false; P.invuln = 2.5;
    hero.rotation.x = 0;
    if (boss) { boss.atk = null; boss.cool = 2.5; while (tele.children.length) killTele(tele.children[0]); }
    while (projs.length) removeProj(0);
    showScreen(null);
    $('ctrl').classList.remove('hide'); stickHome();
    G.mode = 'play';
    banner('がんばれ！', 1.2);
  }
  function gameOver() {
    $('resultIn').innerHTML = `<h1 style="color:#ff6a5a;text-shadow:0 4px 0 #400">ゲームオーバー</h1>
      <div class="res">${boss ? boss.def.name + ' の たいりょく のこり ' + Math.ceil(boss.hp / boss.max * 100) + '%' : ''}</div>
      <div class="row"><button class="ui big" id="goAgain">もういちど</button></div>
      <div class="row"><button class="ui gray" id="goTitle">タイトルへ</button></div>`;
    G.mode = 'result';
    showScreen('result');
    $('goAgain').onclick = () => startStage(G.stage);
    $('goTitle').onclick = toTitle;
  }
  $('bCont').onclick = doContinue;
  $('bGiveUp').onclick = () => { if (G.mode === 'cont') gameOver(); };

  function showScreen(id) {
    ['title', 'result', 'cont', 'pause'].forEach((s) => $(s).classList.toggle('hide', s !== id));
  }
  function toTitle() {
    G.mode = 'title'; G.paused = false;
    showScreen('title');
    $('hud').classList.add('hide'); $('ctrl').classList.add('hide');
    removeBoss();
    while (projs.length) removeProj(0);
    buildArena('practice');
    boss = makeBoss('cray'); boss.pos.set(0, 0, -6); boss.practice = true;
    P.pos.set(0, 0, 8); P.yaw = Math.PI;
    hero.rotation.x = 0;
  }
  let pauseFrom = null;
  function togglePause() {
    if (G.mode === 'play' || G.mode === 'intro') { pauseFrom = G.mode; G.mode = 'paused'; showScreen('pause'); }
    else if (G.mode === 'paused') { G.mode = pauseFrom; showScreen(null); }
  }
  $('bResume').onclick = togglePause;
  $('bRetry').onclick = () => startStage(G.stage);
  $('bToTitle').onclick = toTitle;
  document.addEventListener('visibilitychange', () => { if (document.hidden && (G.mode === 'play' || G.mode === 'intro')) togglePause(); });

  // タイトル
  $('bStart').onclick = () => { G.story = true; G.score = 0; startStage(1); };
  document.querySelectorAll('.stagebtn').forEach((b) => (b.onclick = () => { const i = +b.dataset.stage; G.story = i === 0; G.score = 0; startStage(i); }));
  const setDiff = (d) => { G.diff = d; $('dEasy').classList.toggle('sel', d === 'easy'); $('dNormal').classList.toggle('sel', d === 'normal'); };
  $('dEasy').onclick = () => setDiff('easy');
  $('dNormal').onclick = () => setDiff('normal');
  $('bSound').onclick = () => { G.sound = !G.sound; $('bSound').textContent = 'おと：' + (G.sound ? 'あり' : 'なし'); if (G.sound) SFX.ok(); };

  // ================= HUD =================
  const fmtTime = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  let lastAtkMode = '';
  function updateHud(force) {
    if (boss && !boss.practice) {
      const k = (boss.hp / boss.max * 100) + '%';
      $('bossBar').children[1].style.width = k; $('bossBar').children[0].style.width = k;
    }
    const hk = (P.hp / P.max * 100) + '%';
    $('hpBar').children[1].style.width = hk; $('hpBar').children[0].style.width = hk;
    $('hpBar').classList.toggle('low', P.hp / P.max < 0.3);
    $('bstBar').children[0].style.width = P.boost + '%';
    $('score').firstChild.nodeValue = String(G.score + G.stageScore);
    $('timer').textContent = boss && boss.practice ? '' : fmtTime(G.time);
    const m = distToBoss() < 3.4 ? 'sword' : (P.ammo > 0 ? 'baz' : 'empty');
    if (m !== lastAtkMode || force) {
      lastAtkMode = m;
      $('btnAtk').classList.toggle('baz', m === 'baz');
      $('btnAtk').classList.toggle('empty', m === 'empty');
      $('atkIc').textContent = m === 'sword' ? '⚔' : m === 'baz' ? '💥' : '✕';
      $('atkTx').textContent = m === 'sword' ? 'ソード' : m === 'baz' ? 'バズーカ' : 'たまぎれ';
    }
    // バズーカの たまの 数（ボタンの 上の 点）
    const pipStr = '●'.repeat(P.ammo) + '○'.repeat(AMMO_MAX - P.ammo);
    if (pipStr !== lastPips) { lastPips = pipStr; $('ammo').textContent = pipStr; }
    const cb = P.combo >= 2 ? P.combo + ' れんげき' : '';
    if (cb !== lastCombo) { lastCombo = cb; $('combo').textContent = cb; $('combo').classList.toggle('on', !!cb); }
  }
  let lastPips = '', lastCombo = '';

  // ================= メインループ =================
  let last = performance.now();
  let errCount = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    try { frame(now); } catch (e) {
      // 1回の まちがいで 止まらないように。画面にも 出す
      if (errCount++ < 3) { console.error(e); showErr((e && e.message) || String(e)); }
      try { renderer.render(scene, camera); } catch (_) { /* なし */ }
    }
  }
  function frame(now) {
    const rawDt = (now - last) / 1000;
    if (rawDt > 0 && rawDt < 0.2 && G.mode === 'play') autoQuality(rawDt);
    let dt = Math.min(0.05, rawDt);
    last = now;
    if (G.mode === 'paused') { renderer.render(scene, camera); return; }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.remove('on'); }
    if (G.slowT > 0) { G.slowT -= dt; if (G.slowT <= 0) G.slow = 1; }
    if (G.hitstop > 0) { G.hitstop -= dt; dt = 0; }
    const sdt = dt * G.slow;
    G.clock += sdt;

    if (G.mode === 'title') {
      // タイトルの うしろで ザリガニを うごかす
      if (boss) { boss.yaw += sdt * 0.2; bossUpdate(boss, sdt); }
      P.yaw = Math.PI;
      hero.userData.input.speed = 0.3; placeHero(); hero.userData.update(G.clock);
      const a = G.clock * 0.15;
      camera.position.set(Math.sin(a) * 18, 7, Math.cos(a) * 18 + 1);
      camera.lookAt(0, 2, 0);
    } else {
      if (G.mode === 'intro') {
        G.introT += dt;
        if (G.introT > 2.8 || inp.atkP || inp.jumpP) { G.mode = 'play'; $('ctrl').classList.remove('hide'); stickHome(); banner('スタート！', 0.8); inp.atkP = inp.jumpP = false; }
      }
      if (G.mode === 'play') G.time += sdt;
      if (G.mode === 'cont') {
        contT -= dt;
        const s = Math.ceil(contT);
        if (s !== contLastSec) { contLastSec = s; $('contNum').textContent = String(Math.max(0, s)); SFX.tick(); }
        if (contT <= 0) gameOver();
      }
      if (G.mode === 'play' || G.mode === 'down' || G.mode === 'clear' || G.mode === 'cont') heroUpdate(sdt);
      else { placeHero(); hero.userData.update(G.clock); }
      if (boss) bossUpdate(boss, (G.mode === 'intro') ? sdt * 0.4 : sdt);
      updateProjs(sdt);
      updateCamera(dt);
      if (G.mode !== 'result') updateHud();
    }
    updateParts(sdt);
    updateRings(sdt);
    updatePops(dt);
    if (arena) arena.userData.anim.forEach((f) => f(sdt));
    sky.position.copy(camera.position);
    sunFollow(P.pos.x, P.pos.z);
    // 位置が こわれたら（NaN）もとに もどす
    if (!isFinite(P.pos.x + P.pos.y + P.pos.z)) { P.pos.set(0, 0, 14); P.vel.set(0, 0, 0); P.plunge = false; }
    if (P.vel && !isFinite(P.vel.x + P.vel.y + P.vel.z)) P.vel.set(0, 0, 0);
    if (boss && !isFinite(boss.pos.x + boss.pos.z + boss.yaw)) { boss.pos.set(0, 0, -16); boss.yaw = 0; }
    // カメラが こわれたら（NaN）もとに もどす
    if (!isFinite(camera.position.x + camera.position.y + camera.position.z)) { camPos.set(P.pos.x, 8, P.pos.z + 14); camLook.copy(P.pos); camera.position.copy(camPos); camera.lookAt(P.pos); }
    renderer.render(scene, camera);
  }

  // テスト用
  window.__G = { G, P, hero, renderer, camera, scene, get boss() { return boss; }, startStage, inp, hurtPlayer, hitBoss, doContinue };

  resize();
  toTitle();
  stickHome();
  $('loading').remove();
  requestAnimationFrame(loop);
})();
