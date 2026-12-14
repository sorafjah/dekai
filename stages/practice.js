/* デカい敵をたおせ！ ステージ：れんしゅう */
(() => {
  'use strict';
  const { T, V3, clamp, lerp, rnd, G, P, SFX, tone, noise, sweep, ring, burst, flash, shockRing, banner, popup, M, getTex, GLOW, ARENA_R,
    addHit, faceTo, fwd, keepRange, angTo, inShape, makeTele, killTele, teleProgress, hurtPlayer, hitBoss, weakHit, bodyHit, hitFx,
    spawnProj, spawnMissile, spawnIcicle, explodeAt, camera, scene, easy } = DK;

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
  DK.defineStage('practice', {
  bossKey: 'dummy',
  sky: { top: 0x5fa8e0, hor: 0xcfe6f5, fog: [60, 170], hemi: [0xffffff, 0x4a5868, 0.95], sun: [0xffffff, 0.85] },
  ground: { tint: 0xffffff, rep: 40 },
  deco({ arena, add, ringProps, inside, mists }) {
    ringProps(26, (x, z) => { const h = rnd(3, 7); add(new T.Mesh(new T.ConeGeometry(rnd(1.5, 2.5), h, 6), M(0x3f8a4a)), x, h / 2, z); });
  },
  boss: {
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
  });
})();
