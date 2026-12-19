/* デカい敵をたおせ！ ステージ：こうじょう（巨大メカ） */
(() => {
  'use strict';
  const { T, V3, clamp, lerp, rnd, G, P, SFX, tone, noise, sweep, ring, burst, flash, shockRing, banner, popup, M, getTex, GLOW, ARENA_R,
    addHit, faceTo, fwd, keepRange, angTo, inShape, makeTele, killTele, teleProgress, hurtPlayer, hitBoss, weakHit, bodyHit, hitFx,
    spawnProj, spawnMissile, spawnIcicle, explodeAt, camera, scene, easy } = DK;

  DK.defineStage('factory', {
  bossKey: 'tank',
  sky: { top: 0x4f5963, hor: 0xa3acb4, fog: [45, 140], hemi: [0xe8eef4, 0x40464e, 0.9], sun: [0xfff4e0, 0.8] },
  ground: { tint: 0xffffff, rep: 20, metal: 0.25 },
  deco({ arena, add, ringProps, inside, mists }) {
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
  },
  // しかけ：ベルトコンベア と クレーンの にもつ
  setup(arena) {
    // ---- ベルトコンベア（2本、ぎゃく向き） ----
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#2b2f33'; c.fillRect(0, 0, 64, 128);
    c.fillStyle = '#3a3f44'; for (let y = 0; y < 128; y += 16) c.fillRect(0, y, 64, 3);
    c.fillStyle = '#d8b02a'; c.beginPath(); c.moveTo(32, 30); c.lineTo(52, 62); c.lineTo(40, 62); c.lineTo(40, 92); c.lineTo(24, 92); c.lineTo(24, 62); c.lineTo(12, 62); c.closePath(); c.fill();
    const beltTex = new T.CanvasTexture(cv); beltTex.wrapS = beltTex.wrapT = T.RepeatWrapping;
    const beltMat = new T.MeshStandardMaterial({ map: beltTex, roughness: 0.6, metalness: 0.3 });
    const SPD = 6.5, W = 6;
    const belts = [];
    [[-17, 1], [17, -1]].forEach(([x, dir]) => {
      const len = 2 * Math.sqrt(ARENA_R * ARENA_R - (Math.abs(x) + W / 2) ** 2) - 2;
      // テクスチャの 矢印は -z むき。+z に ながす ベルトは 板ごと 180度 まわす
      const geo = new T.BoxGeometry(W, 0.3, len);
      const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * len / 6);
      const top = new T.Mesh(geo, beltMat);
      top.position.set(x, 0.15, 0); if (dir > 0) top.rotation.y = Math.PI; top.receiveShadow = true; top.userData.noMerge = true; arena.add(top);
      [-1, 1].forEach((sd) => {
        const rail = new T.Mesh(new T.BoxGeometry(0.4, 0.5, len), M(0xc89a20, { metalness: 0.3 }));
        rail.position.set(x + sd * (W / 2 + 0.2), 0.25, 0); rail.castShadow = true; arena.add(rail);
      });
      belts.push({ x, dir, len });
    });
    // ---- クレーンの にもつ ----
    const crateMat = M(0x9a7a50, { map: getTex('wood', 1) });
    const cableMat = new T.LineBasicMaterial({ color: 0x222222 });
    const drops = [], obstacles = [];
    let nextDrop = 6, told = false;
    function dropCrate() {
      const tgt = P.pos.clone().add(new V3(rnd(-2, 2), 0, rnd(-2, 2)));
      const r = Math.hypot(tgt.x, tgt.z); if (r > ARENA_R - 4) tgt.multiplyScalar((ARENA_R - 4) / r);
      const shape = { type: 'circle', c: tgt.clone(), r: 3.2, h: 4 };
      const tg = makeTele(shape, false);
      const box = new T.Mesh(new T.BoxGeometry(2.6, 2.6, 2.6), crateMat); box.castShadow = true;
      box.position.set(tgt.x, 26, tgt.z); arena.add(box);
      const cg = new T.BufferGeometry().setFromPoints([new V3(0, 1.3, 0), new V3(0, 8, 0)]);
      const cable = new T.Line(cg, cableMat); box.add(cable);
      drops.push({ box, cable, tg, shape, t: 0, wait: easy() ? 2.2 : 1.6, vy: 0, falling: false });
      tone(160, 0.25, 'square', 0.08, 120);
      if (!told) { told = true; banner('うえから にもつが おちてくる！<small>ロボを さそいこむと ダメージ！</small>', 2.4); }
    }
    function land(d) {
      const p = d.box.position;
      killTele(d.tg);
      d.box.remove(d.cable); d.cable.geometry.dispose();
      SFX.boom(); G.shake = Math.max(G.shake, 0.5);
      shockRing(new V3(p.x, 0.1, p.z), 4, 0xd8c8a0);
      burst(new V3(p.x, 0.6, p.z), 0x9a7a50, 18, 9, 0.4, 0.7);
      if (inShape(d.shape, P.pos)) hurtPlayer(14, p, 14);
      const b = DK.boss;
      if (b && !b.dead && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < b.def.radius + 2.2) {
        hitBoss(bodyHit(b), 90, new V3(p.x, 3, p.z), 'crate');
        popup(new V3(p.x, 6, p.z), 'にもつ ヒット！', 'combo');
        breakCrate({ x: p.x, z: p.z, mesh: d.box });
        return;
      }
      p.y = 1.3;
      obstacles.push({ x: p.x, z: p.z, r: 1.6, h: 2.6, mesh: d.box, life: 7 });
    }
    function breakCrate(o) {
      burst(new V3(o.x, 1.3, o.z), 0x9a7a50, 14, 7, 0.35, 0.6);
      arena.remove(o.mesh);
      o.dead = true;
    }
    return {
      obstacles,
      drop: dropCrate,
      update(dt) {
        beltTex.offset.y -= SPD * dt / 6;
        // のっていると ながされる（ロボも）
        const onBelt = (x, z, pad) => belts.find((bt) => Math.abs(x - bt.x) < W / 2 + pad && Math.abs(z) < bt.len / 2);
        if (P.pos.y < 0.4) { const bt = onBelt(P.pos.x, P.pos.z, 0); if (bt) P.push.set(0, 0, bt.dir * SPD); }
        const b = DK.boss;
        if (b && !b.dead && G.mode === 'play') { const bt = onBelt(b.pos.x, b.pos.z, -1); if (bt) b.pos.z += bt.dir * SPD * 0.5 * dt; }
        // にもつ
        if (G.mode === 'play') { nextDrop -= dt; if (nextDrop <= 0) { nextDrop = (b && b.rage ? 6 : 8) + rnd(0, 3); dropCrate(); } }
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.t += dt;
          if (!d.falling) {
            teleProgress(d.tg, Math.min(1, d.t / d.wait));
            d.box.position.y = 26 + Math.sin(d.t * 9) * 0.15;
            d.box.rotation.y = Math.sin(d.t * 3) * 0.2;
            if (d.t >= d.wait) { d.falling = true; sweep(0.4, 0.2, 2000, 400, 1); }
          } else {
            d.vy += 60 * dt; d.box.position.y -= d.vy * dt;
            if (d.box.position.y <= 1.3) { land(d); drops.splice(i, 1); }
          }
        }
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i];
          o.life -= dt;
          const hitByBoss = b && !b.dead && Math.hypot(b.pos.x - o.x, b.pos.z - o.z) < b.def.radius + 1.2;
          if (o.life <= 0 || hitByBoss) { breakCrate(o); obstacles.splice(i, 1); }
        }
      },
    };
  },
  boss: {
    name: '巨大メカ', nameHtml: '<ruby>巨大<rt>きょだい</rt></ruby>メカ', appear: '<ruby>巨大<rt>きょだい</rt></ruby>メカ', hp: 1400, radius: 4.6, height: 10, theme: 'factory', par: 120, armor: 0.85,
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
  });
})();
