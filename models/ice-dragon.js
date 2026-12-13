/* こおりのドラゴン（Three.js r128 グローバル THREE 用）  2026-12-13 イラスト版
   Models.iceDragon() で THREE.Group を返す。
   ・青いローポリ（モザイクのような面）の体、白っぽいおなか、光る水色の目
   ・頭・せなか・しっぽに氷のクリスタルのトゲ、大きなコウモリ型の翼
   ・こおりのブレス：氷のかけらと冷気をはき、先に大きな氷のかたまりができて飛んでいき、くだける
   ・頭が +z、翼をひろげた幅 約11、全長 約10

   使い方：
     const d = Models.iceDragon(); scene.add(d);
     毎フレーム d.userData.update(経過秒);
     d.userData.fire = null;   // null：6秒ごとに自動でブレス／true：はき続ける／false：はかない
     d.userData.fireRange = 1; // ブレスの届く長さ（倍率）
     d.userData.flap = 1;      // はばたきの速さ（倍率）
     d.userData.parts.boulder  // 氷のかたまり（d.userData.boulderActive が true のとき当たり判定に使える）
     d.userData.parts.mouth    // 口の先
*/
(function (root) {
  const T = root.THREE;
  const Models = root.Models || (root.Models = {});

  // ---------- モザイク（面ごとに少し色を変える）----------
  const tmpC = new T.Color(), tmpN = new T.Vector3(), va = new T.Vector3(), vb = new T.Vector3(), vc = new T.Vector3();
  function fac(geo, hex, o) {
    o = o || {};
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const pal = Array.isArray(hex) ? hex : [hex];
    for (let i = 0; i < pos.count; i += 3) {
      va.fromBufferAttribute(pos, i); vb.fromBufferAttribute(pos, i + 1); vc.fromBufferAttribute(pos, i + 2);
      tmpN.subVectors(vb, va).cross(vc.clone().sub(va)).normalize();   // 面の外向き
      let base = pal[(Math.random() * pal.length) | 0];
      if (o.belly !== undefined && tmpN.y < -0.35) base = o.belly;    // 下向きの面はおなか色
      tmpC.setHex(base);
      tmpC.offsetHSL((Math.random() - 0.5) * (o.hue || 0.03), 0, (Math.random() - 0.5) * (o.jit === undefined ? 0.12 : o.jit));
      for (let k = 0; k < 3; k++) col.set([tmpC.r, tmpC.g, tmpC.b], (i + k) * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  // 三角形を細かく割ってモザイクを細かくする
  function subdivTris(tris, n) {
    for (let k = 0; k < n; k++) {
      const out = [];
      tris.forEach(([a, b, c]) => {
        const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
        out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
      });
      tris = out;
    }
    return tris;
  }

  function iceDragon() {
    const BLUE = [0x2b54c9, 0x3462d6, 0x2446ad, 0x3a6fe0, 0x2c5cc0];
    const DARK = [0x1f3a96, 0x24429f, 0x1a3388];
    const BELLY = 0xb2cde0;
    const ICE = [0xc8eeff, 0xa8e2fa, 0xe4f8ff, 0x8fd3f2];
    const MEMB = [0x5ccbea, 0x47b3e6, 0x7fd8f0, 0x3f95da, 0x6cc0ee, 0x8fe0f4];

    const bodyM = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.08 });
    const membM = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0.05, side: T.DoubleSide });
    const iceM = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.2, metalness: 0.1, emissive: 0x2a8cc0, emissiveIntensity: 0.35 });
    const eyeM = new T.MeshBasicMaterial({ color: 0x8ff4ff });
    const mouthM = new T.MeshBasicMaterial({ color: 0x9fe8ff });

    const mk = (geo, mat, x, y, z, p) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (p) p.add(m); return m; };
    const grp = (x, y, z, p) => { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (p) p.add(g); return g; };
    // z方向にのびる回転体（[半径, z] の列）
    function lathe(prof, sides, pal, o) {
      const g = new T.LatheGeometry(prof.map(([r, z]) => new T.Vector2(Math.max(0.001, r), z)), sides || 7);
      g.rotateX(Math.PI / 2);
      g.rotateZ(Math.PI / (sides || 7));
      if (o && o.sy) g.scale(1, o.sy, 1);
      if (o && o.sx) g.scale(o.sx, 1, 1);
      return fac(g, pal, Object.assign({ belly: undefined }, o || {}));
    }
    // 氷のトゲ（根元が原点、+y方向にのびる）
    function crystal(r, len, p, x, y, z, rx, ry, rz) {
      const g = new T.ConeGeometry(r, len, 5);
      g.translate(0, len / 2, 0);
      const m = mk(fac(g, ICE, { jit: 0.1 }), iceM, x, y, z, p);
      m.rotation.set(rx || 0, ry || 0, rz || 0);
      return m;
    }
    function bone(a, b, r, p) {
      const d = new T.Vector3().subVectors(b, a);
      const m = mk(fac(new T.CylinderGeometry(r * 0.65, r, d.length(), 5), DARK), bodyM, 0, 0, 0, p);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      return m;
    }

    // 2つに折れ曲がるツノ（根元が太く、先が後ろにそる）
    const hornM = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.15, metalness: 0.15, emissive: 0x55c8f5, emissiveIntensity: 0.55 });
    function hornCurve(p, x, y, z, rx, ry, rz, r, l1, l2, bend) {
      const HORN = [0xe8fbff, 0xcdf1ff, 0xf4fdff, 0xb8e8fb];
      const g1 = new T.ConeGeometry(r, l1, 6); g1.translate(0, l1 / 2, 0);
      const m1 = mk(fac(g1, HORN, { jit: 0.08 }), hornM, x, y, z, p);
      m1.rotation.set(rx, ry, rz);
      const g2 = new T.ConeGeometry(r * 0.62, l2, 6); g2.translate(0, l2 / 2, 0);
      const m2 = mk(fac(g2, HORN, { jit: 0.08 }), hornM, 0, l1 * 0.96, 0, m1);
      m2.rotation.set(bend, 0, 0);
      const ring = mk(fac(new T.CylinderGeometry(r * 1.25, r * 1.4, 0.1, 6), DARK), bodyM, 0, 0.04, 0, m1);   // 根元の台座
      return m1;
    }

    const root = new T.Group();
    const fly = grp(0, 0, 0, root);

    // ---------- 胴 ----------
    const torsoGeo = new T.LatheGeometry([[0.01, -1.55], [0.42, -1.35], [0.6, -0.7], [0.72, 0.0], [0.68, 0.7], [0.52, 1.2], [0.01, 1.4]].map(([r, z]) => new T.Vector2(r, z)), 8);
    torsoGeo.rotateX(Math.PI / 2);
    torsoGeo.scale(1.08, 1.0, 1);
    const torso = mk(fac(torsoGeo, BLUE, { belly: BELLY }), bodyM, 0, 0, 0, fly);
    for (let i = 0; i < 6; i++) {                                                   // せなかのトゲ
      const z = 1.0 - i * 0.45, h = 0.75 - Math.abs(z) * 0.12;
      crystal(0.1 + (i < 3 ? 0.03 : 0), 0.45 + (i < 3 ? 0.15 : 0), fly, 0, h * 0.88, z, -0.55);
      if (i % 2 === 0) [-1, 1].forEach((s) => crystal(0.06, 0.26, fly, s * 0.3, h * 0.72, z - 0.2, -0.6, 0, -s * 0.5));
    }

    // ---------- 首 ----------
    const neck = [];
    const NL = [0.62, 0.58, 0.54, 0.5], NR = [0.62, 0.56, 0.5, 0.44, 0.4], NX = [-0.45, -0.25, 0.25, 0.4];
    let parent = fly;
    for (let i = 0; i < 4; i++) {
      const g = grp(0, i === 0 ? 0.2 : 0, i === 0 ? 1.1 : NL[i - 1], parent);
      g.rotation.x = NX[i];
      const seg = mk(lathe([[NR[i], -0.1], [NR[i] * 1.02, NL[i] * 0.5], [NR[i + 1], NL[i] + 0.08]], 7, BLUE, { belly: BELLY }), bodyM, 0, 0, 0, g);
        crystal(0.09, 0.42 - i * 0.04, g, 0, NR[i] * 0.85, NL[i] * 0.45, -0.7);
      [-1, 1].forEach((s) => crystal(0.05, 0.22, g, s * NR[i] * 0.6, NR[i] * 0.6, NL[i] * 0.3, -0.8, 0, -s * 0.6));
      neck.push(g);
      parent = g;
    }

    // ---------- 頭 ----------
    const head = grp(0, 0, NL[3], parent);
    head.rotation.x = 0.35;
    head.scale.setScalar(1.45);
    const skull = mk(lathe([[0.02, -0.38], [0.3, -0.28], [0.37, 0.0], [0.32, 0.3], [0.23, 0.6], [0.15, 0.86], [0.03, 0.97]], 6, BLUE, { belly: BELLY, sy: 0.78 }), bodyM, 0, 0.04, 0, head);
    [-1, 1].forEach((s) => {
      const brow = mk(fac(new T.BoxGeometry(0.14, 0.08, 0.34), DARK), bodyM, s * 0.2, 0.2, 0.22, head);   // まゆ
      brow.rotation.set(0.15, s * 0.25, s * -0.35);
      mk(new T.IcosahedronGeometry(0.065, 0), eyeM, s * 0.25, 0.12, 0.26, head);                      // 光る目
      hornCurve(head, s * 0.15, 0.2, -0.1, -0.95, 0, -s * 0.2, 0.13, 0.85, 0.75, -0.55);   // 大きいツノ（うしろにそる）
      hornCurve(head, s * 0.28, 0.1, -0.16, -1.2, 0, -s * 0.75, 0.09, 0.55, 0.5, -0.5);      // 2本目（外がわ）
      crystal(0.045, 0.42, head, s * 0.33, -0.08, -0.15, -1.5, 0, -s * 1.0);                           // ほおのトゲ
      crystal(0.04, 0.3, head, s * 0.3, 0.05, 0.12, -1.2, 0, -s * 0.9);
    });
    for (let i = 0; i < 3; i++) crystal(0.05, 0.3 - i * 0.05, head, 0, 0.28 - i * 0.02, 0.15 - i * 0.2, -0.9);   // とさか
    // 上の歯
    for (let i = 0; i < 5; i++) [-1, 1].forEach((s) => {
      const z = 0.25 + i * 0.13;
      const th = mk(fac(new T.ConeGeometry(0.03, i === 1 ? 0.16 : 0.1, 4), [0xf4fbff, 0xdff3ff], { jit: 0.05 }), bodyM, s * (0.17 - i * 0.022), -0.16, z, head);
      th.rotation.x = Math.PI;
    });
    const mouthIn = mk(new T.BoxGeometry(0.2, 0.06, 0.6), mouthM, 0, -0.17, 0.45, head);                // 口の中（光る）
    mouthIn.visible = false;
    // 下あご
    const jaw = grp(0, -0.12, -0.12, head);
    const jawM = mk(lathe([[0.02, 0.0], [0.24, 0.12], [0.2, 0.5], [0.12, 0.88], [0.02, 0.96]], 6, BLUE, { belly: BELLY, sy: 0.45 }), bodyM, 0, -0.06, 0, jaw);
    for (let i = 0; i < 5; i++) [-1, 1].forEach((s) => {
      mk(fac(new T.ConeGeometry(0.028, i === 0 ? 0.14 : 0.09, 4), [0xf4fbff, 0xdff3ff], { jit: 0.05 }), bodyM, s * (0.15 - i * 0.022), 0.03, 0.3 + i * 0.12, jaw);
    });
    const mouth = grp(0, -0.1, 0.12, head);                                        // ブレスの出口：のどの奥
    const throat = mk(new T.IcosahedronGeometry(0.17, 1), new T.MeshBasicMaterial({ color: 0xaaf0ff, transparent: true, opacity: 0.9 }), 0, -0.08, 0.14, head);   // のどの光
    throat.visible = false;

    // ---------- しっぽ ----------
    const tail = [];
    const TR = [0.5, 0.44, 0.38, 0.32, 0.26, 0.21, 0.16, 0.12, 0.08, 0.05, 0.03];
    parent = fly;
    for (let i = 0; i < 10; i++) {
      const g = grp(0, i === 0 ? 0.05 : 0, i === 0 ? -1.3 : -0.72, parent);
      g.rotation.x = i < 4 ? -0.04 : 0.05;
      const sg = mk(lathe([[TR[i], 0.08], [TR[i + 1], -0.8]], 6, BLUE, { belly: BELLY }), bodyM, 0, 0, 0, g);
        crystal(0.04 + TR[i] * 0.16, 0.18 + TR[i] * 0.6, g, 0, TR[i] * 0.85, -0.35, -2.2);
      if (i > 5) [-1, 1].forEach((s) => crystal(0.035, 0.25, g, s * TR[i] * 0.8, 0.02, -0.3, -2.3, 0, s * 0.9));
      tail.push(g);
      parent = g;
    }
    const tipG = grp(0, 0, -0.75, tail[9]);                                        // しっぽの先のクリスタル
    crystal(0.11, 0.7, tipG, 0, 0, 0, -Math.PI / 2);
    [-1, 1].forEach((s) => {
      crystal(0.08, 0.5, tipG, s * 0.05, 0.02, 0.05, -Math.PI / 2 + 0.2, 0, s * 0.7);
      crystal(0.06, 0.4, tipG, 0, 0.05 * s, 0.1, -Math.PI / 2 + s * 0.55);
    });

    // ---------- 翼 ----------
    function makeWing() {
      const g = new T.Group();
      const v = (x, y, z) => new T.Vector3(x, y, z);
      const S = v(0, 0, 0), E = v(1.05, 0.45, 0.2), W = v(2.1, 0.7, 0.45);
      const TIPS = [v(5.6, 0.35, -0.1), v(5.1, -0.05, -1.5), v(4.1, -0.25, -2.6), v(2.7, -0.3, -3.1)];
      const R = v(0.35, -0.2, -2.0);
      let tris = [[S, E, R], [E, W, R], [W, TIPS[3], R]];
      for (let i = 0; i < 3; i++) {                                                 // 指のあいだは内側にくぼむ
        const a = TIPS[i], b = TIPS[i + 1];
        const m = a.clone().lerp(b, 0.5).lerp(W, 0.2);
        tris.push([W, a, m], [W, m, b]);
      }
      const mR = TIPS[3].clone().lerp(R, 0.5).lerp(W, 0.15);
      tris = tris.filter((t) => !(t[1] === TIPS[3] && t[2] === R));
      tris.push([W, TIPS[3], mR], [W, mR, R]);
      tris = subdivTris(tris, 2);
      const arr = [];
      tris.forEach((t) => t.forEach((p) => arr.push(p.x, p.y, p.z)));
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
      g.add(new T.Mesh(fac(geo, MEMB, { jit: 0.14, hue: 0.04 }), membM));
      bone(S, E, 0.13, g); bone(E, W, 0.11, g);
      TIPS.forEach((p, i) => {
        bone(W, p, 0.07 - i * 0.008, g);
        const c = crystal(0.05, 0.3, g, p.x, p.y, p.z);
        c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), p.clone().sub(W).normalize());
      });
      const thumb = crystal(0.07, 0.4, g, W.x, W.y + 0.05, W.z);                   // 親指のツメ
      thumb.rotation.set(-0.6, 0, -0.5);
      crystal(0.06, 0.35, g, E.x * 0.5, E.y * 0.5 + 0.1, E.z * 0.5, -0.4, 0, -0.3);
      return g;
    }
    const wings = [];
    [1, -1].forEach((s) => {
      const pv = grp(s * 0.5, 0.45, 0.55, fly);
      const w = makeWing();
      w.scale.x = s;
      pv.add(w);
      wings.push({ pv, s });
    });

    // ---------- 脚（太い筋肉のももと、大きなツメの足）----------
    const legs = [];
    [[1, 0.85, true], [-1, 0.85, true], [1, -0.95, false], [-1, -0.95, false]].forEach(([s, z, front]) => {
      const k = front ? 1 : 1.22;                                                   // うしろ足のほうが太い
      const hip = grp(s * 0.5, -0.35, z, fly);
      mk(fac(new T.IcosahedronGeometry(0.34 * k, 0), BLUE), bodyM, 0, 0.02, 0, hip);          // 付け根のもりあがり
      const th = mk(lathe([[0.2 * k, -0.08], [0.33 * k, 0.12], [0.3 * k, 0.34], [0.17 * k, 0.6]], 7, BLUE), bodyM, 0, 0, 0, hip);
      th.rotation.x = Math.PI / 2;
      crystal(0.07, 0.34, hip, s * 0.18 * k, 0.12, -0.1, -2.0, 0, s * 0.9);                   // ももの氷
      const knee = grp(0, -0.6, 0, hip);
      mk(fac(new T.IcosahedronGeometry(0.2 * k, 0), DARK), bodyM, 0, 0, 0.02, knee);           // ひざ
      crystal(0.06, 0.28, knee, 0, 0.02, -0.14, -2.4);                                       // ひざ・ひじのトゲ
      const sh = mk(lathe([[0.17 * k, -0.04], [0.19 * k, 0.14], [0.11 * k, 0.5]], 7, BLUE), bodyM, 0, 0, 0, knee);
      sh.rotation.x = Math.PI / 2;
      const foot = grp(0, -0.5, 0, knee);
      mk(fac(new T.BoxGeometry(0.34 * k, 0.16, 0.34), BLUE), bodyM, 0, -0.04, 0.07, foot);     // 大きな足
      for (let t = -1; t <= 1; t++) {                                                       // 太いゆび＋氷のツメ
        const toe = grp(t * 0.12 * k, -0.04, 0.2, foot);
        toe.rotation.y = t * 0.3;
        const tg = new T.CylinderGeometry(0.05 * k, 0.07 * k, 0.28, 5); tg.rotateX(Math.PI / 2); tg.translate(0, 0, 0.12);
        mk(fac(tg, BLUE), bodyM, 0, 0, 0, toe);
        const c = crystal(0.055 * k, 0.3, toe, 0, -0.02, 0.28, 1.9, 0, 0);                     // ツメ
      }
      crystal(0.05, 0.24, foot, 0, -0.02, -0.12, -2.4);                                      // かかと
      legs.push({ hip, knee, foot, front, s });
    });

    // ---------- こおりのブレス ----------
    const shardGeo = fac(new T.OctahedronGeometry(1, 0), ICE, { jit: 0.15 });
    shardGeo.scale(0.6, 1, 0.6);
    const mistGeo = new T.IcosahedronGeometry(1, 0);
    const shards = [], mists = [];
    for (let i = 0; i < 90; i++) {
      const m = mk(shardGeo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.2, emissive: 0x58c8f0, emissiveIntensity: 0.5, transparent: true, opacity: 1 }), 0, 0, 0, root);
      m.visible = false;
      shards.push({ m, v: new T.Vector3(), age: 0, life: 0, alive: false, grav: 0, s0: 0.1 });
    }
    for (let i = 0; i < 30; i++) {
      const m = mk(mistGeo, new T.MeshBasicMaterial({ color: 0xe8f7ff, transparent: true, opacity: 0, depthWrite: false }), 0, 0, 0, root);
      m.visible = false;
      mists.push({ m, v: new T.Vector3(), age: 0, life: 0, alive: false });
    }
    const boulder = mk(fac(new T.IcosahedronGeometry(1, 1), ICE, { jit: 0.18 }), new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.15, metalness: 0.1, emissive: 0x3aa8e0, emissiveIntensity: 0.4 }), 0, 0, 0, root);
    boulder.visible = false;
    const iceLight = new T.PointLight(0x9fe8ff, 0, 8);
    root.add(iceLight);

    const mP = new T.Vector3(), mD = new T.Vector3(), qI = new T.Quaternion();
    function mouthFrame() {                                                         // 口の位置と向き（root基準）
      root.updateMatrixWorld(true);
      mouth.getWorldPosition(mP);
      root.worldToLocal(mP);
      mouth.getWorldDirection(mD);
      qI.copy(root.getWorldQuaternion(new T.Quaternion())).invert();
      mD.applyQuaternion(qI).normalize();
    }
    function emitShard(fr) {
      const p = shards.find((q) => !q.alive);
      if (!p) return;
      p.alive = true; p.age = 0; p.life = 0.45 + Math.random() * 0.25; p.grav = 0; p.s0 = 0.06 + Math.random() * 0.08;
      p.m.position.copy(mP);
      p.v.copy(mD).multiplyScalar((7 + Math.random() * 3) * fr).add(new T.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4).multiplyScalar(fr));
      p.m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.m.visible = true;
    }
    function emitMist(fr) {
      const p = mists.find((q) => !q.alive);
      if (!p) return;
      p.alive = true; p.age = 0; p.life = 0.6 + Math.random() * 0.3;
      p.m.position.copy(mP);
      p.v.copy(mD).multiplyScalar((5 + Math.random() * 2) * fr).add(new T.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(fr));
      p.m.visible = true;
    }
    function shatter(at, size) {                                                    // 氷のかたまりがくだける
      for (let i = 0; i < 16; i++) {
        const p = shards.find((q) => !q.alive);
        if (!p) return;
        p.alive = true; p.age = 0; p.life = 0.9 + Math.random() * 0.5; p.grav = 9; p.s0 = (0.12 + Math.random() * 0.15) * size;
        p.m.position.copy(at).add(new T.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(size));
        p.v.set((Math.random() - 0.5) * 5, Math.random() * 3, (Math.random() - 0.5) * 5);
        p.m.visible = true;
      }
    }
    const bState = { mode: 'off', size: 0, v: new T.Vector3(), t: 0 };

    let emitAcc = 0, mistAcc = 0, jawOpen = 0, lastT = null, phase = 0, forced = 0;
    root.userData.fire = null;
    root.userData.fireRange = 1;
    root.userData.flap = 1;
    root.userData.boulderActive = false;
    root.userData.parts = { fly, head, jaw, mouth, boulder, wings, tail, legs, neck };
    root.userData.view = { dist: 19, target: [0, 0.3, -0.8], title: 'こおりのドラゴン', groundY: -3.2, dir: [0.9, 0.22, 0.45] };
    root.userData.actions = [['breath', 'こおりのブレス']];
    root.userData.act = (name) => { if (name === 'breath') forced = 2.2; };

    root.userData.update = (t) => {
      const dt = lastT === null ? 0 : Math.min(1 / 30, Math.max(0, t - lastT));
      lastT = t;
      phase += dt * 2.6 * (root.userData.flap || 1);
      const w = phase, f = Math.sin(w);
      wings.forEach(({ pv, s }) => {
        pv.rotation.z = s * (f * 0.62 + 0.12);
        pv.rotation.y = s * -f * 0.12;
        pv.rotation.x = -0.12 + Math.cos(w) * 0.07;
      });
      fly.position.y = -Math.cos(w) * 0.16;
      fly.rotation.x = Math.sin(w) * 0.03 - 0.06;
      tail.forEach((g, i) => {
        g.rotation.y = Math.sin(t * 1.8 - i * 0.55) * 0.14;
        g.rotation.x = (i < 4 ? -0.04 : 0.06) + Math.sin(w - i * 0.45 + 1) * 0.04;
      });
      legs.forEach((L, i) => {
        const sw = Math.sin(w + i) * 0.06;
        if (L.front) { L.hip.rotation.x = -0.55 + sw; L.knee.rotation.x = 0.7; L.foot.rotation.x = 0.4; }
        else { L.hip.rotation.x = 0.45 + sw; L.knee.rotation.x = -0.5; L.foot.rotation.x = 0.6; }
        L.hip.rotation.z = L.s * 0.12;
      });

      // ブレスするかどうか
      let breathing, openT;
      if (forced > 0) { forced -= dt; openT = 1; breathing = forced < 2.0; }
      else if (typeof root.userData.fire === 'boolean') { breathing = root.userData.fire; openT = breathing ? 1 : 0; }
      else { const c = t % 6; openT = c > 1.2 && c < 3.6 ? 1 : 0; breathing = c > 1.5 && c < 3.4; }
      jawOpen += (openT - jawOpen) * Math.min(1, dt * 10);
      const calm = 1 - Math.min(1, jawOpen) * 0.9;
      neck.forEach((g, i) => { g.rotation.y = Math.sin(t * 1.1 - i * 0.5) * 0.08 * calm; g.rotation.x = NX[i] - jawOpen * 0.06; });
      head.rotation.y = Math.sin(t * 0.8) * 0.14 * calm;
      head.rotation.x = 0.35 - jawOpen * 0.15;
      jaw.rotation.x = 0.04 + jawOpen * 0.6;
      mouthIn.visible = jawOpen > 0.3;
      throat.visible = breathing || jawOpen > 0.5;
      if (throat.visible) throat.scale.setScalar(0.8 + 0.35 * Math.abs(Math.sin(t * 22)) + (breathing ? 0.3 : 0));

      const fr = root.userData.fireRange || 1;
      if (breathing || bState.mode !== 'off') mouthFrame();
      if (breathing) {
        emitAcc += dt * 70; mistAcc += dt * 18;
        while (emitAcc >= 1) { emitShard(fr); emitAcc -= 1; }
        while (mistAcc >= 1) { emitMist(fr); mistAcc -= 1; }
        iceLight.position.copy(mP).addScaledVector(mD, 1.5 * fr);
        iceLight.intensity = 2 + Math.random() * 0.8;
        // ブレスの先で氷のかたまりが大きくなる
        if (bState.mode === 'off') { bState.mode = 'grow'; bState.size = 0.05; }
        if (bState.mode === 'grow') {
          bState.size = Math.min(1.0 * Math.sqrt(fr), bState.size + dt * 0.7);
          boulder.position.copy(mP).addScaledVector(mD, (2.4 + bState.size * 1.3) * fr);
          bState.v.copy(mD);
        }
      } else {
        iceLight.intensity *= 0.85;
        if (bState.mode === 'grow') { bState.mode = 'fly'; bState.t = 0; bState.v.multiplyScalar(9 * fr); }
      }
      if (bState.mode === 'fly') {
        bState.t += dt;
        bState.v.y -= 2 * dt;
        boulder.position.addScaledVector(bState.v, dt);
        if (bState.t > 0.9) { shatter(boulder.position, bState.size); bState.mode = 'off'; }
      }
      boulder.visible = bState.mode !== 'off';
      root.userData.boulderActive = boulder.visible;
      if (boulder.visible) { boulder.scale.setScalar(bState.size); boulder.rotation.x += dt * 1.5; boulder.rotation.y += dt * 2; }

      shards.forEach((p) => {
        if (!p.alive) return;
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { p.alive = false; p.m.visible = false; return; }
        p.v.y -= p.grav * dt;
        p.m.position.addScaledVector(p.v, dt);
        p.m.rotation.x += dt * 5; p.m.rotation.y += dt * 4;
        p.m.scale.setScalar(p.grav ? p.s0 : (p.s0 + k * 0.22) * Math.sqrt(fr));
        p.m.material.opacity = Math.min(1, (1 - k) * 1.6);
      });
      mists.forEach((p) => {
        if (!p.alive) return;
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { p.alive = false; p.m.visible = false; return; }
        p.v.multiplyScalar(Math.pow(0.4, dt));
        p.m.position.addScaledVector(p.v, dt);
        p.m.scale.setScalar((0.15 + k * 0.7) * Math.sqrt(fr));
        p.m.material.opacity = (1 - k) * 0.35;
      });
    };
    root.userData.update(0);
    return root;
  }

  Models.iceDragon = iceDragon;
})(typeof window !== 'undefined' ? window : globalThis);
