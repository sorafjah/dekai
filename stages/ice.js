/* デカい敵をたおせ！ ステージ：氷の谷間（氷のドラゴン） */
(() => {
  'use strict';
  const { T, V3, clamp, lerp, rnd, G, P, SFX, tone, noise, sweep, ring, burst, flash, shockRing, banner, popup, M, getTex, GLOW, ARENA_R,
    addHit, faceTo, fwd, keepRange, angTo, inShape, makeTele, killTele, teleProgress, hurtPlayer, hitBoss, weakHit, bodyHit, hitFx,
    spawnProj, spawnMissile, spawnIcicle, explodeAt, camera, scene, easy } = DK;

  DK.defineStage('ice', {
  bossKey: 'dragon',
  sky: { top: 0x587a9c, hor: 0xbccbd8, fog: [22, 105], hemi: [0xd8e8ff, 0x6a7a8c, 0.8], sun: [0xe8f0ff, 0.75] },
  ground: { tint: 0xd8e2ec, rep: 40, rough: 0.55 },
  deco({ arena, add, ringProps, inside, mists }) {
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
  },
  // しかけ：こおりの はしら（ブレスを ふせぐ たて）と ふぶき
  setup(arena) {
    const pMat = M(0x8fd4f4, { roughness: 0.08, metalness: 0.2, emissive: 0x1a6a98, emissiveIntensity: 0.35, transparent: true, opacity: 0.78, depthWrite: false });
    const crackMat = M(0xdff6ff, { roughness: 0.1, emissive: 0x3a9ad0, emissiveIntensity: 0.3 });
    const pillars = [];
    [0.35, 1.2, 2.75, 3.95, 5.1].forEach((ang, i) => {
      const rr = i % 2 ? 22 : 17;
      const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
      const g = new T.Group();
      const mat = pMat.clone();
      const body = new T.Mesh(new T.CylinderGeometry(1.4, 1.8, 6.5, 6), mat); body.position.y = 3.25; g.add(body);
      const tip = new T.Mesh(new T.ConeGeometry(1.4, 2.2, 6), mat); tip.position.y = 7.6; g.add(tip);
      for (let k = 0; k < 3; k++) { const c = new T.Mesh(new T.OctahedronGeometry(0.55, 0), crackMat); c.scale.y = 2.2; c.position.set(Math.cos(k * 2.1) * 1.5, 0.8, Math.sin(k * 2.1) * 1.5); c.rotation.z = (k - 1) * 0.4; g.add(c); }
      g.position.set(x, 0, z); g.rotation.y = ang;
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.noMerge = true; } });
      arena.add(g);
      pillars.push({ x, z, r: 1.7, h: 8, g, mat, hp: 4, dead: false, regrow: 0, grow: 1 });
    });
    function shatter(p) {
      if (p.dead) return;
      p.dead = true; p.g.visible = false; p.regrow = 15;
      burst(new V3(p.x, 3, p.z), 0xbfeaff, 34, 12, 0.5, 0.9);
      burst(new V3(p.x, 1, p.z), 0xffffff, 16, 6, 0.8, 1, -1, { grow: true });
      ring([1800, 2400, 3100], 0.6, 0.15);
      SFX.boom();
    }
    // はしらが ブレスを さえぎるか（ボス→プレイヤーの 線と はしらの 円）
    function blockerOne(p, from, to) {
      const dx = to.x - from.x, dz = to.z - from.z, L2 = dx * dx + dz * dz;
      const t = ((p.x - from.x) * dx + (p.z - from.z) * dz) / (L2 || 1);
      if (t <= 0 || t >= 1) return false;
      const cx = from.x + dx * t - p.x, cz = from.z + dz * t - p.z;
      return cx * cx + cz * cz < (p.r + 0.6) ** 2;
    }
    function blocker(from, to) { return pillars.find((p) => !p.dead && p.grow >= 0.8 && blockerOne(p, from, to)); }
    function chip(p, n) {
      p.hp -= n;
      burst(new V3(p.x, 3, p.z), 0xdff6ff, 10, 6, 0.3, 0.5);
      popup(new V3(p.x, 6, p.z), 'ガード！', 'combo');
      if (p.hp <= 0) shatter(p);
    }
    function smash(c, r) { pillars.forEach((p) => { if (!p.dead && Math.hypot(p.x - c.x, p.z - c.z) < r + p.r) shatter(p); }); }
    // ふぶき：ときどき まわりが 見えにくくなる
    const fog = scene.fog, F0 = [fog.near, fog.far];
    let blizT = 18, blizK = 0, blizHold = 0, toldP = false;
    return {
      obstacles: pillars, blocker, chip, smash,
      bliz() { blizT = 0; },
      update(dt) {
        const b = DK.boss;
        pillars.forEach((p) => {
          if (p.dead) {
            p.regrow -= dt;
            const clear = Math.hypot(P.pos.x - p.x, P.pos.z - p.z) > 3 && (!b || Math.hypot(b.pos.x - p.x, b.pos.z - p.z) > b.def.radius + 3);
            if (p.regrow <= 0 && clear) { p.dead = false; p.hp = 4; p.grow = 0; p.g.visible = true; }
            return;
          }
          if (p.grow < 1) { p.grow = Math.min(1, p.grow + dt / 1.5); p.g.scale.set(1, Math.max(0.05, p.grow), 1); }
          // カメラと じぶんの あいだに あると うすくする
          const hide = !!blockerOne(p, camera.position, P.pos);
          p.mat.opacity = lerp(p.mat.opacity, hide ? 0.18 : 0.78, 1 - Math.pow(0.001, dt));
          // ドラゴンが ぶつかると くだける（とんでいる ときは のぞく）
          if (b && !b.dead && (b.alt || 0) < 3 && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < b.def.radius + p.r) shatter(p);
        });
        if (G.mode !== 'play') return;
        if (!toldP && G.time > 2) { toldP = true; banner('<ruby>氷<rt>こおり</rt></ruby>の<ruby>柱<rt>はしら</rt></ruby>の うしろなら<small>ブレスを ふせげる！</small>', 2.4); }
        // ふぶき
        if (blizHold > 0) { blizHold -= dt; blizK = Math.min(1, blizK + dt / 1.5); }
        else {
          blizK = Math.max(0, blizK - dt / 2.5);
          blizT -= dt;
          if (blizT <= 0) { blizT = 24 + rnd(0, 6); blizHold = 7; banner('ふぶきが つよくなった！<small>まわりが 見えにくい</small>', 1.8); noise(2.5, 0.15, 300, 1500); }
        }
        fog.near = lerp(F0[0], 4, blizK); fog.far = lerp(F0[1], 45, blizK);
      },
    };
  },
  boss: {
    name: '氷のドラゴン', nameHtml: '<ruby>氷<rt>こおり</rt></ruby>のドラゴン', hp: 1600, radius: 3.8, height: 7, theme: 'ice', par: 140,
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
      // 胴の 表面（せなかの トゲの 先ではなく 胴そのもの）に つける
      const local = new V3(0, 0.6, 0.3);
      const cm = new T.MeshStandardMaterial({ color: 0xbff4ff, emissive: 0x2a9ad0, emissiveIntensity: 0.6, flatShading: true, roughness: 0.1, metalness: 0.2 });
      const crys = new T.Group();
      crys.position.copy(local);
      // 根もとが 太く 体に うまった 円すい（せなかの トゲと 同じ むき）
      // [x, y, z, 根もとの太さ, 長さ, 前後のかたむき, 左右のかたむき]
      [[0, -0.12, 0, 0.3, 1.55, -0.45, 0], [0.24, -0.1, 0.12, 0.12, 0.55, -0.55, -0.5], [-0.24, -0.1, 0.12, 0.12, 0.55, -0.55, 0.5]].forEach(([x, y, z, r, h, rx, rz]) => {
        const g = new T.ConeGeometry(r, h, 5, 1);
        g.translate(0, h / 2, 0);
        const m = new T.Mesh(g, cm);
        m.position.set(x, y, z); m.rotation.set(rx, 0, rz);
        m.castShadow = true;
        crys.add(m);
      });
      pt.fly.add(crys);
      addHit(b, crys, [0, 0.55, -0.25], 0.5, true);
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
      { name: 'こおりのブレス', label: '<ruby>氷<rt>こおり</rt></ruby>のブレス', range: [7, 22], w: 3, tw: 0.9, ta: 1.5, tr: 0.7,
        start(b, a) { a.shape = { type: 'sector', c: b.pos.clone(), ang: b.yaw, half: 0.3, r: 20, h: 6 }; a.tick = 0; },
        onAct(b) { b.model.userData.act('breath'); noise(1.4, 0.2, 2000, 9000); },
        act(b, a, k, dt) {
          a.tick -= dt;
          if (a.tick <= 0 && inShape(a.shape, P.pos)) {
            a.tick = 0.5;
            const wall = DK.gim && DK.gim.blocker(b.pos, P.pos);
            if (wall) DK.gim.chip(wall, 1);   // はしらの うしろなら ふせげる
            else hurtPlayer(7, b.pos, 8);
          }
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
  });
})();
