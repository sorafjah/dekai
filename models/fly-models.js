/* ローポリ3Dモデル集 (Three.js r128 グローバル THREE 用)
   Models.dragon() / Models.robot() / Models.tank() が THREE.Group を返す。
   group.userData.update(t) で動かせる。group.userData.view に見やすいカメラ位置が入っている。 */
(function (root) {
  const T = root.THREE;

  const M = (color, o) =>
    new T.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.65, metalness: 0.15 }, o || {}));
  const glow = (color) =>
    new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.3, flatShading: true, roughness: 0.4 });

  function mesh(geo, mat, x, y, z) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    return m;
  }
  const box = (w, h, d, mat, x, y, z) => mesh(new T.BoxGeometry(w, h, d), mat, x, y, z);
  const cone = (r, h, mat, sides) => new T.Mesh(new T.ConeGeometry(r, h, sides || 4), mat);
  // 原点から +z（dir=-1 なら -z）へ伸びる筒。rStart→rEnd で細くなる
  function seg(len, rStart, rEnd, mat, dir, sides) {
    dir = dir || 1;
    const g = dir > 0 ? new T.CylinderGeometry(rEnd, rStart, len, sides || 5) : new T.CylinderGeometry(rStart, rEnd, len, sides || 5);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, (dir * len) / 2);
    return new T.Mesh(g, mat);
  }
  // 点aから点bへ伸びる細い棒
  function bone(a, b, r, mat, sides) {
    const d = new T.Vector3().subVectors(b, a);
    const len = d.length();
    const m = new T.Mesh(new T.CylinderGeometry(r * 0.7, r, len, sides || 4), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize());
    return m;
  }

  /* ================= ドラゴン ================= */
  function makeWing(membM, boneM) {
    const g = new T.Group();
    const v = (x, y, z) => new T.Vector3(x, y, z);
    const S = v(0, 0, 0), E = v(0.75, 0.3, 0.12), W = v(1.45, 0.45, 0.3);
    const T1 = v(4.3, 0.05, -0.35), T2 = v(3.8, -0.15, -1.9), T3 = v(2.5, -0.2, -2.7), R = v(0.25, -0.25, -1.8);
    const tris = [[S, E, R], [E, W, R], [W, T3, R], [W, T2, T3], [W, T1, T2]];
    const arr = [];
    tris.forEach((t) => t.forEach((p) => arr.push(p.x, p.y, p.z)));
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
    geo.computeVertexNormals();
    g.add(new T.Mesh(geo, membM));
    g.add(bone(S, E, 0.11, boneM, 5), bone(E, W, 0.09, boneM, 5));
    [T1, T2, T3].forEach((p) => g.add(bone(W, p, 0.055, boneM)));
    const claw = cone(0.07, 0.3, boneM, 4);
    claw.position.copy(W).add(v(0.0, 0.15, 0.2));
    claw.rotation.x = 0.9;
    g.add(claw);
    return g;
  }

  function dragon() {
    const root = new T.Group();
    const body = M(0x2f9e6b), belly = M(0xe9d38a), dark = M(0x1d5e40), horn = M(0xf0e6c8);
    const memb = M(0xe0623a, { side: T.DoubleSide, roughness: 0.8 });
    const boneM = M(0x1d5e40);
    const eyeM = glow(0xffe14a);

    const fly = new T.Group();
    root.add(fly);

    // 胴
    const torso = seg(2.2, 0.6, 0.78, body, 1, 6);
    torso.position.z = -1.1;
    torso.scale.y = 0.85;
    fly.add(torso);
    fly.add(box(0.7, 0.16, 2.0, belly, 0, -0.52, 0.05));
    for (let i = 0; i < 4; i++) {
      const s = cone(0.1, 0.32, dark, 4);
      s.position.set(0, 0.62, -0.9 + i * 0.55);
      s.rotation.x = -0.35;
      fly.add(s);
    }

    // 首
    const neck = [];
    const nl = [0.8, 0.7, 0.6];
    const nr = [[0.62, 0.45], [0.45, 0.34], [0.34, 0.27]];
    let parent = fly;
    for (let i = 0; i < 3; i++) {
      const g = new T.Group();
      g.position.set(0, i === 0 ? 0.1 : 0, i === 0 ? 1.1 : nl[i - 1]);
      g.rotation.x = -0.22;
      g.add(seg(nl[i], nr[i][0], nr[i][1], body, 1, 5));
      const sp = cone(0.09, 0.26, dark, 4);
      sp.position.set(0, nr[i][0] + 0.06, nl[i] * 0.5);
      sp.rotation.x = -0.3;
      g.add(sp);
      parent.add(g);
      neck.push(g);
      parent = g;
    }

    // 頭
    const head = new T.Group();
    head.position.z = nl[2];
    head.rotation.x = 0.6;
    head.add(box(0.52, 0.42, 0.6, body, 0, 0, 0.22));
    const snout = seg(0.55, 0.26, 0.15, body, 1, 4);
    snout.rotation.z = Math.PI / 4;
    snout.position.set(0, -0.04, 0.5);
    head.add(snout);
    const jaw = new T.Group();
    jaw.position.set(0, -0.2, 0.1);
    jaw.add(box(0.3, 0.08, 0.7, dark, 0, -0.05, 0.4));
    [-1, 1].forEach((s) => {
      const f = cone(0.035, 0.13, horn, 4);
      f.position.set(s * 0.1, 0.03, 0.72);
      jaw.add(f);
    });
    head.add(jaw);
    [-1, 1].forEach((s) => {
      const h1 = cone(0.08, 0.6, horn, 4);
      h1.position.set(s * 0.17, 0.3, -0.04);
      h1.rotation.x = -1.1;
      head.add(h1);
      const h2 = cone(0.06, 0.32, horn, 4);
      h2.position.set(s * 0.32, 0.0, 0.0);
      h2.rotation.z = -s * 1.2;
      head.add(h2);
      const eye = mesh(new T.IcosahedronGeometry(0.07, 0), eyeM, s * 0.27, 0.1, 0.38);
      head.add(eye);
      const fang = cone(0.04, 0.14, horn, 4);
      fang.position.set(s * 0.1, -0.12, 0.85);
      fang.rotation.x = Math.PI;
      head.add(fang);
    });
    parent.add(head);

    // 口の中（開くと光る）と火炎
    const mouthGlow = box(0.2, 0.05, 0.45, glow(0xff5a1a), 0, -0.18, 0.55);
    mouthGlow.visible = false;
    head.add(mouthGlow);
    const fireGrp = new T.Group();
    fireGrp.position.set(0, -0.2, 0.3);
    head.add(fireGrp);
    const fireLight = new T.PointLight(0xff8a30, 0, 7);
    fireLight.position.set(0, 0, 0.5);
    fireGrp.add(fireLight);
    const fireGeo = new T.IcosahedronGeometry(1, 0);
    const parts = [];
    for (let i = 0; i < 48; i++) {
      const mat = new T.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 0, depthWrite: false });
      const m = new T.Mesh(fireGeo, mat);
      m.visible = false;
      fireGrp.add(m);
      parts.push({ m, age: 0, life: 0, alive: false, v: new T.Vector3() });
    }
    let emitAcc = 0, jawOpen = 0, lastT = null;
    function emit() {
      const p = parts.find((q) => !q.alive);
      if (!p) return;
      p.alive = true;
      p.age = 0;
      p.life = 0.5 + Math.random() * 0.3;
      const fr = root.userData.fireRange || 1;
      p.v.set((Math.random() - 0.5) * 1.0 * fr, ((Math.random() - 0.5) * 0.7 - 0.4) * fr, (6 + Math.random() * 2.5) * fr);
      p.m.position.set((Math.random() - 0.5) * 0.08, 0, 0);
      p.m.visible = true;
    }

    // しっぽ
    const tail = [];
    const tr = [0.6, 0.52, 0.44, 0.36, 0.28, 0.2, 0.13, 0.08, 0.04];
    parent = fly;
    for (let i = 0; i < 8; i++) {
      const g = new T.Group();
      g.position.z = i === 0 ? -1.1 : -0.8;
      g.add(seg(0.8, tr[i], tr[i + 1], body, -1, 5));
      const sp = cone(0.06 + tr[i] * 0.15, 0.2 + tr[i] * 0.4, dark, 4);
      sp.position.set(0, tr[i] * 0.85 + 0.05, -0.4);
      sp.rotation.x = -0.4;
      g.add(sp);
      parent.add(g);
      tail.push(g);
      parent = g;
    }
    const tip = cone(0.24, 0.55, dark, 4);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -1.05;
    tail[tail.length - 1].add(tip);
    [-1, 1].forEach((s) => {
      const fin = cone(0.1, 0.4, dark, 3);
      fin.rotation.z = -s * Math.PI / 2;
      fin.position.set(s * 0.2, 0, -0.95);
      tail[tail.length - 1].add(fin);
    });

    // 翼
    const wings = [];
    [1, -1].forEach((s) => {
      const pv = new T.Group();
      pv.position.set(s * 0.5, 0.5, 0.6);
      const inner = makeWing(memb, boneM);
      inner.scale.x = s;
      pv.add(inner);
      fly.add(pv);
      wings.push({ pv, s });
    });

    // 脚（たたんだ姿勢）
    [[1, 0.55, 0.6], [-1, 0.55, 0.6], [1, -0.65, 0.9], [-1, -0.65, 0.9]].forEach(([s, z, rx]) => {
      const l = new T.Group();
      l.position.set(s * 0.45, -0.4, z);
      l.rotation.x = rx;
      l.add(mesh(new T.CylinderGeometry(0.12, 0.18, 0.5, 5), body, 0, -0.25, 0));
      const shin = new T.Group();
      shin.position.y = -0.5;
      shin.rotation.x = -1.1;
      shin.add(mesh(new T.CylinderGeometry(0.07, 0.12, 0.45, 5), body, 0, -0.22, 0));
      for (let k = -1; k <= 1; k++) {
        const c = cone(0.035, 0.18, horn, 4);
        c.position.set(k * 0.06, -0.52, 0.04);
        c.rotation.x = Math.PI - 0.3;
        shin.add(c);
      }
      l.add(shin);
      fly.add(l);
    });

    root.userData.view = { dist: 17, target: [0, 0.2, -1.5], title: 'ドラゴン', groundY: -2.2, dir: [-0.9, 0.22, 0.35] };
    root.userData.update = (t) => {
      const w = t * 3.2;
      const f = Math.sin(w);
      wings.forEach(({ pv, s }) => {
        pv.rotation.z = s * (f * 0.6 + 0.05);
        pv.rotation.y = s * -f * 0.1;
        pv.rotation.x = -0.1 + Math.cos(w) * 0.06;
      });
      fly.position.y = -Math.cos(w) * 0.14;
      fly.rotation.x = Math.sin(w) * 0.025 - 0.04;
      tail.forEach((g, i) => {
        g.rotation.y = Math.sin(t * 2 - i * 0.6) * 0.17;
        g.rotation.x = Math.sin(w - i * 0.5 + 1) * 0.05;
      });
      const calm = 1 - Math.min(1, jawOpen) * 0.9;
      neck.forEach((g, i) => {
        g.rotation.y = Math.sin(t * 1.2 - i * 0.5) * 0.09 * calm;
      });
      head.rotation.y = Math.sin(t * 0.9) * 0.15 * calm;

      // 火を噴く：userData.fire が true/false ならそれに従う。null なら5秒ごとに自動
      const dt = lastT === null ? 0 : Math.min(0.05, Math.max(0, t - lastT));
      lastT = t;
      let breathing, openTarget;
      if (typeof root.userData.fire === 'boolean') {
        breathing = root.userData.fire;
        openTarget = breathing ? 1 : 0;
      } else {
        const c = t % 5;
        openTarget = c > 1.0 && c < 3.4 ? 1 : 0;
        breathing = c > 1.35 && c < 3.1;
      }
      jawOpen += (openTarget - jawOpen) * Math.min(1, dt * 10);
      jaw.rotation.x = 0.03 + jawOpen * 0.62;
      head.rotation.x = 0.6 - jawOpen * 0.12;
      mouthGlow.visible = jawOpen > 0.3;
      if (breathing) {
        emitAcc += dt * 55;
        while (emitAcc >= 1) { emit(); emitAcc -= 1; }
        fireLight.intensity = 2.4 + Math.random() * 1.0;
      } else {
        fireLight.intensity *= 0.85;
      }
      parts.forEach((p) => {
        if (!p.alive) return;
        p.age += dt;
        const k = p.age / p.life;
        if (k >= 1) { p.alive = false; p.m.visible = false; return; }
        p.v.y += 0.9 * dt;
        p.m.position.addScaledVector(p.v, dt);
        p.m.scale.setScalar((0.08 + k * 0.6) * Math.sqrt(root.userData.fireRange || 1));
        p.m.rotation.x += dt * 4;
        p.m.rotation.z += dt * 3;
        p.m.material.color.setHSL(0.15 - k * 0.13, 1, 0.62 - k * 0.3);
        p.m.material.opacity = (1 - k) * 0.9;
      });
    };
    root.userData.fire = null;
    return root;
  }

  /* ================= キャタピラ（共通） =================
     履帯の板が車体のまわりを回る。update(dist) の dist は進んだ距離。前進は +z */
  function makeTracks(o) {
    const g = new T.Group();
    const L = o.L, r = o.r, R = r + 0.03, P = 4 * L + 2 * Math.PI * R;
    const shape = new T.Shape();
    shape.moveTo(-L, 0);
    shape.lineTo(L, 0);
    shape.absarc(L, r, r, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-L, 2 * r);
    shape.absarc(-L, r, r, Math.PI / 2, (3 * Math.PI) / 2, false);
    const bandGeo = new T.ExtrudeGeometry(shape, { depth: o.w, bevelEnabled: false, curveSegments: 5 });
    bandGeo.translate(0, 0, -o.w / 2);
    bandGeo.rotateY(-Math.PI / 2);
    const N = Math.round(P / 0.2);
    const linkGeo = new T.BoxGeometry(o.w + 0.06, 0.07, 0.12);
    const links = [], wheels = [];
    function place(m, s) {
      s = ((s % P) + P) % P;
      let z, y, dz, dy;
      if (s < 2 * L) { z = -L + s; y = r + R; dz = 1; dy = 0; }
      else if ((s -= 2 * L) < Math.PI * R) { const a = Math.PI / 2 - s / R; z = L + R * Math.cos(a); y = r + R * Math.sin(a); dz = Math.sin(a); dy = -Math.cos(a); }
      else if ((s -= Math.PI * R) < 2 * L) { z = L - s; y = r - R; dz = -1; dy = 0; }
      else { s -= 2 * L; const a = -Math.PI / 2 - s / R; z = -L + R * Math.cos(a); y = r + R * Math.sin(a); dz = Math.sin(a); dy = -Math.cos(a); }
      m.position.y = y;
      m.position.z = z;
      m.rotation.x = Math.atan2(-dy, dz);
    }
    [1, -1].forEach((side) => {
      const band = new T.Mesh(bandGeo, o.band);
      band.position.x = side * o.x;
      g.add(band);
      for (let i = 0; i < N; i++) {
        const m = new T.Mesh(linkGeo, o.link);
        m.position.x = side * o.x;
        m.userData.s0 = (i * P) / N;
        g.add(m);
        links.push(m);
      }
      o.wheelZ.forEach((z, k) => {
        const wr = k === 0 || k === o.wheelZ.length - 1 ? r * 0.85 : r * 0.68;
        const w = new T.Group();
        w.position.set(side * o.wheelX, r, z);
        const cg = new T.CylinderGeometry(wr, wr, 0.08, 8);
        cg.rotateZ(Math.PI / 2);
        w.add(new T.Mesh(cg, o.wheel));
        for (let b = 0; b < 4; b++) {
          const a = (b / 4) * Math.PI * 2;
          w.add(box(0.1, 0.07, 0.07, o.bolt, side * 0.05, Math.cos(a) * wr * 0.55, Math.sin(a) * wr * 0.55));
        }
        w.userData.r = wr;
        g.add(w);
        wheels.push(w);
      });
    });
    function update(dist) {
      links.forEach((m) => place(m, m.userData.s0 + dist));
      wheels.forEach((w) => (w.rotation.x = dist / R));
    }
    update(0);
    return { group: g, update };
  }

  /* ================= タンク型ロボ（下：キャタピラ／上：人型／手：マニピュレーター） ================= */
  function makeArm(side, mats) {
    const sh = new T.Group();
    // 肩アクチュエーター
    const act = new T.CylinderGeometry(0.2, 0.2, 0.3, 8);
    act.rotateZ(Math.PI / 2);
    sh.add(new T.Mesh(act, mats.yellow));
    const cap = new T.CylinderGeometry(0.1, 0.1, 0.32, 6);
    cap.rotateZ(Math.PI / 2);
    sh.add(mesh(cap, mats.dark, side * 0.04, 0, 0));
    // 上腕
    sh.add(box(0.2, 0.62, 0.24, mats.gray, 0, -0.36, 0));
    sh.add(box(0.22, 0.08, 0.26, mats.yellow, 0, -0.2, 0));
    sh.add(bone(new T.Vector3(0, -0.1, 0.17), new T.Vector3(0, -0.6, 0.17), 0.045, mats.chrome, 6));
    sh.add(box(0.06, 0.1, 0.08, mats.dark, 0, -0.1, 0.17));
    // ひじ
    const el = new T.Group();
    el.position.y = -0.7;
    const ej = new T.CylinderGeometry(0.13, 0.13, 0.26, 8);
    ej.rotateZ(Math.PI / 2);
    el.add(new T.Mesh(ej, mats.dark));
    el.add(box(0.18, 0.5, 0.2, mats.yellow, 0, -0.3, 0));
    el.add(box(0.2, 0.06, 0.22, mats.dark, 0, -0.12, 0));
    el.add(bone(new T.Vector3(0, -0.08, -0.15), new T.Vector3(0, -0.48, -0.15), 0.04, mats.chrome, 6));
    el.add(box(0.05, 0.08, 0.07, mats.dark, 0, -0.08, -0.15));
    // 手首（回る）
    const wr = new T.Group();
    wr.position.y = -0.58;
    wr.add(mesh(new T.CylinderGeometry(0.11, 0.11, 0.08, 8), mats.dark, 0, 0, 0));
    wr.add(mesh(new T.CylinderGeometry(0.14, 0.11, 0.14, 6), mats.gray, 0, -0.11, 0));
    wr.add(mesh(new T.CylinderGeometry(0.05, 0.05, 0.03, 6), mats.lamp, 0, -0.19, 0));
    // 3本指
    const fingers = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const base = new T.Group();
      base.position.set(Math.cos(a) * 0.1, -0.18, Math.sin(a) * 0.1);
      base.rotation.y = -a;
      const hinge = new T.Group();
      hinge.add(box(0.07, 0.22, 0.07, mats.gray, 0, -0.11, 0));
      const kn = new T.Group();
      kn.position.y = -0.22;
      const kj = new T.CylinderGeometry(0.045, 0.045, 0.09, 6);
      kj.rotateX(Math.PI / 2);
      kn.add(new T.Mesh(kj, mats.dark));
      kn.add(box(0.06, 0.18, 0.06, mats.yellow, 0, -0.09, 0));
      const tip = cone(0.04, 0.1, mats.dark, 4);
      tip.position.y = -0.23;
      tip.rotation.x = Math.PI;
      kn.add(tip);
      hinge.add(kn);
      base.add(hinge);
      wr.add(base);
      fingers.push({ hinge, kn });
    }
    el.add(wr);
    sh.add(el);
    return { sh, el, wr, fingers, side };
  }

  function mech() {
    const g = new T.Group();
    const mats = {
      yellow: M(0xf2b31a, { roughness: 0.55 }),
      gray: M(0x6b737e, { metalness: 0.35, roughness: 0.55 }),
      dark: M(0x2f343b, { metalness: 0.4, roughness: 0.6 }),
      chrome: M(0xd9dee5, { metalness: 0.85, roughness: 0.25 }),
      lamp: glow(0xff8c1a),
    };
    const lens = glow(0x3be8ff);
    const black = M(0x1b1d21);

    // 下半身：キャタピラ
    const tracks = makeTracks({
      L: 1.0, r: 0.36, w: 0.42, x: 0.72, wheelX: 0.96, wheelZ: [-1.0, -0.5, 0, 0.5, 1.0],
      band: M(0x24272b, { roughness: 0.9 }), link: M(0x4b5058, { metalness: 0.4, roughness: 0.6 }),
      wheel: M(0x8a8f96, { metalness: 0.5, roughness: 0.5 }), bolt: mats.dark,
    });
    g.add(tracks.group);
    g.add(box(1.0, 0.42, 2.2, mats.gray, 0, 0.52, 0));
    g.add(box(1.0, 0.1, 2.0, mats.dark, 0, 0.78, 0));
    const nose = box(1.0, 0.3, 0.4, mats.yellow, 0, 0.5, 1.15);
    nose.rotation.x = -0.5;
    g.add(nose);
    for (let i = 0; i < 5; i++) {
      const st = box(0.12, 0.31, 0.05, black, -0.4 + i * 0.2, 0.5, 1.37);
      st.rotation.set(-0.5, 0, 0.6);
      g.add(st);
    }
    [-1, 1].forEach((s) => {
      g.add(box(1.5 * 0.33, 0.05, 2.3, mats.yellow, s * 0.82, 0.78, 0));
      g.add(box(0.14, 0.09, 0.05, mats.lamp, s * 0.35, 0.62, 1.12 + 0.1));
    });

    // 上半身（腰から回る）
    const upper = new T.Group();
    upper.position.y = 0.83;
    g.add(upper);
    upper.add(mesh(new T.CylinderGeometry(0.42, 0.48, 0.16, 8), mats.dark, 0, 0.08, 0));
    upper.add(mesh(new T.CylinderGeometry(0.3, 0.38, 0.3, 8), mats.gray, 0, 0.3, 0));
    // 胴
    const ts = new T.Shape();
    ts.moveTo(-0.45, 0);
    ts.lineTo(0.45, 0);
    ts.lineTo(0.6, 0.35);
    ts.lineTo(0.55, 0.75);
    ts.lineTo(0.3, 0.88);
    ts.lineTo(-0.3, 0.88);
    ts.lineTo(-0.55, 0.75);
    ts.lineTo(-0.6, 0.35);
    ts.closePath();
    const tg = new T.ExtrudeGeometry(ts, { depth: 0.72, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
    tg.translate(0, 0, -0.36);
    const torso = new T.Mesh(tg, mats.yellow);
    torso.position.y = 0.42;
    upper.add(torso);
    // 胸の窓・パネル
    const win = box(0.62, 0.3, 0.06, M(0x1c3d52, { emissive: 0x0e3a55, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.2 }), 0, 1.02, 0.41);
    win.rotation.x = -0.15;
    upper.add(win);
    upper.add(box(0.7, 0.06, 0.06, mats.dark, 0, 0.84, 0.41));
    upper.add(box(0.5, 0.2, 0.06, mats.gray, 0, 0.62, 0.41));
    for (let i = 0; i < 3; i++) upper.add(box(0.4, 0.025, 0.07, mats.dark, 0, 0.56 + i * 0.06, 0.42));
    // 背中：エンジンと排気管
    upper.add(box(0.8, 0.6, 0.3, mats.gray, 0, 0.85, -0.5));
    [-1, 1].forEach((s) => {
      upper.add(mesh(new T.CylinderGeometry(0.07, 0.08, 0.7, 6), mats.dark, s * 0.25, 1.35, -0.55));
      upper.add(mesh(new T.CylinderGeometry(0.09, 0.07, 0.06, 6), mats.chrome, s * 0.25, 1.71, -0.55));
    });
    // 頭：センサーユニット
    const head = new T.Group();
    head.position.y = 1.4;
    head.add(mesh(new T.CylinderGeometry(0.1, 0.12, 0.14, 6), mats.dark, 0, -0.04, 0));
    head.add(box(0.5, 0.26, 0.36, mats.gray, 0, 0.13, 0.02));
    head.add(box(0.52, 0.05, 0.38, mats.yellow, 0, 0.27, 0.02));
    [[-0.13, 0.13, 0.075], [0.12, 0.15, 0.05]].forEach(([x, y, rr]) => {
      const lg = new T.CylinderGeometry(rr + 0.025, rr + 0.025, 0.06, 8);
      lg.rotateX(Math.PI / 2);
      head.add(mesh(lg, mats.dark, x, y, 0.21));
      const lg2 = new T.CylinderGeometry(rr, rr, 0.02, 8);
      lg2.rotateX(Math.PI / 2);
      head.add(mesh(lg2, lens, x, y, 0.245));
    });
    const beacon = new T.Group();
    beacon.position.set(-0.16, 0.33, -0.08);
    beacon.add(mesh(new T.CylinderGeometry(0.06, 0.07, 0.1, 6), mats.lamp, 0, 0, 0));
    head.add(beacon);
    head.add(box(0.015, 0.55, 0.015, mats.dark, 0.18, 0.55, -0.12));
    upper.add(head);

    // 腕
    const arms = [1, -1].map((s) => {
      const a = makeArm(s, mats);
      a.sh.position.set(s * 0.72, 1.15, 0);
      upper.add(a.sh);
      return a;
    });

    g.userData.view = { dist: 8.5, target: [0, 1.1, 0], title: 'タンク型ロボ' };
    g.userData.groundSpeed = 0.9;
    g.userData.update = (t) => {
      tracks.update(t * 0.9);
      upper.rotation.y = Math.sin(t * 0.5) * 0.45;
      upper.position.y = 0.83 + Math.sin(t * 20) * 0.004;
      head.rotation.y = Math.sin(t * 0.9 + 1) * 0.35;
      beacon.rotation.y = t * 6;
      beacon.children[0].material.emissiveIntensity = 0.6 + (Math.sin(t * 8) > 0 ? 1 : 0);
      arms.forEach((a) => {
        const p = t * 1.1 + (a.side > 0 ? 0 : Math.PI);
        const reach = (Math.sin(p) + 1) / 2;
        a.sh.rotation.x = -0.3 - reach * 0.75;
        a.sh.rotation.z = a.side * 0.16;
        a.el.rotation.x = -1.15 + reach * 0.7;
        a.wr.rotation.y = Math.sin(p * 0.5) * 1.2;
        const open = -0.12 + 0.75 * Math.max(0, Math.cos(p));
        a.fingers.forEach((f) => {
          f.hinge.rotation.z = open;
          f.kn.rotation.z = -0.35 - (0.6 - Math.max(0, open)) * 0.5;
        });
      });
    };
    return g;
  }

  /* ================= ザリガニ ================= */
  function crayfish() {
    const g = new T.Group();
    const red = M(0xd2402a, { roughness: 0.45, metalness: 0.1 });
    const redD = M(0x8e2418, { roughness: 0.5 });
    const shell = M(0xf07a3a, { roughness: 0.45 });
    const black = M(0x111111, { roughness: 0.2, metalness: 0.4 });

    const body = new T.Group();
    body.position.y = 0.5;
    g.add(body);
    const cara = seg(1.35, 0.4, 0.28, red, 1, 7);
    cara.position.z = -0.5;
    cara.scale.y = 0.8;
    body.add(cara);
    body.add(box(0.06, 0.05, 1.1, redD, 0, 0.33, 0.1));
    [-1, 1].forEach((s) => {
      const groove = box(0.04, 0.04, 0.7, redD, s * 0.2, 0.26, 0.2);
      groove.rotation.y = -s * 0.15;
      body.add(groove);
    });
    const rost = cone(0.09, 0.4, red, 4);
    rost.rotation.x = Math.PI / 2;
    rost.position.set(0, 0.08, 1.02);
    body.add(rost);
    [-1, 1].forEach((s) => {
      body.add(bone(new T.Vector3(s * 0.08, 0.1, 0.8), new T.Vector3(s * 0.22, 0.26, 0.92), 0.045, red, 5));
      body.add(mesh(new T.IcosahedronGeometry(0.075, 0), black, s * 0.23, 0.28, 0.93));
    });
    // 触角
    const ants = [];
    [-1, 1].forEach((s) => {
      const a = new T.Group();
      a.position.set(s * 0.12, 0.02, 0.9);
      a.add(bone(new T.Vector3(0, 0, 0), new T.Vector3(s * 0.5, 0.25, 0.9), 0.035, redD, 4));
      const a2 = new T.Group();
      a2.position.set(s * 0.5, 0.25, 0.9);
      a2.add(bone(new T.Vector3(0, 0, 0), new T.Vector3(s * 0.9, 0.35, 1.3), 0.022, redD, 4));
      a.add(a2);
      body.add(a);
      const sa = new T.Group();
      sa.position.set(s * 0.05, 0.0, 0.95);
      sa.add(bone(new T.Vector3(0, 0, 0), new T.Vector3(s * 0.12, 0.2, 0.55), 0.02, redD, 4));
      body.add(sa);
      ants.push({ a, a2, sa });
    });
    // しっぽ
    const tail = [];
    const tr = [0.36, 0.33, 0.3, 0.27, 0.23, 0.19];
    let par = body;
    for (let i = 0; i < 5; i++) {
      const sg = new T.Group();
      sg.position.z = i === 0 ? -0.5 : -0.34;
      const m = seg(0.36, tr[i], tr[i + 1], red, -1, 7);
      m.scale.y = 0.72;
      sg.add(m);
      sg.add(box(tr[i] * 2.05, 0.05, 0.06, redD, 0, tr[i] * 0.55, -0.02));
      [-1, 1].forEach((s) => {
        const pl = box(0.06, 0.16, 0.26, red, s * tr[i] * 0.95, -0.08, -0.18);
        pl.rotation.z = s * 0.25;
        sg.add(pl);
      });
      par.add(sg);
      tail.push(sg);
      par = sg;
    }
    const fan = new T.Group();
    fan.position.z = -0.34;
    fan.add(box(0.22, 0.05, 0.45, shell, 0, 0, -0.22));
    [-1, 1].forEach((s) => {
      [0.35, 0.75].forEach((ang) => {
        const u = new T.Group();
        u.rotation.y = s * ang;
        u.add(box(0.2, 0.05, 0.45, shell, 0, 0, -0.22));
        fan.add(u);
      });
    });
    par.add(fan);
    // 大きなはさみ
    const claws = [];
    [-1, 1].forEach((s) => {
      const arm = new T.Group();
      arm.position.set(s * 0.32, -0.05, 0.6);
      arm.add(seg(0.75, 0.14, 0.13, red, 1, 6));
      const j = new T.Group();
      j.position.z = 0.75;
      j.add(mesh(new T.IcosahedronGeometry(0.17, 0), redD, 0, 0, 0));
      j.add(seg(0.55, 0.15, 0.2, red, 1, 6));
      for (let k = 0; k < 2; k++) {
        const sp = cone(0.04, 0.12, shell, 4);
        sp.position.set(-s * 0.1, 0.12, 0.15 + k * 0.2);
        j.add(sp);
      }
      const chela = new T.Group();
      chela.position.z = 0.55;
      chela.scale.setScalar(1.75);
      const palm = seg(0.6, 0.17, 0.2, red, 1, 7);
      palm.scale.y = 0.65;
      chela.add(palm);
      for (let k = 0; k < 4; k++) {
        const b = cone(0.035, 0.09, shell, 4);
        b.position.set(-s * 0.06 + k * 0.03 * s, 0.13, 0.08 + k * 0.13);
        chela.add(b);
      }
      const fixedF = seg(0.7, 0.1, 0.02, redD, 1, 5);
      fixedF.position.set(-s * 0.07, 0, 0.58);
      fixedF.scale.y = 0.7;
      fixedF.rotation.y = s * 0.08;
      chela.add(fixedF);
      for (let k = 0; k < 4; k++) {
        const tth = cone(0.02, 0.06, shell, 3);
        tth.rotation.z = s * Math.PI / 2;
        tth.position.set(-s * 0.03, 0, 0.7 + k * 0.12);
        chela.add(tth);
      }
      const mov = new T.Group();
      mov.position.set(s * 0.09, 0, 0.55);
      const mf = seg(0.72, 0.1, 0.02, red, 1, 5);
      mf.scale.y = 0.7;
      mf.rotation.y = -s * 0.08;
      mov.add(mf);
      chela.add(mov);
      j.add(chela);
      arm.add(j);
      body.add(arm);
      claws.push({ arm, j, mov, s });
    });
    // あし（地面につく）
    const legs = [];
    [-1, 1].forEach((s) => {
      for (let i = 0; i < 4; i++) {
        const lg = new T.Group();
        lg.position.set(s * 0.25, -0.15, 0.45 - i * 0.25);
        lg.add(bone(new T.Vector3(0, 0, 0), new T.Vector3(s * 0.5, 0.14, 0.02 - i * 0.04), 0.035, redD, 4));
        lg.add(bone(new T.Vector3(s * 0.5, 0.14, 0.02 - i * 0.04), new T.Vector3(s * 0.88, -0.35, 0.08 - i * 0.12), 0.03, redD, 4));
        body.add(lg);
        legs.push({ lg, i, s });
      }
    });

    g.userData.parts = { body, cara, claws, tail, fan, legs };   // ゲームで動かす・当たり判定に使う
    g.userData.view = { dist: 8, target: [0, 0.7, 0.5], title: 'ザリガニ' };
    g.userData.update = (t) => {
      body.rotation.x = Math.sin(t * 1.3) * 0.03 - 0.04;
      body.position.y = 0.5 + Math.sin(t * 2.6) * 0.015;
      tail.forEach((sg, i) => (sg.rotation.x = -0.1 + Math.sin(t * 1.6 - i * 0.5) * 0.08));
      fan.rotation.x = -0.15 + Math.sin(t * 1.6 - 3) * 0.15;
      ants.forEach(({ a, a2, sa }, i) => {
        a.rotation.y = Math.sin(t * 1.1 + i * 2) * 0.25;
        a.rotation.x = Math.sin(t * 0.9 + i) * 0.12;
        a2.rotation.y = Math.sin(t * 1.7 + i) * 0.3;
        sa.rotation.x = Math.sin(t * 5 + i) * 0.15;
      });
      claws.forEach(({ arm, j, mov, s }, i) => {
        const p = t * 1.1 + i * 1.9;
        const up = (Math.sin(p) + 1) / 2;
        arm.rotation.x = -0.15 - up * 0.35;
        arm.rotation.y = s * (1.05 + Math.sin(p * 0.7) * 0.1);
        j.rotation.x = -0.2 - up * 0.3;
        j.rotation.y = -s * (0.75 + Math.sin(p) * 0.12);
        mov.rotation.y = s * (Math.sin(p * 2.3) > 0.55 ? 0.02 : 0.5);
      });
      legs.forEach(({ lg, i, s }) => (lg.rotation.y = Math.sin(t * 2 + i * 1.3 + (s > 0 ? 0 : Math.PI)) * 0.06));
    };
    return g;
  }

  /* ================= パワーショベル ================= */
  function beam(a, b, w, hgt, mat) {
    const d = new T.Vector3().subVectors(b, a);
    const m = new T.Mesh(new T.BoxGeometry(w, hgt, d.length()), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), d.normalize());
    return m;
  }
  function piston(parent, rBarrel, rRod, mBarrel, mRod) {
    const gb = new T.CylinderGeometry(rBarrel, rBarrel, 1, 7);
    gb.translate(0, 0.5, 0);
    const gr = new T.CylinderGeometry(rRod, rRod, 1, 7);
    gr.translate(0, 0.5, 0);
    const barrel = new T.Mesh(gb, mBarrel), rod = new T.Mesh(gr, mRod);
    parent.add(barrel, rod);
    const Yv = new T.Vector3(0, 1, 0), d = new T.Vector3();
    return (a, b) => {
      d.subVectors(b, a);
      const L = d.length();
      d.normalize();
      barrel.position.copy(a);
      barrel.quaternion.setFromUnitVectors(Yv, d);
      barrel.scale.y = L * 0.62;
      rod.position.copy(b);
      rod.quaternion.setFromUnitVectors(Yv, d.clone().negate());
      rod.scale.y = L * 0.55;
    };
  }

  function excavator() {
    const g = new T.Group();
    const orange = M(0xf28c28, { roughness: 0.5 });
    const dark = M(0x2f343b, { metalness: 0.4, roughness: 0.6 });
    const gray = M(0x5b636e, { metalness: 0.4, roughness: 0.55 });
    const chrome = M(0xd9dee5, { metalness: 0.85, roughness: 0.25 });
    const glass = M(0x1c3d52, { emissive: 0x0b2c40, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.15 });
    const lamp = glow(0xfff2a0);
    const dirtM = M(0x6b4a2b, { roughness: 1 });

    // 足まわり
    const tracks = makeTracks({
      L: 1.3, r: 0.36, w: 0.55, x: 0.85, wheelX: 1.15, wheelZ: [-1.3, -0.65, 0, 0.65, 1.3],
      band: M(0x24272b, { roughness: 0.9 }), link: M(0x4a4f55, { metalness: 0.4, roughness: 0.6 }),
      wheel: dark, bolt: gray,
    });
    g.add(tracks.group);
    g.add(box(1.2, 0.36, 2.2, dark, 0, 0.42, 0));
    g.add(mesh(new T.CylinderGeometry(0.6, 0.65, 0.2, 10), gray, 0, 0.7, 0));
    [-1, 1].forEach((s) => g.add(box(0.12, 0.12, 2.7, orange, s * 0.85, 0.78, 0)));

    // 上部（旋回）
    const upper = new T.Group();
    upper.position.y = 0.8;
    g.add(upper);
    upper.add(box(1.95, 0.14, 2.5, dark, 0, 0.07, -0.15));
    // 運転席（左前）
    const cab = new T.Group();
    cab.position.set(0.52, 0.14, 0.35);
    cab.add(box(0.82, 1.15, 0.95, orange, 0, 0.58, 0));
    const fw = box(0.7, 0.85, 0.05, glass, 0, 0.62, 0.48);
    fw.rotation.x = -0.08;
    cab.add(fw);
    cab.add(box(0.05, 0.7, 0.75, glass, 0.42, 0.66, 0.0));
    cab.add(box(0.05, 0.7, 0.75, glass, -0.42, 0.66, 0.0));
    cab.add(box(0.9, 0.08, 1.02, dark, 0, 1.19, 0));
    cab.add(box(0.12, 0.08, 0.06, lamp, 0.3, 1.1, 0.5));
    cab.add(box(0.12, 0.08, 0.06, lamp, -0.3, 1.1, 0.5));
    upper.add(cab);
    // エンジン・カウンターウェイト
    upper.add(box(1.85, 0.72, 1.05, orange, 0, 0.5, -0.8));
    upper.add(box(1.92, 0.7, 0.42, dark, 0, 0.48, -1.45));
    upper.add(box(1.7, 0.06, 0.95, dark, 0, 0.88, -0.8));
    for (let i = 0; i < 4; i++) upper.add(box(0.5, 0.03, 0.05, gray, -0.5, 0.92, -0.55 - i * 0.14));
    upper.add(mesh(new T.CylinderGeometry(0.06, 0.07, 0.5, 6), dark, -0.65, 1.1, -0.95));
    upper.add(box(0.75, 0.55, 0.8, orange, -0.55, 0.42, 0.3));
    upper.add(box(0.02, 0.02, 0.9, gray, -0.9, 0.85, 0.3));
    upper.add(box(0.02, 0.25, 0.02, gray, -0.9, 0.75, 0.7));
    upper.add(box(0.02, 0.25, 0.02, gray, -0.9, 0.75, -0.1));
    upper.add(box(0.35, 0.3, 0.3, dark, -0.12, 0.3, 0.92));

    // ブーム
    const boom = new T.Group();
    boom.position.set(-0.12, 0.45, 1.0);
    upper.add(boom);
    const B1 = new T.Vector3(0, 1.35, 1.35), B2 = new T.Vector3(0, 0.95, 3.0);
    boom.add(beam(new T.Vector3(0, 0, 0), B1, 0.32, 0.4, orange));
    boom.add(beam(B1, B2, 0.3, 0.34, orange));
    boom.add(mesh(new T.IcosahedronGeometry(0.22, 0), orange, B1.x, B1.y, B1.z));
    const bj = new T.CylinderGeometry(0.13, 0.13, 0.42, 8);
    bj.rotateZ(Math.PI / 2);
    boom.add(new T.Mesh(bj, dark));
    // アーム
    const arm = new T.Group();
    arm.position.copy(B2);
    boom.add(arm);
    const A_TIP = new T.Vector3(0, -1.9, 0.35), A_TOP = new T.Vector3(0, 0.45, -0.32);
    arm.add(beam(A_TOP, A_TIP, 0.24, 0.3, orange));
    arm.add(new T.Mesh(bj, dark));
    // バケット
    const bucket = new T.Group();
    bucket.position.copy(A_TIP);
    arm.add(bucket);
    const bp = [[-0.15, 0.12], [0.3, 0.08], [0.52, -0.4], [0.36, -0.82], [-0.12, -0.95]];
    const sh = new T.Shape();
    bp.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
    sh.closePath();
    const sideGeo = new T.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false });
    sideGeo.rotateY(-Math.PI / 2);
    [-1, 1].forEach((s) => {
      const sp = new T.Mesh(sideGeo, dark);
      sp.position.x = s * 0.33 + 0.03;
      bucket.add(sp);
    });
    for (let i = 1; i < bp.length - 1; i++) {
      const a = new T.Vector3(0, bp[i][1], bp[i][0]), b = new T.Vector3(0, bp[i + 1][1], bp[i + 1][0]);
      bucket.add(beam(a, b, 0.7, 0.06, dark));
    }
    for (let k = 0; k < 5; k++) {
      const tooth = cone(0.05, 0.2, gray, 4);
      tooth.position.set(-0.28 + k * 0.14, -0.98, -0.2);
      tooth.rotation.x = -Math.PI / 2 - 0.35;
      bucket.add(tooth);
    }
    bucket.add(new T.Mesh(bj, gray));
    const dirt = mesh(new T.IcosahedronGeometry(0.34, 0), dirtM, 0, -0.45, 0.12);
    dirt.scale.set(1.5, 0.9, 1.1);
    bucket.add(dirt);
    // 落ちる土
    const clods = [];
    for (let i = 0; i < 8; i++) {
      const c = mesh(new T.IcosahedronGeometry(0.1 + (i % 3) * 0.04, 0), dirtM);
      c.visible = false;
      g.add(c);
      clods.push({ c, v: new T.Vector3(), on: false });
    }
    // 土の山
    const pile = mesh(new T.ConeGeometry(0.9, 0.5, 7), dirtM, 3.3, 0.25, 1.6);
    g.add(pile);

    // シリンダー
    const pBoomL = piston(upper, 0.08, 0.045, dark, chrome);
    const pBoomR = piston(upper, 0.08, 0.045, dark, chrome);
    const pArm = piston(upper, 0.08, 0.045, dark, chrome);
    const pBucket = piston(upper, 0.07, 0.04, dark, chrome);
    const tmp = new T.Vector3();
    const P = (obj, x, y, z) => upper.worldToLocal(obj.localToWorld(new T.Vector3(x, y, z)));

    const KEYS = [
      [0.0, 0, -0.15, -0.2, 0.2],
      [1.5, 0, 0.28, -0.75, -0.45],
      [3.0, 0, 0.38, 0.35, 0.95],
      [4.2, 1.0, -0.35, 0.1, 1.0],
      [5.2, 1.0, -0.3, -0.55, -0.7],
      [6.6, 0, -0.15, -0.2, 0.2],
    ];
    const CYC = 6.6;
    function pose(t) {
      t = t % CYC;
      let k = 0;
      while (k < KEYS.length - 2 && t > KEYS[k + 1][0]) k++;
      const a = KEYS[k], b = KEYS[k + 1];
      let f = (t - a[0]) / (b[0] - a[0]);
      f = f * f * (3 - 2 * f);
      return [1, 2, 3, 4].map((i) => a[i] + (b[i] - a[i]) * f);
    }
    let lastT = null, dumped = false;

    {
      const [sw, bm, am, bk] = pose(5.0);
      upper.rotation.y = sw; boom.rotation.x = bm; arm.rotation.x = am; bucket.rotation.x = bk;
      g.updateMatrixWorld(true);
      const at = g.worldToLocal(bucket.localToWorld(new T.Vector3(0, -0.4, 0)));
      pile.position.set(at.x, 0.25, at.z);
    }
    g.userData.parts = { bucket, pile };
    g.userData.view = { dist: 11, target: [0.6, 1.4, 1.2], title: 'パワーショベル' };
    g.userData.update = (t) => {
      const dt = lastT === null ? 0 : Math.min(0.05, Math.max(0, t - lastT));
      lastT = t;
      const [sw, bm, am, bk] = pose(t);
      upper.rotation.y = sw;
      boom.rotation.x = bm;
      arm.rotation.x = am;
      bucket.rotation.x = bk;
      const c = t % CYC;
      dirt.visible = c > 2.7 && c < 4.9;
      g.updateMatrixWorld(true);
      pBoomL(P(upper, -0.32, 0.3, 1.45), P(boom, -0.2, 0.75, 0.95));
      pBoomR(P(upper, 0.08, 0.3, 1.45), P(boom, 0.2, 0.75, 0.95));
      pArm(P(boom, 0, 1.62, 1.3), P(arm, 0, A_TOP.y, A_TOP.z));
      pBucket(P(arm, 0, 0.1, 0.2), P(bucket, 0, 0.22, 0.28));
      // 土を落とす
      if (c > 4.6 && c < 5.0 && !dumped) {
        dumped = true;
        const at = bucket.localToWorld(new T.Vector3(0, -0.4, 0));
        g.worldToLocal(at);
        clods.forEach((cl, i) => {
          cl.on = true;
          cl.c.visible = true;
          cl.c.position.copy(at).add(new T.Vector3((i % 3 - 1) * 0.15, 0, ((i >> 1) % 3 - 1) * 0.15));
          cl.v.set((Math.random() - 0.5) * 0.8, -0.5, (Math.random() - 0.5) * 0.8);
        });
      }
      if (c < 1) dumped = false;
      clods.forEach((cl) => {
        if (!cl.on) return;
        cl.v.y -= 9.8 * dt;
        cl.c.position.addScaledVector(cl.v, dt);
        if (cl.c.position.y < 0.1) { cl.on = false; cl.c.visible = false; }
      });
    };
    return g;
  }

  root.Models = { dragon, mech, crayfish, excavator };
})(typeof window !== 'undefined' ? window : globalThis);
