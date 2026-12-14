/* デカい敵をたおせ！ ステージ：ぬま（きょだいザリガニ） */
(() => {
  'use strict';
  const { T, V3, clamp, lerp, rnd, G, P, SFX, tone, noise, sweep, ring, burst, flash, shockRing, banner, popup, M, getTex, GLOW, ARENA_R,
    addHit, faceTo, fwd, keepRange, angTo, inShape, makeTele, killTele, teleProgress, hurtPlayer, hitBoss, weakHit, bodyHit, hitFx,
    spawnProj, spawnMissile, spawnIcicle, explodeAt, camera, scene, easy } = DK;

  DK.defineStage('swamp', {
  bossKey: 'cray',
  sky: { top: 0x4e6858, hor: 0x9aa98c, fog: [18, 95], hemi: [0xd8e8c8, 0x3a4028, 0.85], sun: [0xfff0c8, 0.7] },
  ground: { tint: 0xffffff, rep: 40 },
  deco({ arena, add, ringProps, inside, mists }) {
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
  },
  // しかけ：ふかい どろ（入ると おそくなる）
  setup(arena) {
    const pools = [];
    const mudTop = new T.MeshStandardMaterial({ color: 0x3b2f20, roughness: 0.25, metalness: 0.15 });
    const mudRim = M(0x52452e);
    [[0.6, 22, 5.5], [2.0, 26, 4.8], [3.3, 19, 5], [4.4, 28, 5.2], [5.5, 21, 4.5]].forEach(([ang, rr, r]) => {
      const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
      const geo = new T.CircleGeometry(r, 18);
      const pos = geo.attributes.position;
      for (let k = 1; k < pos.count; k++) { const f = 0.85 + 0.15 * Math.sin(k * 2.3 + ang * 5); pos.setX(k, pos.getX(k) * f); pos.setY(k, pos.getY(k) * f); }
      const m = new T.Mesh(geo, mudTop); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.09, z); m.receiveShadow = true; arena.add(m);
      const rim = new T.Mesh(new T.TorusGeometry(r * 0.97, 0.35, 4, 18), mudRim); rim.rotation.x = Math.PI / 2; rim.scale.z = 0.35; rim.position.set(x, 0.06, z); arena.add(rim);
      pools.push({ x, z, r: r * 0.9 });
    });
    let told = false;
    return {
      pools,
      update(dt) {
        pools.forEach((p) => { if (Math.random() < 0.03) burst(new V3(p.x + rnd(-p.r, p.r) * 0.6, 0.2, p.z + rnd(-p.r, p.r) * 0.6), 0x6a5a3a, 2, 1, 0.22, 1, -1.5); });
        if (P.pos.y > 0.3) return;
        const inMud = pools.some((p) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < p.r);
        if (!inMud) return;
        P.spdMul = 0.5;
        if (Math.hypot(P.vel.x, P.vel.z) > 2 && Math.random() < 0.3) burst(P.pos.clone().add(new V3(0, 0.2, 0)), 0x4a3f2a, 2, 3, 0.25, 0.5);
        if (!told && G.mode === 'play') { told = true; popup(P.pos.clone().add(new V3(0, 3, 0)), 'どろで おそくなる！', 'hurt'); }
      },
    };
  },
  boss: {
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
      b.model.position.y = b.dig ? -b.dig : Math.max(0, b.jumpY || 0);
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
      // どろに もぐって、プレイヤーの 足もとから とびだす
      { name: 'もぐって とびだし', gap: true, range: [7, 99], w: 3, tw: 2.1, ta: 0.4, tr: 0.8,
        start(b, a) { a.shape = { type: 'circle', c: P.pos.clone(), r: 5.5, h: 4 }; },
        wind(b, a, k, dt) {
          if (k < 0.3) {
            b.dig = (k / 0.3) * 7; b.pose.up = k;
            if (Math.random() < 0.7) burst(b.pos.clone().add(new V3(rnd(-3, 3), 0.3, rnd(-3, 3))), 0x4a3f2a, 3, 5, 0.5, 0.7);
          } else {
            b.dig = 7; b.inv = 0.3; b.alt = -10;   // どろの 中（当たらない）
            if (k < 0.8) { a.shape.c.x = P.pos.x; a.shape.c.z = P.pos.z; if (a.tele) a.tele.position.set(P.pos.x, 0.08, P.pos.z); }
            b.pos.x = lerp(b.pos.x, a.shape.c.x, 1 - Math.pow(0.02, dt)); b.pos.z = lerp(b.pos.z, a.shape.c.z, 1 - Math.pow(0.02, dt));
            if (Math.random() < 0.5) burst(new V3(a.shape.c.x + rnd(-2, 2), 0.2, a.shape.c.z + rnd(-2, 2)), 0x6a5a3a, 2, 2.5, 0.3, 0.6, -2);
          }
        },
        onAct(b, a) {
          b.pos.set(a.shape.c.x, 0, a.shape.c.z); b.alt = 0;
          faceTo(b, P.pos.x, P.pos.z, 99, 1);
          b.pose.up = 0; b.pose.thrust = 1;
          if (inShape(a.shape, P.pos)) hurtPlayer(22, b.pos, 18);
          SFX.boom(); G.shake = 0.7;
          shockRing(b.pos, 6, 0x8a7a50);
          burst(b.pos.clone().add(new V3(0, 0.5, 0)), 0x4a3f2a, 26, 12, 0.6, 0.9);
        },
        act(b, a, k) { b.dig = 7 * (1 - k) * (1 - k); b.jumpY = 0; },
        rec(b, a, k) { b.dig = 0; b.inv = 0; b.pose.thrust = 1 - k; },
        end(b) { b.dig = 0; b.alt = 0; b.inv = 0; } },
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
  });
})();
