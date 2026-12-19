/* デカい敵をたおせ！ BGM
 * ・3曲（5つの部分）から ランダムに えらぶ
 * ・曲の とちゅうから はじめる ことが ある
 * ・曲が おわる前に、拍（はく）を そろえて つぎの ところへ ふんわり つなぐ（つなぎ目が わからない）
 * 音源は すべて テンポ 120。S（ループの はじめ）E（つなぐ 場所）X（かさねる 長さ）は 曲を しらべて きめた 数字。
 */
(() => {
  'use strict';
  const TRACKS = {
    iron: { file: 'bgm/iron.mp3', S: 21.98, E: 45.973, X: 4, starts: [1.984, 9.982, 17.981, 25.979] },
    king: { file: 'bgm/king.mp3', S: 14.13, E: 46.132, X: 4, starts: [0.133, 8.131, 16.13, 24.128] },
    heartA: { file: 'bgm/heartA.mp3', S: 16.1, E: 48.088, X: 4, starts: [0.105, 8.103, 16.102, 24.1, 32.098] },
    heartB: { file: 'bgm/heartB.mp3', S: 7.99, E: 39.987, X: 4, starts: [1.993, 9.992, 17.99, 25.988] },
    heartC: { file: 'bgm/heartC.mp3', S: 7.99, E: 47.996, X: 4, starts: [1.995, 9.994, 17.992, 25.99, 33.989] },
  };
  // 曲ごとの グループ（同じ曲が つづけて えらばれにくい ように）
  const GROUPS = [['iron'], ['king'], ['heartA', 'heartB', 'heartC']];
  const BASE = 0.62;
  // ゲームの 状態ごとの 音量
  const VOL = { intro: 1, play: 1, paused: 0.18, down: 0.3, cont: 0.22 };

  const curve = (up) => { const n = 128, a = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / (n - 1) * Math.PI / 2; a[i] = up ? Math.sin(t) : Math.cos(t); } return a; };
  const UP = curve(true), DOWN = curve(false);

  // ---- 1つぶんの 音（ふんわり 入って、ふんわり きえる） ----
  function voice(ctx, out, buf, when, offset, fade) {
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = 0;
    try { g.gain.setValueCurveAtTime(UP, when, fade); } catch (_) { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(1, when + fade); }
    src.connect(g); g.connect(out);
    src.start(when, offset);
    src.onended = () => { try { g.disconnect(); } catch (_) { /* なし */ } };
    return { src, g };
  }
  function fadeOut(ctx, v, when, dur) {
    try { v.g.gain.setValueCurveAtTime(DOWN, when, dur); } catch (_) { v.g.gain.setValueAtTime(1, when); v.g.gain.linearRampToValueAtTime(0, when + dur); }
    try { v.src.stop(when + dur + 0.1); } catch (_) { /* なし */ }
  }
  // テスト用：オフライン（録音）で、はじめから おわりまで 予約する
  function scheduleAll(ctx, out, buf, T, offset, seconds) {
    const t0 = 0.05;
    let v = voice(ctx, out, buf, t0, offset, 1.0), tE = t0 + (T.E - offset);
    while (tE < seconds) {
      const nv = voice(ctx, out, buf, tE, T.S, T.X); fadeOut(ctx, v, tE, T.X);
      v = nv; tE += T.E - T.S;
    }
  }

  window.makeBGM = function (env) {
    // env: { ctx(): AudioContext|null, G, ver }
    const G = env.G;
    let sess = null, loading = false, token = 0, failUntil = 0, master = null, lastVol = -1, lastGroup = -1;

    function pick() {
      let gi;
      do { gi = Math.floor(Math.random() * GROUPS.length); } while (gi === lastGroup && GROUPS.length > 1);
      lastGroup = gi;
      const g = GROUPS[gi];
      return g[Math.floor(Math.random() * g.length)];
    }
    function pickStart(T) {
      // 4わりは はじめから、のこりは 曲の とちゅうから
      if (Math.random() < 0.4) return T.starts[0];
      return T.starts[1 + Math.floor(Math.random() * (T.starts.length - 1))];
    }
    function decode(ctx, ab) {
      return new Promise((res, rej) => {
        const p = ctx.decodeAudioData(ab, res, rej);
        if (p && p.catch) p.catch(rej);
      });
    }
    function ensureMaster(ctx) {
      if (!master || master.context !== ctx) { master = ctx.createGain(); master.gain.value = BASE; master.connect(ctx.destination); lastVol = -1; }
      return master;
    }
    function startLoad() {
      const ctx = env.ctx(); if (!ctx) return;
      const my = ++token; loading = true;
      const id = pick(), T = TRACKS[id];
      fetch(T.file + '?v=' + (env.ver || 1))
        .then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
        .then((ab) => decode(ctx, ab))
        .then((buf) => {
          if (my !== token) return;          // まにあわなかった（もう ふつうの 画面に もどった）
          loading = false;
          begin(ctx, id, T, buf, pickStart(T));
        })
        .catch((e) => { if (my === token) loading = false; failUntil = performance.now() + 20000; if (window.console) console.warn('BGM', e); });
    }
    function begin(ctx, id, T, buf, offset) {
      const out = ctx.createGain(); out.gain.value = 1; out.connect(ensureMaster(ctx));
      const when = ctx.currentTime + 0.08;
      const v = voice(ctx, out, buf, when, offset, 1.2);
      const s = { id, T, buf, ctx, out, v, nextT: when + (T.E - offset), timer: 0, offset, since: when };
      s.timer = setInterval(() => tick(s), 400);
      sess = s;
    }
    // つぎの つなぎ目が 2びょう いないに くるなら 予約する
    function tick(s) {
      if (s.dead) return;
      const ctx = s.ctx;
      if (ctx.currentTime >= s.nextT - 2.0) {
        const tE = Math.max(s.nextT, ctx.currentTime + 0.02);
        const nv = voice(ctx, s.out, s.buf, tE, s.T.S, s.T.X);
        fadeOut(ctx, s.v, tE, s.T.X);
        s.v = nv; s.nextT = tE + (s.T.E - s.T.S);
        s.loops = (s.loops || 0) + 1;
      }
    }
    function stop(fade) {
      token++; loading = false;
      const s = sess; if (!s) return;
      sess = null; s.dead = true; clearInterval(s.timer);
      const ctx = s.ctx, t = ctx.currentTime;
      try { s.out.gain.cancelScheduledValues(t); s.out.gain.setValueAtTime(s.out.gain.value, t); s.out.gain.linearRampToValueAtTime(0, t + Math.max(0.05, fade)); } catch (_) { /* なし */ }
      setTimeout(() => { try { s.out.disconnect(); } catch (_) { /* なし */ } s.buf = null; }, fade * 1000 + 400);
    }
    // ゲームの 状態に あわせて、毎フレーム よぶ
    function sync(mode) {
      const on = G.sound && G.bgm;
      const want = on && VOL[mode] !== undefined;
      if (!want) {
        if (sess) stop(on && mode === 'clear' ? 2.5 : 0.4);
        else if (loading) { token++; loading = false; }
        return;
      }
      if (!sess) { if (!loading && performance.now() > failUntil) startLoad(); return; }
      const v = VOL[mode];
      if (v !== lastVol && master) { lastVol = v; master.gain.setTargetAtTime(BASE * v, sess.ctx.currentTime, 0.12); }
    }
    // ページが かくれたら とめて、もどったら つづける
    document.addEventListener('visibilitychange', () => {
      const ctx = sess && sess.ctx; if (!ctx) return;
      try { if (document.hidden) ctx.suspend(); else ctx.resume(); } catch (_) { /* なし */ }
    });
    return {
      sync, stop,
      info() { return sess ? { id: sess.id, offset: sess.offset, loops: sess.loops || 0, nextIn: +(sess.nextT - sess.ctx.currentTime).toFixed(2), now: +sess.ctx.currentTime.toFixed(2) } : { loading }; },
      // テスト用
      _test: { TRACKS, scheduleAll, begin: (ctx, id, buf, offset) => begin(ctx, id, TRACKS[id], buf, offset) },
    };
  };
})();
