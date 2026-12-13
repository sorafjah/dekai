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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 500);
  const hemi = new T.HemisphereLight(0xffffff, 0x4a5868, 0.95);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xffffff, 0.85);
  sun.position.set(25, 45, 18);
  scene.add(sun);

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
  const SFX = {
    slash() { noise(0.18, 0.25, 1500, 9000); tone(900, 0.12, 'sawtooth', 0.05, 300); },
    shot() { noise(0.25, 0.3, 80, 1200); tone(160, 0.2, 'square', 0.1, 60); },
    hit() { tone(520, 0.08, 'square', 0.1, 260); noise(0.1, 0.15, 400, 4000); },
    weak() { tone(880, 0.1, 'square', 0.12, 1320); tone(1320, 0.18, 'triangle', 0.1, 1760); },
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
    parts.push({ m, v: new V3(), life: 0, max: 1, g: 0, s: 1, on: false });
  }
  let partIdx = 0;
  function burst(pos, color, n, speed, size, life, grav) {
    for (let i = 0; i < n; i++) {
      const p = parts[partIdx++ % parts.length];
      p.on = true; p.m.visible = true;
      p.m.position.copy(pos);
      p.v.set(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.4, 1));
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
      p.m.scale.setScalar(p.s * (0.3 + 0.7 * k));
      p.m.material.opacity = Math.min(1, k * 1.5);
      p.m.rotation.x += dt * 5;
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
      ctx.fillStyle = '#6c6a42'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 120, ['#5a5035', '#7d7a4c', '#4f5f3a', '#6b5d3f'], 8, 34, 0.4);
      blobs(ctx, S, R, 26, ['#3f6a66'], 5, 18, 0.5);
      blobs(ctx, S, R, 30, ['#8a9a4a'], 3, 9, 0.5);
      strokes(ctx, S, R, 300, '#40361f', 10, 1.5, 0.35, false);
    },
    factory(ctx, S, R) {
      ctx.fillStyle = '#5d636b'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 80, ['#555b63', '#676d75', '#4f555d'], 10, 40, 0.3);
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
      ctx.fillStyle = '#e6f0f8'; ctx.fillRect(0, 0, S, S);
      blobs(ctx, S, R, 90, ['#d3e6f4', '#f7fcff', '#c6dcee', '#dcecf8'], 12, 50, 0.45);
      ctx.strokeStyle = '#a9c9e2'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.8; ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        let x = R() * S, y = R() * S, a = R() * 6.28;
        const pts = [[x, y]];
        for (let k = 0; k < 6; k++) { a += (R() - 0.5) * 1.2; x += Math.cos(a) * 26; y += Math.sin(a) * 26; pts.push([x, y]); }
        wrap(ctx, S, () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach((q) => ctx.lineTo(q[0], q[1])); ctx.stroke(); });
      }
      ctx.globalAlpha = 1;
      blobs(ctx, S, R, 70, ['#ffffff'], 1, 3, 0.8);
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
    practice: { sky: 0xbfe0f5, ground: 0x7fa36a, fog: [60, 160] },
    swamp: { sky: 0xb9d4c2, ground: 0x6d7a48, fog: [50, 140] },
    factory: { sky: 0xa8b4c0, ground: 0x5d636b, fog: [55, 150] },
    ice: { sky: 0xd4e9f7, ground: 0xe6f0f8, fog: [50, 140] },
  };
  function M(color, o) { return new T.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.8 }, o || {})); }
  function buildArena(theme) {
    if (arena) {
      scene.remove(arena);
      arena.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    arena = new T.Group();
    const th = THEMES[theme];
    scene.background = new T.Color(th.sky);
    scene.fog = new T.Fog(th.sky, th.fog[0], th.fog[1]);
    const gRep = theme === 'factory' ? 20 : 40;
    const ground = new T.Mesh(new T.CircleGeometry(160, 48), new T.MeshStandardMaterial({ color: 0xffffff, map: getTex(theme, gRep), roughness: theme === 'ice' ? 0.35 : 0.9, metalness: theme === 'factory' ? 0.25 : 0 }));
    ground.rotation.x = -Math.PI / 2;
    arena.add(ground);
    // うごける範囲の線
    const edge = new T.Mesh(new T.RingGeometry(ARENA_R + 0.6, ARENA_R + 1.2, 64), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    edge.rotation.x = -Math.PI / 2; edge.position.y = 0.03;
    arena.add(edge);
    const add = (m, x, y, z) => { m.position.set(x, y, z); arena.add(m); return m; };
    const ringProps = (n, fn) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rnd(-0.08, 0.08); const r = ARENA_R + rnd(4, 14); fn(Math.cos(a) * r, Math.sin(a) * r, i); } };
    if (theme === 'practice') {
      ringProps(26, (x, z) => { const h = rnd(3, 7); add(new T.Mesh(new T.ConeGeometry(rnd(1.5, 2.5), h, 6), M(0x3f8a4a)), x, h / 2, z); });
    } else if (theme === 'swamp') {
      for (let i = 0; i < 9; i++) {
        const w = new T.Mesh(new T.CircleGeometry(rnd(3, 7), 10), M(0x3f6f73, { roughness: 0.2, metalness: 0.2 }));
        w.rotation.x = -Math.PI / 2;
        const a = rnd(0, 6.28), r = rnd(8, 38);
        add(w, Math.cos(a) * r, 0.04, Math.sin(a) * r);
      }
      ringProps(40, (x, z, i) => {
        if (i % 3 === 0) { const h = rnd(2, 4); add(new T.Mesh(new T.DodecahedronGeometry(h, 0), M(0x7d7566, { map: getTex('rock', 2) })), x, h * 0.4, z); }
        else for (let k = 0; k < 4; k++) { const h = rnd(2, 5); add(new T.Mesh(new T.ConeGeometry(0.15, h, 4), M(0x8a9a3a)), x + rnd(-1.5, 1.5), h / 2, z + rnd(-1.5, 1.5)); }
      });
      for (let i = 0; i < 30; i++) { const a = rnd(0, 6.28), r = rnd(6, 40), h = rnd(0.8, 1.8); add(new T.Mesh(new T.ConeGeometry(0.08, h, 3), M(0x9aaa44)), Math.cos(a) * r, h / 2, Math.sin(a) * r); }
    } else if (theme === 'factory') {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const s = new T.Mesh(new T.BoxGeometry(2.2, 0.06, 0.8), M(i % 2 ? 0x222222 : 0xf2c21a));
        s.rotation.y = -a; add(s, Math.cos(a) * (ARENA_R + 2.5), 0.05, Math.sin(a) * (ARENA_R + 2.5));
      }
      const cols = [0x2f6db5, 0xc0412f, 0x3b8a4f, 0xd08a22];
      ringProps(22, (x, z, i) => {
        const c = new T.Mesh(new T.BoxGeometry(6, 5, 12), M(cols[i % 4], { map: getTex('corrugated', [3, 1]) }));
        c.rotation.y = Math.atan2(x, z); add(c, x, 2.5, z);
        if (i % 2) { const c2 = c.clone(); c2.material = M(cols[(i + 1) % 4], { map: getTex('corrugated', [3, 1]) }); c2.position.y = 7.5; arena.add(c2); }
      });
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.3; add(new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 30, 10), M(0x9aa2aa, { metalness: 0.5, map: getTex('corrugated', [4, 3]) })), Math.cos(a) * 60, 15, Math.sin(a) * 60); }
    } else if (theme === 'ice') {
      ringProps(34, (x, z, i) => {
        if (i % 2) { const h = rnd(10, 22); const m = add(new T.Mesh(new T.CylinderGeometry(rnd(3, 6), rnd(6, 9), h, 6), M(0xc4d4e4, { map: getTex('frost', [2, 3]) })), x, h / 2, z); m.rotation.y = rnd(0, 3); }
        else { const h = rnd(4, 9); const m = add(new T.Mesh(new T.OctahedronGeometry(h * 0.5, 0), M(0x8fd3ff, { roughness: 0.15, metalness: 0.2, emissive: 0x1a5f8a, emissiveIntensity: 0.3 })), x, h * 0.4, z); m.scale.y = 1.8; m.rotation.set(rnd(-0.3, 0.3), rnd(0, 3), rnd(-0.3, 0.3)); }
      });
      for (let i = 0; i < 14; i++) { const a = rnd(0, 6.28), r = rnd(8, 40), h = rnd(0.6, 1.6); const m = add(new T.Mesh(new T.OctahedronGeometry(h * 0.4, 0), M(0xa8e0ff, { roughness: 0.15 })), Math.cos(a) * r, h * 0.3, Math.sin(a) * r); m.scale.y = 1.6; }
      // ゆき
      const sg = new T.BufferGeometry(); const n = 400; const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = rnd(-50, 50); arr[i * 3 + 1] = rnd(0, 30); arr[i * 3 + 2] = rnd(-50, 50); }
      sg.setAttribute('position', new T.BufferAttribute(arr, 3));
      const snow = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.25 }));
      snow.userData.snow = true; arena.add(snow);
    }
    scene.add(arena);
  }

  // ================= 主人公 =================
  const hero = Models.skater();
  hero.userData.mode = 'game';
  scene.add(hero);
  const blob = (r) => { const m = new T.Mesh(new T.CircleGeometry(r, 20), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })); m.rotation.x = -Math.PI / 2; scene.add(m); return m; };
  const heroShadow = blob(0.8);
  const P = {
    pos: new V3(), vel: new V3(), yaw: 0, hp: 100, max: 100, boost: 100,
    grounded: true, invuln: 0, hurtT: 0, down: false, downT: 0,
    dash: false, dashHold: 0, dashDir: new V3(), dashInv: 0,
    jumpHoldT: 0, flying: false,
    atkHoldT: 0, plunge: false, plungeArmed: false,
    swordT: -1, swordHit: false, swordCd: 0, bazCd: 0, kbT: 0,
  };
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
      const mk = new T.Mesh(new T.OctahedronGeometry(1, 0), new T.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9, depthTest: false }));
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
        const s = 0.6 / wsV.x;
        h.mk.scale.set(s, s * 1.4, s);
        h.mk.rotation.y += 0.05;
        h.mk.material.opacity = 0.6 + 0.35 * Math.sin(G.clock * 6);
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
    if (h.weak) dmg = Math.round(base * 2.5);
    if (b.def.armor && !h.weak) dmg = Math.round(dmg * b.def.armor);
    b.hp = Math.max(0, b.hp - dmg);
    const pts = dmg * (h.weak ? 3 : 1) * (kind === 'kabuto' ? 2 : 1);
    G.stageScore += pts;
    b.flash = 1;
    G.hitstop = kind === 'kabuto' ? 0.12 : kind === 'sword' ? 0.07 : 0.03;
    G.shake = Math.max(G.shake, kind === 'kabuto' ? 0.7 : 0.25);
    const pp = at.clone();
    if (h.weak) { popup(pp, dmg, 'weak', 'じゃくてん！'); SFX.weak(); burst(at, 0xffe14a, 18, 12, 0.35, 0.5); }
    else { popup(pp, dmg, ''); SFX.hit(); }
    burst(at, kind === 'baz' ? 0xff9a2a : 0x9be8ff, 12, 9, 0.25, 0.4);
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
      name: 'きょだいザリガニ', hp: 900, radius: 4.2, height: 4.5, theme: 'swamp', par: 100,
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
        { name: 'とっしん', range: [12, 99], w: 2, tw: 1.0, ta: 0.85, tr: 0.9,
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
      name: 'キャタピラロボ', hp: 1100, radius: 4.6, height: 10, theme: 'factory', par: 120, armor: 0.85,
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
        addHit(b, pt.body, [0, 1.05, -1.45], 0.28, true);  // じゃくてん：せなかの エンジン
        b.waist = 0;
        b.pose = { raise: 0, spread: 0, slam: 0 };
      },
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
        { name: 'ミサイル', range: [8, 99], w: 3, tw: 0.8, ta: 0.6, tr: 0.6,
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
        { name: 'とっしん', range: [13, 99], w: 2, tw: 1.1, ta: 1.1, tr: 1.0,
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
      name: 'こおりのドラゴン', hp: 1300, radius: 3.8, height: 7, theme: 'ice', par: 140,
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
        addHit(b, pt.head, [0, 0.2, 0.3], 0.5, true);   // じゃくてん：あたま
        b.alt = 0; b.altWant = 0;
        b.baseY = 3.2 * b.S;
      },
      move(b, dt) {
        faceTo(b, P.pos.x, P.pos.z, 1.8, dt);
        b.moving = keepRange(b, dt, 9, 15, 6);
      },
      anim(b, dt) {
        b.alt = lerp(b.alt, b.altWant, 1 - Math.pow(0.05, dt));
        b.model.userData.flap = b.alt > 2 ? 1.6 : 1;
        // こおりのかたまり（モデルのブレスで出る）
        const bo = b.pt.boulder;
        if (b.model.userData.boulderActive && !b.bHit) {
          const p = bo.getWorldPosition(new V3());
          const r = bo.scale.x * b.S;
          if (p.distanceTo(P.pos.clone().add(new V3(0, 1, 0))) < r + 0.8) b.bHit = hurtPlayer(14, p, 14);
        }
        if (!b.model.userData.boulderActive) b.bHit = false;
      },
      post(b) { b.model.position.y = b.baseY + b.alt; if (b.bite) b.pt.head.rotation.x -= 0.5 * b.bite; },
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
        { name: 'つらら おとし', range: [12, 99], w: 2, tw: 0.7, ta: 1.0, tr: 0.6,
          wind(b, a, k) { b.altWant = 3 * k; },
          onAct(b, a) { a.n = 0; a.max = b.rage ? 10 : 6; tone(200, 0.6, 'sawtooth', 0.12, 80); },
          act(b, a, k) {
            const want = Math.floor(k * a.max);
            while (a.n < want) {
              a.n++;
              const tgt = P.pos.clone().add(a.n === 1 ? new V3() : new V3(rnd(-7, 7), 0, rnd(-7, 7)));
              spawnIcicle(tgt, 1.3);
            }
          },
          rec(b) { b.altWant = 0; } },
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
    b.mats = prepFlash(b.model);
    scene.add(b.model);
    b.shadow = blob(def.radius * 0.9);
    b.yaw = 0;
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
    let sum = 0; list.forEach((a) => (sum += a.w + (a.strong ? 3 : 0)));
    let r = Math.random() * sum;
    for (const a of list) { r -= a.w + (a.strong ? 3 : 0); if (r <= 0) return a; }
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
      if (!b.atk) {
        def.move(b, dt);
        b.cool -= dt * b.spd;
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
  function startAttack(b, a) {
    const A = { def: a, t: 0, phase: 'wind' };
    const winMul = (easy() ? 1.3 : 1) * (b.rage ? 0.85 : 1);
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

    // こうげき
    if (atkP && !P.plunge) attackPress();
    if (inp.atk) P.atkHoldT += dt; else P.atkHoldT = 0;
    if (P.grounded && P.atkHoldT < 0) P.atkHoldT = -99;
    const wantDown = easy() ? true : iy < -0.45;
    if (!P.grounded && !P.plunge && P.pos.y > 1.2 && inp.atk && P.atkHoldT > 0.3 && wantDown) startPlunge();

    // 重力
    if (P.plunge) {
      P.vel.y = -38;
      // ちかくに ボスがいれば すいよせる
      const n = boss && !boss.dead ? nearestHit(boss, P.pos) : null;
      if (n && n.h) {
        const dx = n.h.w.x - P.pos.x, dz = n.h.w.z - P.pos.z, dd = Math.hypot(dx, dz);
        if (dd < 7 && dd > 0.3) { P.vel.x = dx / dd * Math.min(14, dd * 4); P.vel.z = dz / dd * Math.min(14, dd * 4); }
        else { P.vel.x *= 0.9; P.vel.z *= 0.9; }
      }
    }
    else if (!P.flying) P.vel.y -= GRAV * dt;
    P.pos.addScaledVector(P.vel, dt);
    if (P.plunge) plungeCheck();
    if (P.pos.y <= 0) {
      if (!P.grounded) { burst(P.pos.clone().add(new V3(0, 0.1, 0)), 0xdddddd, 5, 3, 0.2, 0.3); }
      if (P.plunge) plungeLand();
      P.pos.y = 0; P.vel.y = 0; P.grounded = true;
    } else P.grounded = false;

    // ボスと重ならない
    if (boss && !boss.dead) {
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
      // すこし ふみこむ
      if (boss) { const f = new V3(boss.pos.x - P.pos.x, 0, boss.pos.z - P.pos.z).normalize(); P.vel.addScaledVector(f, 5); }
    } else {
      if (P.bazCd > 0) return;
      P.bazCd = 0.55;
      const mz = hero.userData.parts.muzzle.getWorldPosition(new V3());
      const aim = boss ? (weakHit(boss) || bodyHit(boss)).w.clone() : mz.clone().add(new V3(0, 0, -10));
      const v = aim.sub(mz).normalize().multiplyScalar(42);
      spawnProj({ pos: mz, vel: v, r: 0.35, dmg: 22, life: 2, kind: 'shell' });
      burst(mz, 0xffd080, 6, 4, 0.2, 0.25, 0);
      SFX.shot();
      P.vel.addScaledVector(v.clone().normalize(), -3);
    }
  }
  function startPlunge() {
    P.plunge = true; P.flying = false; P.plungeHit = false; P.atkHoldT = -99;
    P.invuln = Math.max(P.invuln, 0.1);
    tone(1200, 0.25, 'sawtooth', 0.1, 300);
    banner('かぶとわり！', 0.7);
  }
  const qA = new T.Quaternion(), m4 = new T.Matrix4();
  function plungePose() {
    const pt = hero.userData.parts;
    pt.armR.sh.rotation.set(-1.4, 0, 0.1);
    pt.armR.el.rotation.x = -0.4;
    hero.updateMatrixWorld(true);
    const f = new V3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    const z = new V3(0, -1, 0), y = f.clone(), x = new V3().crossVectors(y, z);
    m4.makeBasis(x, y, z);
    const qd = new T.Quaternion().setFromRotationMatrix(m4);
    pt.sword.parent.getWorldQuaternion(qA);
    pt.sword.quaternion.copy(qA.invert().multiply(qd));
    if (Math.random() < 0.8) burst(pt.swordTip.getWorldPosition(new V3()), 0x9be8ff, 1, 2, 0.25, 0.3, -5);
  }
  function plungeCheck() {
    if (!boss || boss.dead || P.plungeHit) return;
    const tip = hero.userData.parts.swordTip.getWorldPosition(new V3());
    let hit = null;
    boss.hits.forEach((h) => { if (h.w.distanceTo(tip) < h.wr + 0.9) { if (!hit || h.weak) hit = h; } });
    if (hit) {
      P.plungeHit = true;
      hitBoss(hit, 110, tip, 'kabuto');
      shockRing(new V3(P.pos.x, 0, P.pos.z), 5, 0x9be8ff);
      // はねかえる
      P.plunge = false; P.vel.y = 9; P.invuln = Math.max(P.invuln, 0.5);
      const away = new V3(P.pos.x - boss.pos.x, 0, P.pos.z - boss.pos.z).normalize().multiplyScalar(7);
      P.vel.x = away.x; P.vel.z = away.z;
    }
  }
  function plungeLand() {
    P.plunge = false;
    SFX.boom();
    G.shake = Math.max(G.shake, 0.4);
    shockRing(new V3(P.pos.x, 0, P.pos.z), 5, 0x9be8ff);
    burst(new V3(P.pos.x, 0.3, P.pos.z), 0x9be8ff, 16, 10, 0.3, 0.5);
    // 着地のしょうげきは（足元のボスに当たる）
    if (boss && !boss.dead && !P.plungeHit) {
      const c = new V3(P.pos.x, 0.5, P.pos.z);
      const n = nearestHit(boss, c);
      if (n.d < 3.5) hitBoss(n.h, 70, c, 'kabuto');
    }
  }

  // ================= カメラ =================
  const camPos = new V3(0, 6, 12), camLook = new V3();
  function updateCamera(dt, snap) {
    const tgt = boss ? boss.pos : new V3(0, 0, -10);
    const f = new V3(tgt.x - P.pos.x, 0, tgt.z - P.pos.z);
    const d = f.length();
    if (d > 0.5) f.normalize(); else f.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    const big = boss ? boss.def.height : 4;
    const D = 8 + big * 0.35 + Math.max(0, 6 - d) * 0.4;
    const H = 3.4 + big * 0.18 + P.pos.y * 0.9;
    const want = new V3(P.pos.x - f.x * D, H, P.pos.z - f.z * D);
    const bossY = boss ? (boss.hits[0] ? boss.hits[0].w.y : 3) : 2;
    const look = new V3(P.pos.x, P.pos.y + 1.6, P.pos.z).lerp(new V3(tgt.x, bossY, tgt.z), clamp(0.45 - Math.max(0, 8 - d) * 0.03 - P.pos.y * 0.015, 0.15, 0.45));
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
    else { G.mode = 'intro'; G.introT = 0; banner(st.title + '<small>' + boss.def.name + ' が あらわれた！</small>', 2.6); updateCamera(0, true); SFX.warn(); }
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
    const m = distToBoss() < 3.4 ? 'sword' : 'baz';
    if (m !== lastAtkMode || force) {
      lastAtkMode = m;
      $('btnAtk').classList.toggle('baz', m === 'baz');
      $('atkIc').textContent = m === 'sword' ? '⚔' : '💥';
      $('atkTx').textContent = m === 'sword' ? 'ソード' : 'バズーカ';
    }
  }

  // ================= メインループ =================
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    let dt = Math.min(0.05, (now - last) / 1000);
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
    if (arena) arena.children.forEach((o) => { if (o.userData.snow) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - sdt * 3; if (y < 0) y += 30; a.setY(i, y); } a.needsUpdate = true; o.position.set(camera.position.x, 0, camera.position.z); } });
    renderer.render(scene, camera);
  }

  // テスト用
  window.__G = { G, P, get boss() { return boss; }, startStage, inp, hurtPlayer, hitBoss, doContinue };

  resize();
  toTitle();
  stickHome();
  $('loading').remove();
  requestAnimationFrame(loop);
})();
