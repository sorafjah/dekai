/* ローラーソード戦士（Three.js r128 グローバル THREE 用）  2026-12-13 イメージ画像版
   Models.skater() で THREE.Group を返す。
   ・ガンメタルの重装甲＋オレンジの発光ライン、V字に光るバイザー
   ・インラインスケート（オレンジに光るホイール・火花）で「歩かずに」すべって動く
   ・左肩にバズーカ（左手でグリップを握る）、右手に稲妻をまとう光るソード
   ・背中にバーニア（ダッシュ・ジャンプで炎が出て飛ぶ）
   ・身長 約2.1、足元が y=0、正面は +z

   使い方（プレビュー）：
     const hero = Models.skater(); scene.add(hero);
     毎フレーム hero.userData.update(経過秒);   // 何もしなければ自動デモ

   使い方（ゲーム）：
     hero.userData.mode = 'game';        // 自動デモを止める（位置の移動はゲーム側で）
     hero.userData.input.speed  = 0〜1;  // 前へすべる強さ（キックの動き・火花）
     hero.userData.input.strafe = -1〜1; // 左右に動く向き（体を傾ける。-1が左、+1が右）
     hero.userData.input.air    = true;  // 空中（足をたたむ）
     hero.userData.input.boost  = 0〜1;  // バーニアの炎の強さ
     hero.userData.slash();              // ソードでたたっ斬る
     hero.userData.parts.muzzle          // バズーカの砲口（弾を出す位置に使える）
     hero.userData.parts.swordTip        // ソードの先
*/
(function (root) {
  const T = root.THREE;
  const Models = root.Models || (root.Models = {});

  const M = (color, o) =>
    new T.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.4, metalness: 0.5 }, o || {}));
  // 光るパーツ（ライトの影響を受けず、その色のまま光って見える）
  const glowM = (color) => new T.MeshBasicMaterial({ color });
  // 光るもの（明るい背景でも白飛びしないよう、ふつうの半透明）
  const addM = (color, op) =>
    new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false });

  function mesh(geo, mat, x, y, z, parent) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(m);
    return m;
  }
  const box = (w, h, d, mat, x, y, z, p) => mesh(new T.BoxGeometry(w, h, d), mat, x, y, z, p);
  function tubeZ(r1, r2, len, mat, x, y, z, p, sides) {   // z方向に伸びる筒
    const g = new T.CylinderGeometry(r2, r1, len, sides || 10);
    g.rotateX(Math.PI / 2);
    return mesh(g, mat, x, y, z, p);
  }
  function discX(r, w, mat, x, y, z, p, sides) {          // 横向きの円盤（関節）
    const g = new T.CylinderGeometry(r, r, w, sides || 10);
    g.rotateZ(Math.PI / 2);
    return mesh(g, mat, x, y, z, p);
  }
  const cylY = (r1, r2, len, mat, x, y, z, p, sides) => mesh(new T.CylinderGeometry(r1, r2, len, sides || 8), mat, x, y, z, p);
  const grp = (x, y, z, p) => { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (p) p.add(g); return g; };
  const rot = (m, x, y, z) => { m.rotation.set(x || 0, y || 0, z || 0); return m; };

  function skater() {
    // ---------- 色 ----------
    const C = {
      armor: M(0x858d9a, { metalness: 0.55, roughness: 0.36 }),   // ガンメタル
      plate: M(0x454c58, { metalness: 0.5, roughness: 0.42 }),    // 暗いプレート
      suit: M(0x1c2029, { metalness: 0.15, roughness: 0.8 }),     // インナー
      trim: M(0x9aa3b0, { metalness: 0.7, roughness: 0.3 }),      // ふち
      black: M(0x15171c, { metalness: 0.2, roughness: 0.7 }),
      belt: M(0x2c2925, { metalness: 0.1, roughness: 0.85 }),
      gun: M(0x3a3f44, { metalness: 0.6, roughness: 0.4 }),
      gunOlive: M(0x4a4a3e, { metalness: 0.5, roughness: 0.5 }),
      orange: glowM(0xff6a14, 1.0), blue: glowM(0x6fe6ff, 1.8), visor: glowM(0xe2f8ff, 2.2),
      red: glowM(0xff2a2a, 1.0), wheel: glowM(0xff7a20, 0.9),
    };
    const slit = (w, h, x, y, z, p) => box(w, h, 0.02, C.orange, x, y, z, p);   // オレンジの発光ライン

    const g = new T.Group();
    const rig = grp(0, 0, 0, g);         // 体全体（傾き・デモの移動）
    const hips = grp(0, 1.05, 0, rig);

    // ---------- 腰・ベルト ----------
    box(0.36, 0.17, 0.25, C.suit, 0, 0, 0, hips);
    box(0.42, 0.07, 0.29, C.belt, 0, 0.06, 0, hips);
    box(0.09, 0.08, 0.04, C.trim, 0, 0.06, 0.155, hips);                        // バックル
    [-1, 1].forEach((s) => {
      box(0.1, 0.11, 0.07, C.belt, s * 0.14, 0.0, 0.15, hips);                  // ポーチ
      box(0.1, 0.03, 0.075, C.plate, s * 0.14, 0.05, 0.15, hips);
      rot(box(0.12, 0.22, 0.22, C.armor, s * 0.23, -0.07, 0, hips), 0, 0, s * 0.18);   // 腰アーマー
      slit(0.015, 0.1, s * 0.25, -0.08, 0.115, hips);
    });

    // ---------- 脚（2ボーンIK） ----------
    const L1 = 0.46, L2 = 0.46, ANK = 0.25;
    const legs = [-1, 1].map((s) => {
      const hip = grp(s * 0.12, -0.05, 0, hips);
      hip.rotation.order = 'ZXY';
      discX(0.075, 0.2, C.plate, 0, 0, 0, hip);                                 // 股関節
      cylY(0.09, 0.07, L1, C.suit, 0, -L1 / 2, 0, hip);
      rot(box(0.17, 0.3, 0.17, C.armor, 0, -0.2, 0.03, hip), -0.04, 0, 0);      // もも
      box(0.06, 0.24, 0.18, C.plate, s * 0.08, -0.22, 0.0, hip);
      slit(0.016, 0.1, s * -0.04, -0.28, 0.12, hip);
      const knee = grp(0, -L1, 0, hip);
      discX(0.085, 0.2, C.plate, 0, 0, 0, knee);                                // ひざの丸い関節
      discX(0.05, 0.21, C.trim, 0, 0, 0, knee);
      box(0.13, 0.13, 0.08, C.armor, 0, 0.01, 0.08, knee);                       // ひざ当て
      cylY(0.075, 0.055, L2, C.suit, 0, -L2 / 2, 0, knee);
      rot(box(0.16, 0.34, 0.17, C.armor, 0, -0.25, 0.03, knee), -0.05, 0, 0);    // すね
      box(0.12, 0.2, 0.06, C.plate, 0, -0.3, 0.12, knee);
      slit(0.016, 0.12, s * 0.035, -0.18, 0.125, knee);
      const ankle = grp(0, -L2, 0, knee);
      // インラインスケート
      box(0.16, 0.18, 0.32, C.plate, 0, -0.04, 0.04, ankle);                    // ブーツ
      box(0.17, 0.08, 0.15, C.armor, 0, 0.07, -0.03, ankle);                    // カフ
      [0.0, 0.1].forEach((z) => box(0.17, 0.025, 0.05, C.black, 0, 0.01, z + 0.02, ankle));   // ベルト
      box(0.165, 0.06, 0.1, C.armor, 0, -0.02, 0.17, ankle);                    // つま先
      [-1, 1].forEach((k) => box(0.014, 0.07, 0.48, C.gun, k * 0.03, -0.155, 0.04, ankle));   // フレーム
      const wheels = [];
      for (let i = 0; i < 4; i++) {
        const wz = 0.04 + (i - 1.5) * 0.125;
        const wg = grp(0, -0.19, wz, ankle);
        const tyre = new T.TorusGeometry(0.048, 0.014, 6, 14); tyre.rotateY(Math.PI / 2);
        wg.add(new T.Mesh(tyre, C.wheel));                                     // 光るホイール
        discX(0.04, 0.03, C.black, 0, 0, 0, wg);
        box(0.035, 0.07, 0.014, C.trim, 0, 0, 0, wg);                           // 回っているのが見える模様
        wheels.push(wg);
      }
      return { s, hip, knee, ankle, wheels, push: 0 };
    });

    // ---------- 上半身 ----------
    const torso = grp(0, 0.08, 0, hips);
    cylY(0.17, 0.15, 0.28, C.suit, 0, 0.14, 0, torso, 8);                      // おなか
    for (let r = 0; r < 3; r++) [-1, 1].forEach((s) => box(0.1, 0.065, 0.05, r === 2 ? C.armor : C.plate, s * 0.058, 0.05 + r * 0.08, 0.15, torso));   // 腹のプレート
    box(0.5, 0.3, 0.28, C.suit, 0, 0.43, -0.01, torso);
    [-1, 1].forEach((s) => {
      rot(box(0.27, 0.27, 0.12, C.armor, s * 0.13, 0.44, 0.12, torso), 0.12, s * 0.3, 0);   // むねの装甲
      rot(box(0.27, 0.05, 0.12, C.plate, s * 0.13, 0.3, 0.13, torso), 0.35, s * 0.3, 0);
      rot(slit(0.06, 0.016, s * 0.17, 0.5, 0.19, torso), 0, s * 0.3, 0);
      rot(box(0.16, 0.26, 0.24, C.plate, s * 0.21, 0.42, -0.05, torso), 0, 0, s * -0.1);   // わき
    });
    box(0.06, 0.2, 0.06, C.trim, 0, 0.42, 0.17, torso);                         // むねの中心
    box(0.04, 0.04, 0.03, C.blue, 0, 0.26, 0.17, torso);                        // 青いコア
    box(0.3, 0.07, 0.26, C.plate, 0, 0.6, -0.02, torso);                        // えり
    [-1, 1].forEach((s) => rot(box(0.08, 0.12, 0.2, C.armor, s * 0.12, 0.64, -0.02, torso), 0, 0, s * 0.4));

    // ---------- 頭 ----------
    const head = grp(0, 0.66, 0.02, torso);
    cylY(0.065, 0.075, 0.12, C.suit, 0, 0.0, 0, head, 8);                       // 首
    const helm = mesh(new T.SphereGeometry(0.15, 10, 8), C.armor, 0, 0.17, -0.01, head);   // まるいヘルメット
    helm.scale.set(1, 1.08, 1.15);
    box(0.04, 0.05, 0.3, C.plate, 0, 0.32, -0.01, head);                        // 上のライン
    rot(box(0.22, 0.13, 0.08, C.plate, 0, 0.15, 0.12, head), -0.15, 0, 0);      // フェイスプレート
    rot(box(0.12, 0.08, 0.06, C.armor, 0, 0.07, 0.12, head), 0.35, 0, 0);       // あご
    const visor = [];
    [-1, 1].forEach((s) => {
      visor.push(rot(box(0.11, 0.018, 0.02, C.visor, s * 0.05, 0.165, 0.165, head), 0, s * -0.25, s * 0.28));   // V字のバイザー
      discX(0.055, 0.04, C.plate, s * 0.15, 0.15, -0.01, head);                // 耳
      const ring = new T.TorusGeometry(0.035, 0.008, 4, 12); ring.rotateY(Math.PI / 2);
      mesh(ring, C.orange, s * 0.172, 0.15, -0.01, head);
      rot(box(0.03, 0.05, 0.14, C.armor, s * 0.12, 0.25, -0.02, head), 0, 0, s * 0.5);
    });

    // ---------- 背中のバーニア ----------
    const pack = grp(0, 0.36, -0.2, torso);
    box(0.38, 0.38, 0.14, C.plate, 0, 0, -0.03, pack);
    box(0.26, 0.26, 0.05, C.armor, 0, 0.04, -0.12, pack);
    slit(0.12, 0.016, 0, 0.12, -0.15, pack);
    [-1, 1].forEach((s) => {                                                    // 上にのびる羽
      const fin = grp(s * 0.15, 0.2, -0.08, pack);
      fin.rotation.set(-0.55, 0, s * -0.35);
      box(0.04, 0.36, 0.16, C.armor, 0, 0.17, 0, fin);
      box(0.045, 0.12, 0.1, C.plate, 0, 0.3, -0.04, fin);
      box(0.046, 0.12, 0.016, C.orange, 0, 0.18, 0.06, fin);
    });
    const flames = [], nozzles = [];
    [-1, 1].forEach((s) => {
      const nz = grp(s * 0.15, -0.12, -0.14, pack);
      nz.rotation.x = 0.5;
      cylY(0.075, 0.075, 0.2, C.gun, 0, 0.04, 0, nz, 10);                      // 大きいスラスター
      cylY(0.085, 0.085, 0.04, C.trim, 0, 0.1, 0, nz, 10);
      cylY(0.075, 0.1, 0.1, C.plate, 0, -0.1, 0, nz, 10);
      cylY(0.07, 0.07, 0.02, C.orange, 0, -0.15, 0, nz, 10);
      const fl = grp(0, -0.16, 0, nz);
      const mk = (r, len, col, op) => {
        const geo = new T.ConeGeometry(r, len, 10, 1, true);
        geo.rotateX(Math.PI);
        geo.translate(0, -len / 2, 0);
        fl.add(new T.Mesh(geo, addM(col, op)));
      };
      mk(0.14, 1.0, 0xff3d10, 0.45);
      mk(0.1, 0.72, 0xff9a10, 0.7);
      mk(0.05, 0.45, 0xffe680, 0.95);
      fl.add(new T.Mesh(new T.SphereGeometry(0.095, 8, 6), addM(0xffc030, 0.85)));
      fl.visible = false;
      flames.push(fl);
      nozzles.push(nz);
    });
    const boostLight = new T.PointLight(0xff8a30, 0, 4, 2);
    boostLight.position.set(0, -0.4, -0.3);
    pack.add(boostLight);

    // ---------- 左肩のバズーカ ----------
    const baz = grp(-0.36, 0.74, -0.04, torso);
    baz.rotation.x = -0.05;
    tubeZ(0.115, 0.115, 1.3, C.gun, 0, 0, 0.1, baz, 12);
    tubeZ(0.14, 0.14, 0.16, C.gunOlive, 0, 0, 0.72, baz, 12);                 // 砲口
    tubeZ(0.08, 0.08, 0.17, C.black, 0, 0, 0.73, baz, 12);
    tubeZ(0.115, 0.16, 0.18, C.gunOlive, 0, 0, -0.62, baz, 12);               // うしろ
    tubeZ(0.125, 0.125, 0.05, C.trim, 0, 0, -0.5, baz, 12);
    [-0.15, 0.5].forEach((z) => tubeZ(0.125, 0.125, 0.06, C.gunOlive, 0, 0, z, baz, 12));
    box(0.05, 0.03, 0.6, C.black, 0, 0.125, 0.2, baz);                          // 上のレール
    for (let i = 0; i < 6; i++) box(0.07, 0.02, 0.03, C.gun, 0, 0.145, -0.05 + i * 0.1, baz);
    box(0.17, 0.12, 0.36, C.gun, 0.0, -0.06, 0.3, baz);                         // 本体のハコ
    tubeZ(0.045, 0.045, 0.22, C.black, 0, 0.21, 0.26, baz, 8);                  // スコープ
    box(0.04, 0.05, 0.04, C.black, 0, 0.16, 0.26, baz);
    tubeZ(0.03, 0.03, 0.01, C.red, 0, 0.21, 0.375, baz, 8);                     // 赤いレンズ
    const grip = grp(0, -0.24, 0.38, baz);                                      // 左手で握るところ
    rot(box(0.06, 0.16, 0.07, C.black, 0, 0.03, 0, grip), 0.25, 0, 0);
    box(0.02, 0.06, 0.08, C.gun, 0, 0.08, 0.06, grip);
    box(0.08, 0.14, 0.1, C.plate, 0, -0.13, -0.05, baz);                        // マウント
    const muzzle = grp(0, 0, 0.82, baz);
    rot(box(0.05, 0.62, 0.03, C.belt, 0.02, 0.42, 0.19, torso), 0, 0, 0.75);   // たすき

    // ---------- 腕 ----------
    function arm(s) {
      const sh = grp(s * 0.36, 0.5, 0, torso);
      discX(0.08, 0.12, C.plate, 0, 0, 0, sh);
      const pad = grp(s * 0.04, 0.05, 0, sh);                                   // 大きい肩アーマー
      pad.rotation.z = s * -0.28;
      box(0.22, 0.15, 0.28, C.armor, 0, 0, 0, pad);
      box(0.2, 0.06, 0.26, C.plate, s * 0.03, -0.09, 0, pad);
      box(0.12, 0.05, 0.22, C.trim, -s * 0.02, 0.09, 0, pad);
      slit(0.016, 0.05, s * 0.07, -0.02, 0.141, pad);
      cylY(0.07, 0.06, 0.3, C.suit, 0, -0.16, 0, sh);
      box(0.1, 0.18, 0.12, C.armor, s * 0.02, -0.17, 0.0, sh);                  // 二の腕
      const el = grp(0, -0.3, 0, sh);
      discX(0.06, 0.13, C.plate, 0, 0, 0, el);
      box(0.15, 0.27, 0.16, C.armor, 0, -0.15, 0, el);                          // ごついガントレット
      box(0.155, 0.06, 0.165, C.plate, 0, -0.05, 0, el);
      box(0.016, 0.11, 0.06, C.orange, s * 0.078, -0.17, 0.02, el);
      const hand = grp(0, -0.31, 0, el);
      box(0.11, 0.11, 0.12, C.plate, 0, -0.04, 0, hand);                        // こぶし
      box(0.112, 0.03, 0.06, C.trim, 0, -0.07, 0.04, hand);
      return { sh, el, hand };
    }
    const armR = arm(1), armL = arm(-1);

    // ---------- 光るソード（右手） ----------
    const sword = grp(0, -0.05, 0, armR.hand);
    tubeZ(0.032, 0.032, 0.24, C.black, 0, 0, 0, sword, 6);                      // つか
    [-0.07, 0, 0.07].forEach((z) => tubeZ(0.036, 0.036, 0.02, C.gun, 0, 0, z, sword, 6));
    box(0.06, 0.06, 0.05, C.trim, 0, 0, -0.14, sword);                          // つかがしら
    box(0.08, 0.26, 0.06, C.gun, 0, 0, 0.14, sword);                            // つば
    [-1, 1].forEach((s) => rot(box(0.05, 0.04, 0.14, C.gun, 0, s * 0.12, 0.2, sword), s * -0.3, 0, 0));
    box(0.085, 0.05, 0.03, C.orange, 0, 0, 0.16, sword);
    const BL = 1.05;
    const blade = grp(0, 0, 0.17, sword);
    // 刃の形（先がななめの広い刃）
    const sh2 = new T.Shape();
    sh2.moveTo(0, -0.05); sh2.lineTo(BL * 0.86, -0.07); sh2.lineTo(BL, 0.035); sh2.lineTo(BL * 0.9, 0.06); sh2.lineTo(0, 0.055); sh2.lineTo(0, -0.05);
    const bladeGeo = (th) => {
      const geo = new T.ExtrudeGeometry(sh2, { depth: th, bevelEnabled: false });
      geo.translate(0, 0, -th / 2);
      geo.rotateY(-Math.PI / 2);
      return geo;
    };
    mesh(bladeGeo(0.026), glowM(0xdff7ff, 1.1), 0, 0, 0, blade);                 // 刃
    const inner = box(0.032, 0.03, BL * 0.78, new T.MeshBasicMaterial({ color: 0xff6a20, transparent: true }), 0, -0.005, BL * 0.42, blade);   // 中のオレンジの光
    inner.renderOrder = 5;                                                        // 青い光の上に描く
    const bGlow1 = mesh(bladeGeo(0.07), addM(0x40d8ff, 0.42), 0, 0, 0, blade);
    const bGlow2 = mesh(bladeGeo(0.13), addM(0x20a8ff, 0.16), 0, 0, 0, blade);
    const swordTip = grp(0, 0.02, BL, blade);
    const swordLight = new T.PointLight(0x60d8ff, 1.2, 3, 2);
    swordLight.position.set(0, 0, BL * 0.5);
    blade.add(swordLight);
    // 稲妻
    const bolts = [0, 1].map(() => {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(12 * 3), 3));
      const ln = new T.Line(geo, new T.LineBasicMaterial({ color: 0xcff4ff, transparent: true, opacity: 0.9 }));
      blade.add(ln);
      return ln;
    });
    function zap() {
      bolts.forEach((ln) => {
        const a = ln.geometry.attributes.position;
        const z0 = Math.random() * 0.3, z1 = z0 + 0.4 + Math.random() * 0.4;
        for (let i = 0; i < 12; i++) {
          const k = i / 11;
          a.setXYZ(i, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.2, (z0 + (z1 - z0) * k) * BL);
        }
        a.needsUpdate = true;
        ln.visible = Math.random() < 0.8;
      });
    }
    zap();

    // 斬撃の軌跡
    const trailMat = addM(0x50d8ff, 0);
    trailMat.side = T.DoubleSide;
    const trail = new T.Mesh(new T.RingGeometry(0.85, 1.35, 24, 1, -0.3, Math.PI * 0.85), trailMat);
    trail.position.set(0.25, 1.55, 0.3);
    trail.rotation.set(0, Math.PI / 2 - 0.25, 0);
    rig.add(trail);

    // 火の粉・火花
    const embers = [];
    const emG = new T.BoxGeometry(0.04, 0.04, 0.04);
    for (let i = 0; i < 60; i++) {
      const e = new T.Mesh(emG, addM(i % 3 ? 0xff8a20 : 0xffd060, 0.95));
      e.visible = false;
      g.add(e);
      embers.push({ m: e, v: new T.Vector3(), life: 0, grav: 0 });
    }
    let emIdx = 0;
    function spawn(px, py, pz, vx, vy, vz, life, grav) {
      const e = embers[emIdx++ % embers.length];
      e.m.position.set(px, py, pz);
      e.v.set(vx, vy, vz);
      e.life = life; e.grav = grav;
      e.m.visible = true;
    }

    // ---------- 状態 ----------
    const input = { speed: 0, strafe: 0, air: false, boost: 0 };
    const st = { speed: 0, strafe: 0, air: 0, boost: 0, stroke: 0, slashT: -1, crouch: 0 };
    let lastT = null, emberAcc = 0, sparkAcc = 0, zapT = 0;

    g.userData.mode = 'demo';
    g.userData.demoJump = 1.2;            // デモのジャンプの高さ
    g.userData.input = input;
    g.userData.parts = { rig, hips, torso, head, armR, armL, sword, baz, muzzle, swordTip, flames, nozzles };
    g.userData.slash = () => { if (st.slashT < 0 || st.slashT > 0.55) st.slashT = 0; };
    g.userData.view = { dist: 6.2, target: [0, 1.15, 0], title: 'ローラーソード戦士', groundY: 0, dir: [0.75, 0.25, 0.75] };

    // 自動デモ用の動作
    let demoAct = null, demoT0 = 0;
    const DEMO = ['skate', 'side', 'jump', 'slash'];
    g.userData.actions = [['skate', 'すべる'], ['side', 'よこ移動'], ['jump', 'ジャンプ'], ['slash', 'きる']];
    g.userData.act = (name) => { g.userData.mode = 'demo'; demoAct = name; demoT0 = null; };

    const v3 = new T.Vector3(), v4 = new T.Vector3();
    function solveLeg(L, tx, ty, tz) {
      const hx = hips.position.x + L.s * 0.12, hy = hips.position.y - 0.05, hz = hips.position.z;
      const dx = tx - hx, dy = ty - hy, dz = tz - hz;
      const roll = Math.atan2(dx, -dy);
      const vlen = Math.sqrt(dx * dx + dy * dy);
      let D = Math.sqrt(vlen * vlen + dz * dz);
      D = Math.min(D, L1 + L2 - 0.002);
      const a = Math.atan2(dz, vlen);
      const gam = Math.acos(Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)));
      const del = Math.acos(Math.min(1, (L2 * L2 + D * D - L1 * L1) / (2 * L2 * D)));
      L.hip.rotation.set(-(a + gam), 0, roll);
      L.knee.rotation.x = gam + del;
      L.ankle.rotation.set(a - del, 0, -roll);
    }

    // 左手でバズーカのグリップを握る（腕のIK）
    const DOWN = new T.Vector3(0, -1, 0), POLE = new T.Vector3(-1, -0.7, -0.2).normalize();
    const qA = new T.Quaternion(), qB = new T.Quaternion();
    function solveLeftArm() {
      const tgt = torso.worldToLocal(grip.getWorldPosition(v3));
      const S = armL.sh.position;
      const d = v4.subVectors(tgt, S);
      const A1 = 0.3, A2 = 0.31;
      const D = Math.max(0.08, Math.min(A1 + A2 - 0.002, d.length()));
      const n = d.normalize();
      const p = POLE.clone().addScaledVector(n, -POLE.dot(n)).normalize();
      const a = (A1 * A1 + D * D - A2 * A2) / (2 * D);
      const h = Math.sqrt(Math.max(0, A1 * A1 - a * a));
      const u = n.clone().multiplyScalar(a).addScaledVector(p, h);                    // 肩→ひじ
      const f = n.clone().multiplyScalar(D).sub(u).normalize();                         // ひじ→手
      qA.setFromUnitVectors(DOWN, u.normalize());
      armL.sh.quaternion.copy(qA);
      f.applyQuaternion(qB.copy(qA).invert());
      armL.el.quaternion.setFromUnitVectors(DOWN, f);
      armL.hand.rotation.set(0.6, 0, 0);
    }

    function demo(t, dt) {
      if (demoT0 === null) demoT0 = t;
      let u = t - demoT0;
      const dur = { skate: 3.2, side: 4.2, jump: 2.9, slash: 1.6 };
      if (!demoAct) { demoAct = 'skate'; demoT0 = t; u = 0; }
      if (u > dur[demoAct]) {
        demoAct = DEMO[(DEMO.indexOf(demoAct) + 1) % DEMO.length];
        demoT0 = t; u = 0;
      }
      input.air = false; input.boost = 0; input.strafe = 0; input.speed = 0;
      let x = rig.position.x * Math.pow(0.2, dt), y = 0;
      if (demoAct === 'skate') { input.speed = 1; input.boost = u > 0.6 && u < 2.6 ? 0.45 : 0; }   // ダッシュで炎
      else if (demoAct === 'side') {
        const w = (Math.PI * 2) / 4.2;
        x = 1.3 * Math.sin(w * u);
        input.strafe = Math.max(-1, Math.min(1, Math.cos(w * u) * 1.6));
        input.speed = 0;                                 // 足は動かさずスーッと
      } else if (demoAct === 'jump') {
        if (u < 0.25) { st.crouch = Math.sin((u / 0.25) * Math.PI) * 0.18; }
        else if (u < 2.45) {
          const k = u - 0.25;
          const H = g.userData.demoJump;
          if (k < 0.75) y = H * (1 - Math.pow(1 - k / 0.75, 2));
          else if (k < 1.35) y = H + Math.sin((k - 0.75) * 9) * 0.05;
          else y = H * Math.pow(1 - (k - 1.35) / 0.85, 1.6);
          input.air = y > 0.15;
          input.boost = k < 0.75 ? 1 : k < 1.35 ? 0.55 : 0.35;
          if (k > 0.9 && k < 0.95) g.userData.slash();  // 空中で一振り
        } else { st.crouch = Math.sin(Math.min(1, (u - 2.45) / 0.35) * Math.PI) * 0.2; }
      } else if (demoAct === 'slash') {
        input.speed = 0.4;
        if (u > 0.2 && u < 0.25) g.userData.slash();
      }
      rig.position.x = x;
      rig.position.y = y;
    }

    g.userData.update = (t) => {
      const dt = lastT === null ? 0 : Math.min(1 / 30, Math.max(0, t - lastT));
      lastT = t;
      if (g.userData.mode === 'demo') demo(t, dt);
      else st.crouch *= Math.pow(0.02, dt);

      const ease = (cur, tgt, k) => cur + (tgt - cur) * (1 - Math.pow(k, dt));
      st.speed = ease(st.speed, input.speed, 0.05);
      st.strafe = ease(st.strafe, input.strafe, 0.03);
      st.air = ease(st.air, input.air ? 1 : 0, 0.002);
      st.boost = ease(st.boost, input.boost, 0.001);

      // キックのリズム
      st.stroke += dt * (0.7 + 0.35 * st.speed) * (st.speed > 0.02 ? 1 : 0);
      const ph = st.stroke * Math.PI * 2;
      const sp = st.speed * (1 - st.air);

      // 体の傾き
      rig.rotation.z = -st.strafe * 0.32;
      rig.rotation.y = st.strafe * 0.18;
      const breath = Math.sin(t * 2.2) * 0.012;
      hips.position.set(-Math.sin(ph) * 0.07 * sp, 1.05 - st.crouch - 0.06 * sp + breath + st.air * 0.05, 0);
      hips.rotation.y = Math.sin(ph) * 0.12 * sp;
      torso.rotation.x = 0.22 + 0.16 * sp + 0.15 * st.crouch + st.air * 0.08;
      torso.rotation.y = -hips.rotation.y * 0.6;
      torso.rotation.z = st.strafe * 0.12;
      head.rotation.x = -torso.rotation.x * 0.7;
      head.rotation.z = -torso.rotation.z * 0.5;

      // 脚
      legs.forEach((L, i) => {
        const p = ph + i * Math.PI;
        const push = Math.max(0, Math.sin(p));
        const lift = Math.max(0, -Math.sin(p)) * Math.max(0, Math.cos(p - 0.3));
        let tx = L.s * (0.16 + 0.26 * push * sp);
        let tz = 0.05 - 0.18 * push * sp + 0.06 * Math.cos(p) * sp;
        let ty = ANK + 0.1 * lift * sp;
        tx = tx * (1 - st.air) + L.s * 0.15 * st.air;
        ty = ty * (1 - st.air) + (ANK + 0.32 + i * 0.06) * st.air;
        tz = tz * (1 - st.air) + (-0.12 + i * 0.12) * st.air;
        solveLeg(L, tx, ty, tz);
        L.push = push;
        const spin = dt * (2 + 14 * st.speed + 8 * Math.abs(st.strafe)) * (1 - st.air);
        L.wheels.forEach((w) => { w.rotation.x += spin; });
      });

      // 右手：ソード（ふだんは下段の構え）
      const sw = Math.sin(ph) * sp;
      const R0x = -0.3 - sw * 0.3, R0e = -0.65, R0h = 1.25;
      let shx = R0x, shz = 0.3 + st.air * 0.2, elx = R0e, hx = R0h, ty0 = 0;
      let trailOp = 0;
      if (st.slashT >= 0) {
        st.slashT += dt;
        const s = st.slashT;
        const sm = (a) => a * a * (3 - 2 * a);
        if (s < 0.16) { const k = sm(s / 0.16); shx = R0x + (-2.7 - R0x) * k; shz = 0.3 - 0.08 * k; elx = R0e + (-0.3 - R0e) * k; hx = R0h + (0.15 - R0h) * k; ty0 = 0.35 * k; }
        else if (s < 0.32) { const k = sm((s - 0.16) / 0.16); shx = -2.7 + 2.5 * k; shz = 0.22 - 0.55 * k; elx = -0.3 - 0.1 * k; hx = 0.15 + 0.3 * k; ty0 = 0.35 - 0.8 * k; trailOp = 0.35; }
        else if (s < 0.75) { const k = sm((s - 0.32) / 0.43); shx = -0.2 + (R0x + 0.2) * k; shz = -0.33 + 0.63 * k; elx = -0.4 + (R0e + 0.4) * k; hx = 0.45 + (R0h - 0.45) * k; ty0 = -0.45 * (1 - k); trailOp = 0.35 * Math.max(0, 1 - (s - 0.32) / 0.2); }
        else st.slashT = -1;
      }
      armR.sh.rotation.set(shx, 0, shz);
      armR.el.rotation.x = elx;
      armR.hand.rotation.x = hx;
      torso.rotation.y += ty0;
      trail.material.opacity = trailOp;
      trail.visible = trailOp > 0.01;

      // 左手：バズーカを握る
      g.updateMatrixWorld(true);
      solveLeftArm();

      // ソードの光ゆらぎ・稲妻
      const fl = 1 + Math.sin(t * 31) * 0.05 + Math.sin(t * 17) * 0.04;
      bGlow1.scale.set(1, 1.35 * fl, 1.01);
      bGlow2.scale.set(1, 1.8 * fl, 1.03);
      bGlow2.material.opacity = 0.14 + 0.06 * Math.sin(t * 9);
      swordLight.intensity = 1.0 + 0.3 * fl;
      zapT += dt;
      if (zapT > 0.06) { zapT = 0; zap(); }
      

      // バーニアの炎
      const b = st.boost;
      flames.forEach((f) => {
        f.visible = b > 0.03;
        const fk = 0.85 + Math.random() * 0.3;
        f.scale.set(0.7 + 0.4 * b, (0.35 + 1.1 * b) * fk, 0.7 + 0.4 * b);
      });
      boostLight.intensity = b * 3 * (0.8 + Math.random() * 0.4);

      // 炎の火の粉
      g.updateMatrixWorld(true);
      emberAcc += dt * 50 * b;
      while (emberAcc > 1) {
        emberAcc -= 1;
        const nz = nozzles[emIdx % 2];
        nz.localToWorld(v3.set((Math.random() - 0.5) * 0.08, -0.25, (Math.random() - 0.5) * 0.08));
        g.worldToLocal(v3);
        spawn(v3.x, v3.y, v3.z, (Math.random() - 0.5) * 1.2, -2.5 - Math.random() * 2, -1 - Math.random(), 0.35 + Math.random() * 0.2, 0);
      }
      // ホイールの火花（強くける足・横すべり）
      sparkAcc += dt * 45 * Math.max(st.speed, Math.abs(st.strafe)) * (1 - st.air);
      while (sparkAcc > 1) {
        sparkAcc -= 1;
        const L = legs[emIdx % 2];
        if (st.speed > 0.3 && L.push < 0.3 && Math.random() < 0.7) { emIdx++; continue; }
        const w = L.wheels[(Math.random() * 4) | 0];
        w.localToWorld(v3.set(0, -0.06, 0));
        g.worldToLocal(v3);
        spawn(v3.x, v3.y, v3.z, (Math.random() - 0.5) * 1.5 + L.s * 0.5, 0.8 + Math.random() * 1.8, -1.5 - Math.random() * 1.5, 0.25 + Math.random() * 0.25, 7);
      }
      embers.forEach((e) => {
        if (e.life <= 0) return;
        e.life -= dt;
        e.v.y -= e.grav * dt;
        e.m.position.addScaledVector(e.v, dt);
        if (e.m.position.y < 0.02) { e.m.position.y = 0.02; e.v.y *= -0.3; e.v.x *= 1.3; e.v.z *= 1.3; }
        e.m.scale.setScalar(Math.max(0.01, e.life * 2.4));
        if (e.life <= 0) e.m.visible = false;
      });
    };
    g.userData.update(0);
    return g;
  }

  Models.skater = skater;
})(typeof window !== 'undefined' ? window : globalThis);
