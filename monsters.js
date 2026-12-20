// Vorm - the other things: Siphus (the Poolrooms; blind and deaf, wanders, sometimes runs, kills what
// it touches) and Blood (the field and the Poolrooms; appears somewhere and rushes at someone, screaming,
// then is gone - it never kills). Both are run by one headset per level and sent to everyone else.
(function (V) {
  'use strict';
  const M = V.m;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- Siphus' body: a four-legged rig with no animations, so it walks procedurally.
  // Legs sweep around the vertical axis at the hip (feet stay level), lift on the way forward,
  // diagonal pairs together; the head swings slowly from side to side, feeling for nothing.
  class SiphusPose {
    constructor(tpl) {
      this.tpl = tpl;
      const J = tpl.joints, B = tpl.byName;
      this.n = J.length;
      this.mp = J.map(() => [0, 0, 0]); this.mq = J.map(() => [0, 0, 0, 1]);
      this.wp = J.map(() => [0, 0, 0]); this.wq = J.map(() => [0, 0, 0, 1]);
      this.E = J.map(() => null);
      this.bones = new Float32Array(this.n * 16); this.tmp = new Float32Array(16);
      this.head = B.Head !== undefined ? B.Head : 0;
      this.fk([0, 0, 0], null, false);
      let top = 0; for (const m of tpl.meshes) for (let i = 1; i < m.pos.length; i += 3) top = Math.max(top, m.pos[i]);
      this.height = top || 2.38;
      this.headFwdLocal = M.qrot(M.qconj(this.mq[this.head]), [0, 0, 1]);
      this.legs = ['Front_L', 'Front_R', 'Back_L', 'Back_R'].map((nm, i) => {
        const up = B[nm + '_Upper'], mid = B[nm + '_Middle'], low = B[nm + '_Lower'];
        if (up === undefined || mid === undefined || low === undefined) return null;
        const d = M.qrot(this.mq[low], [0, 1, 0]), tipLen = d[1] < -0.2 ? (this.mp[low][1] - 0.03) / -d[1] : 1.2;
        const tip = M.addScaled(this.mp[low], d, tipLen), hip = this.mp[up];
        const h = M.norm([tip[0] - hip[0], 0, tip[2] - hip[2]]);
        const leg = { up, mid, low, tipLen, off: i === 0 || i === 3 ? 0 : 0.5, swingSign: tip[0] > 0 ? -1 : 1, liftAxis: M.norm(M.cross([0, 1, 0], h)), reach: Math.hypot(tip[0] - hip[0], tip[2] - hip[2]) };
        // which way round the lift axis raises the foot
        this.E.fill(null); this.E[up] = M.qaxis(leg.liftAxis, 0.2); this.fk([0, 0, 0]);
        const tip2 = M.addScaled(this.mp[low], M.qrot(this.mq[low], [0, 1, 0]), tipLen);
        if (tip2[1] < tip[1]) leg.liftAxis = M.scale(leg.liftAxis, -1);
        return leg;
      }).filter(Boolean);
      this.E.fill(null); this.fk([0, 0, 0]);
      // how far one stance moves the foot (to keep feet from sliding)
      this.stride = 2 * 0.32 * (this.legs.reduce((s, l) => s + l.reach, 0) / Math.max(1, this.legs.length));
    }
    fk(rootOff, rootQ, useE = true) {
      const J = this.tpl.joints;
      for (const j of this.tpl.order) {
        const par = J[j].parent;
        if (par < 0) { M.add(J[j].t, rootOff, this.mp[j]); M.qcopy(J[j].r, this.mq[j]); if (rootQ) { M.qmul(rootQ, this.mq[j], this.mq[j]); } }
        else { M.qmul(this.mq[par], J[j].r, this.mq[j]); M.add(this.mp[par], M.qrot(this.mq[par], J[j].t), this.mp[j]); }
        if (useE && this.E[j]) M.qmul(this.E[j], this.mq[j], this.mq[j]);
      }
    }
    // p: {pos, yaw, scale, phase (cycles), run 0..1, t (seconds), sweep, lunge 0..1}
    pose(p) {
      const E = this.E, run = p.run || 0, t = p.t || 0;
      E.fill(null);
      const A = 0.3 + 0.16 * run, LIFT = 0.28 + 0.14 * run, stanceF = 0.62;
      for (const L of this.legs) {
        const u = (((p.phase || 0) + L.off) % 1 + 1) % 1;
        let sw, lift = 0;
        if (u < stanceF) sw = A - 2 * A * (u / stanceF);
        else { const v = (u - stanceF) / (1 - stanceF); sw = -A + 2 * A * (0.5 - 0.5 * Math.cos(v * Math.PI)); lift = LIFT * Math.sin(v * Math.PI); }
        const moving = Math.min(1, (p.speed || 0) * 2);
        sw *= moving; lift *= moving;
        // a slow restless shifting even standing still
        sw += 0.05 * Math.sin(t * 0.7 + L.off * 9 + L.up);
        const qs = M.qaxis([0, 1, 0], sw * L.swingSign), ax = M.qrot(qs, L.liftAxis);
        E[L.up] = M.qmul(M.qaxis(ax, lift + 0.12 * (p.lunge || 0)), qs);
        E[L.mid] = M.qaxis(ax, lift * 0.55);
      }
      // the head swings slowly, stops, jerks
      const k = Math.floor(t * 2.3), r = M.rng(k * 131 + 7), jerk = r() < 0.12 ? (r() - 0.5) * 0.9 : 0;
      E[this.head] = M.qmul(M.qaxis([0, 1, 0], (p.sweep !== undefined ? p.sweep : 0.55 * Math.sin(t * 0.6)) + jerk), M.qaxis([1, 0, 0], 0.12 * Math.sin(t * 0.37) - 0.2 * (p.lunge || 0)));
      const ph = (p.phase || 0) * Math.PI * 4, bob = (0.035 + 0.05 * run) * Math.sin(ph) * Math.min(1, (p.speed || 0) * 2);
      const tilt = M.qmul(M.qaxis([0, 0, 1], 0.04 * Math.sin(ph * 0.5) * run), M.qaxis([1, 0, 0], 0.1 * run + 0.25 * (p.lunge || 0)));
      this.fk([0, bob, 0], tilt);
      const qy = M.qyaw(p.yaw || 0), sc = p.scale;
      for (let j = 0; j < this.n; j++) {
        M.add(p.pos, M.qrot(qy, M.scale(this.mp[j], sc)), this.wp[j]);
        M.qmul(qy, this.mq[j], this.wq[j]);
        M.m4compose(this.wp[j], this.wq[j], sc, this.tmp);
        M.m4mul(this.tmp, this.tpl.ibm.subarray(j * 16, j * 16 + 16), this.bones.subarray(j * 16, j * 16 + 16));
      }
      return this.bones;
    }
    headPos(o = [0, 0, 0]) { return M.copy(this.wp[this.head], o); }
    // what you can touch: the body from tail to head, and each lower leg (world space, after pose())
    touches(pt, sc) {
      // the body runs from the pointed tail to the ring of its mouth, well in front of the head joint
      const root = this.wp[0], hd = this.wp[this.head], dir = M.norm(M.sub(hd, root));
      const front = M.addScaled(hd, M.qrot(this.wq[this.head], this.headFwdLocal), 1.05 * sc), back = M.addScaled(root, dir, -1.2 * sc);
      if (segDist(pt, back, hd) < 0.62 * sc || segDist(pt, hd, front) < 0.5 * sc) return true;
      for (const L of this.legs) {
        const a = this.wp[L.mid], b = this.wp[L.low], tip = M.addScaled(b, M.qrot(this.wq[L.low], [0, 1, 0]), L.tipLen * sc);
        if (segDist(pt, a, b) < 0.24 * sc || segDist(pt, b, tip) < 0.2 * sc) return true;
      }
      return false;
    }
    feet(sc) { return this.legs.map((L) => M.addScaled(this.wp[L.low], M.qrot(this.wq[L.low], [0, 1, 0]), L.tipLen * sc)); }
  }
  function segDist(p, a, b) {
    const ab = M.sub(b, a), t = M.clamp(M.dot(M.sub(p, a), ab) / Math.max(1e-6, M.dot(ab, ab)), 0, 1);
    return M.dist(p, M.addScaled(a, ab, t));
  }

  // ---------- Blood's body: three long bent legs (two in front, one behind), a spine, and a neck that
  // folds over so its head hangs down in front. No animations come with it, so it moves procedurally:
  // a frantic three-beat scuttle when it rushes, and twitching, rearing and neck-snapping when it appears.
  class BloodPose {
    constructor(tpl) {
      this.tpl = tpl;
      const J = tpl.joints, B = tpl.byName, f = (n) => (B[n] !== undefined ? B[n] : -1);
      this.n = J.length;
      this.mp = J.map(() => [0, 0, 0]); this.mq = J.map(() => [0, 0, 0, 1]);
      this.wp = J.map(() => [0, 0, 0]); this.wq = J.map(() => [0, 0, 0, 1]);
      this.E = J.map(() => null);
      this.bones = new Float32Array(this.n * 16); this.tmp = new Float32Array(16);
      this.spine = ['Body', 'Spine_Lower', 'Spine_Upper'].map(f).filter((j) => j >= 0);
      this.neck = ['Neck_Rise', 'Neck_Arch', 'Neck_Fold'].map(f).filter((j) => j >= 0);
      this.head = f('Head'); this.tip = f('Head_Tip');
      this.fk([0, 0, 0], null, false);
      let top = 0; for (const m of tpl.meshes) for (let i = 1; i < m.pos.length; i += 3) top = Math.max(top, m.pos[i]);
      this.height = top || 5.9;
      const tipOf = (L) => { const d = M.norm(M.sub(this.mp[L.foot], this.mp[L.shin])); return M.addScaled(this.mp[L.foot], d, L.ext); };
      this.legs = [['Left', 0], ['Right', 1 / 3], ['Rear', 2 / 3]].map(([nm, off]) => {
        const L = { thigh: f(nm + '_Thigh'), knee: f(nm + '_Knee'), shin: f(nm + '_Shin'), foot: f(nm + '_Foot'), off };
        if ([L.thigh, L.knee, L.shin, L.foot].some((j) => j < 0)) return null;
        L.ext = Math.max(0.1, this.mp[L.foot][1] * 0.9);
        const t0 = tipOf(L), hip = this.mp[L.thigh], h = M.norm([t0[0] - hip[0], 0, t0[2] - hip[2]]);
        L.len = M.dist(hip, t0);
        // which way round the side-to-side axis swings the foot forward, and which way lifts it
        L.swing = [1, 0, 0]; this.E.fill(null); this.E[L.thigh] = M.qaxis(L.swing, 0.2); this.fk([0, 0, 0]);
        if (tipOf(L)[2] < t0[2]) L.swing = [-1, 0, 0];
        L.lift = M.norm(M.cross([0, 1, 0], h)); this.E.fill(null); this.E[L.thigh] = M.qaxis(L.lift, 0.2); this.fk([0, 0, 0]);
        if (tipOf(L)[1] < t0[1]) L.lift = M.scale(L.lift, -1);
        this.E.fill(null); this.fk([0, 0, 0]);
        return L;
      }).filter(Boolean);
      this.stride = 2 * 0.42 * (this.legs.reduce((a, L) => a + L.len, 0) / Math.max(1, this.legs.length));
      this.faceLocal = this.head >= 0 && this.tip >= 0 ? M.qrot(M.qconj(this.mq[this.head]), M.norm(M.sub(this.mp[this.tip], this.mp[this.head]))) : [0, -1, 0];
    }
    fk(rootOff, rootQ, useE = true) {
      const J = this.tpl.joints;
      for (const j of this.tpl.order) {
        const par = J[j].parent;
        if (par < 0) { M.add(J[j].t, rootOff, this.mp[j]); M.qcopy(J[j].r, this.mq[j]); if (rootQ) M.qmul(rootQ, this.mq[j], this.mq[j]); if (rootQ) M.qrot(rootQ, this.mp[j], this.mp[j]); }
        else { M.qmul(this.mq[par], J[j].r, this.mq[j]); M.add(this.mp[par], M.qrot(this.mq[par], J[j].t), this.mp[j]); }
        if (useE && this.E[j]) M.qmul(this.E[j], this.mq[j], this.mq[j]);
      }
    }
    // p: {pos, yaw, scale, phase (cycles), run 0..1, t, rear 0..1 (rising up when it appears), look}
    pose(p) {
      const E = this.E, run = p.run || 0, t = p.t || 0, rear = p.rear || 0;
      E.fill(null);
      const set = (j, q) => { if (j >= 0) E[j] = E[j] ? M.qmul(q, E[j]) : q; };
      const X = (a) => M.qaxis([1, 0, 0], a), Y = (a) => M.qaxis([0, 1, 0], a), Z = (a) => M.qaxis([0, 0, 1], a);
      // twitches: sudden small jerks, many of them
      const k = Math.floor(t * 11), r = M.rng(k * 977 + 13), jx = (r() - 0.5), jy = (r() - 0.5), jz = (r() - 0.5);
      const tw = 0.35 + 0.65 * rear;
      // legs: a three-beat scuttle; standing, they shift and tremble
      const A = 0.32 + 0.22 * run, LIFT = 0.28 + 0.16 * run, stanceF = 0.5;
      for (const L of this.legs) {
        const u = ((((p.phase || 0) + L.off) % 1) + 1) % 1;
        let sw, lift = 0;
        if (u < stanceF) sw = A - 2 * A * (u / stanceF);
        else { const v = (u - stanceF) / (1 - stanceF); sw = -A + 2 * A * (0.5 - 0.5 * Math.cos(v * Math.PI)); lift = LIFT * Math.sin(v * Math.PI); }
        sw *= run; lift *= run;
        sw += 0.05 * Math.sin(t * 9 + L.off * 20) * (1 - run) + jx * 0.05 * tw;
        set(L.thigh, M.qmul(M.qaxis(L.lift, lift - 0.1 * rear), M.qaxis(L.swing, sw)));
        set(L.knee, M.qaxis(L.lift, lift * 0.7));
      }
      // spine: hunched forward when it runs, rearing back when it appears, shuddering
      const ph = (p.phase || 0) * Math.PI * 2;
      for (let i = 0; i < this.spine.length; i++) set(this.spine[i], M.qmul(X(0.12 * run - 0.16 * rear + jz * 0.04 * tw), Z(0.05 * Math.sin(ph * 3) * run + jy * 0.03 * tw)));
      // the neck whips and snaps
      for (let i = 0; i < this.neck.length; i++) set(this.neck[i], M.qmul(Y(jy * 0.25 * tw + 0.12 * Math.sin(t * 3.1 + i) * (1 - run)), X(jx * 0.2 * tw + 0.15 * Math.sin(ph * 3 + i) * run - 0.12 * rear)));
      const bob = Math.abs(Math.sin(ph * 1.5)) * 0.25 * run + rear * 0.4;
      this.fk([0, bob, 0], M.qmul(X(0.18 * run), Z(0.06 * Math.sin(ph * 3) * run)));
      // the head turns to its prey
      const qy = M.qyaw(p.yaw || 0), sc = p.scale;
      if (p.look && this.head >= 0) {
        const hw = M.add(p.pos, M.qrot(qy, M.scale(this.mp[this.head], sc)));
        const dm = M.norm(M.qrot(M.qconj(qy), M.sub(p.look, hw))), fm = M.qrot(this.mq[this.head], this.faceLocal);
        let q = M.qfromUnit(fm, dm);
        const ang = 2 * Math.acos(M.clamp(q[3], -1, 1)); if (ang > 1.0) q = M.qslerp([0, 0, 0, 1], q, 1.0 / ang);
        set(this.head, M.qmul(q, M.qaxis([0, 0, 1], jz * 0.5 * tw)));
        this.fk([0, bob, 0], M.qmul(X(0.18 * run), Z(0.06 * Math.sin(ph * 3) * run)));
      }
      for (let j = 0; j < this.n; j++) {
        M.add(p.pos, M.qrot(qy, M.scale(this.mp[j], sc)), this.wp[j]);
        M.qmul(qy, this.mq[j], this.wq[j]);
        M.m4compose(this.wp[j], this.wq[j], sc, this.tmp);
        M.m4mul(this.tmp, this.tpl.ibm.subarray(j * 16, j * 16 + 16), this.bones.subarray(j * 16, j * 16 + 16));
      }
      return this.bones;
    }
  }

  // ---------- Siphus' mind, such as it is: walk somewhere, stop and feel around, sometimes run.
  // It can't see or hear anything, so players change nothing about where it goes.
  class SiphusBrain {
    constructor(world, avoid) {
      this.w = world; this.avoid = avoid || null; this.pos = [0, 0, 0]; this.yaw = 0; this.speed = 0; this.phase = 0; this.run = 0; this.sweep = 0; this.t = 0;
      this.mode = 'walk'; this.modeT = rand(8, 16); this.target = null; this.stuck = 0; this.last = [0, 0, 0];
      this.place();
    }
    place() {
      // somewhere far from where people come in
      const s = this.w.spawn, av = this.avoid, score = (p) => Math.min(Math.hypot(p[0] - s[0], p[2] - s[2]), av ? Math.hypot(p[0] - av[0], p[2] - av[2]) : 1e9);
      let best = null;
      for (let k = 0; k < 40; k++) { const p = this.w.randomSpot(); if (!best || score(p) > score(best)) best = p; }
      this.pos = [best[0], this.w.heightAt(best[0], best[2]), best[2]]; this.yaw = Math.random() * 6.28; this.target = null;
    }
    adopt(q) { if (q) { this.pos = [q[0], q[1], q[2]]; this.yaw = q[3]; this.phase = q[4]; } }
    pickTarget(far) {
      for (let k = 0; k < 20; k++) { const p = this.w.randomSpot(); const d = Math.hypot(p[0] - this.pos[0], p[2] - this.pos[2]); if (d > (far ? 14 : 5)) { this.target = p; return; } }
      this.target = this.w.randomSpot();
    }
    nextMode() {
      const m = this.mode, r = Math.random();
      if (m === 'walk') { if (r < 0.28) this.mode = 'stand'; else if (r < 0.55) this.mode = 'run'; else this.mode = 'walk'; }
      else if (m === 'run') this.mode = r < 0.45 ? 'stand' : 'walk';
      else this.mode = r < 0.2 ? 'run' : 'walk';
      this.modeT = this.mode === 'walk' ? rand(9, 22) : this.mode === 'run' ? rand(3, 6.5) : rand(2, 5);
      if (this.mode !== 'stand') this.pickTarget(this.mode === 'run');
    }
    update(dt) {
      this.t += dt; this.modeT -= dt;
      if (this.modeT <= 0) this.nextMode();
      if (!this.target) this.pickTarget(false);
      const W = this.w, P = this.pos;
      let want = this.mode === 'run' ? 6.8 : this.mode === 'walk' ? 1.25 : 0;
      if (want > 0 && Math.hypot(this.target[0] - P[0], this.target[2] - P[2]) < 1.4) { this.pickTarget(this.mode === 'run'); }
      const wp = W.route([P[0], 1, P[2]], this.target), dx = wp[0] - P[0], dz = wp[2] - P[2];
      const yawWant = Math.atan2(dx, dz), err = M.angWrap(yawWant - this.yaw), turn = (this.mode === 'run' ? 3.6 : 1.5) * dt;
      if (want > 0) this.yaw += M.clamp(err, -turn, turn);
      want *= M.clamp(Math.cos(err) * 1.4 - 0.3, 0, 1);
      this.speed += (want - this.speed) * Math.min(1, dt * (want > this.speed ? 2.2 : 3.5));
      this.run += ((this.mode === 'run' ? 1 : 0) - this.run) * Math.min(1, dt * 3);
      P[0] += Math.sin(this.yaw) * this.speed * dt; P[2] += Math.cos(this.yaw) * this.speed * dt;
      const g = W.heightAt(P[0], P[2]); P[1] += (g - P[1]) * Math.min(1, dt * 4);
      // stuck on something: go somewhere else
      if (this.speed > 0.5 && M.dist(P, this.last) < 0.05 * dt * 60) this.stuck += dt; else this.stuck = 0;
      M.copy(P, this.last);
      if (this.stuck > 2) { this.stuck = 0; this.pickTarget(false); }
      this.phase += this.speed * dt * 0.62 / Math.max(0.3, this.strideW || 1.6);
      this.sweep = this.mode === 'stand' ? 0.85 * Math.sin(this.t * 1.1) : 0.4 * Math.sin(this.t * 0.6);
    }
    packet() { return [this.pos[0], this.pos[1], this.pos[2], this.yaw, this.phase % 1000, this.run, this.sweep, this.speed]; }
  }

  // ---------- Blood: every 110-125 s it is suddenly somewhere, screams, and comes at someone
  // faster than anything should move. When it gets to them it is gone. It doesn't kill.
  class BloodBrain {
    constructor(world, level) {
      this.w = world; this.level = level; this.timer = rand(110, 125); this.st = 0; this.seq = 0; this.t = 0;
      this.pos = [0, 0, 0]; this.yaw = 0; this.tid = null; this.speed = 0;
    }
    adopt(q) { if(q&&q[0]===0){if(this.st!==0)this.end();this.seq=q[5];return;} if (q && q[0] > 0) { this.st = q[0]; this.pos = [q[1], q[2], q[3]]; this.yaw = q[4]; this.seq = q[5]; this.t = q[6]; } }
    spawnFor(tgt) {
      const W = this.w, h = tgt.head;
      if (this.level > 1 && W.spawnSpots) {
        const spots = W.spawnSpots([h]).filter((s) => { const d = Math.hypot(s[0] - h[0], s[2] - h[2]); return d > 11 && d < 32; });
        const s = spots.length ? spots[(Math.random() * spots.length) | 0] : W.randomSpot();
        return [s[0], W.heightAt(s[0], s[2]), s[2]];
      }
      // behind them, out in the grass
      const f = tgt.headQ ? M.qrot(tgt.headQ, [0, 0, -1]) : [0, 0, -1], back = Math.atan2(-f[0], -f[2]);
      for (let k = 0; k < 12; k++) {
        const a = back + rand(-1.1, 1.1), d = rand(36, 54), x = M.clamp(h[0] + Math.sin(a) * d, -290, 290), z = M.clamp(h[2] + Math.cos(a) * d, -290, 290);
        return [x, W.heightAt(x, z), z];
      }
    }
    update(dt, players) {
      if (this.st === 0) {
        if (!players.length) return;
        this.timer -= dt;
        if (this.timer > 0) return;
        const tgt = players[(Math.random() * players.length) | 0];
        this.tid = tgt.id; this.pos = this.spawnFor(tgt); this.st = 1; this.t = 0; this.seq++; this.speed = 0; this.hit = null;
        this.yaw = Math.atan2(tgt.head[0] - this.pos[0], tgt.head[2] - this.pos[2]);
        return;
      }
      this.t += dt;
      const tgt = players.find((p) => p.id === this.tid);
      if (!tgt) return this.end();
      const h = tgt.head, P = this.pos;
      const goal = this.level > 1 && this.w.route ? this.w.route([P[0], 1, P[2]], [h[0], 1, h[2]]) : h;
      const dx = goal[0] - P[0], dz = goal[2] - P[2];
      this.yaw = Math.atan2(dx, dz) + (this.st === 1 ? Math.sin(this.t * 31) * 0.06 : 0);
      if (this.st === 1) { if (this.t > 0.75) { this.st = 2; this.t = 0; } return; }
      const top = this.level === 3 ? 17 : this.level === 2 ? 14 : 22;
      this.speed = Math.min(top, this.speed + dt * 60);
      const step = Math.min(this.speed * dt, Math.hypot(dx, dz));
      const dl = Math.hypot(dx, dz) || 1;
      P[0] += (dx / dl) * step; P[2] += (dz / dl) * step; P[1] = this.w.heightAt(P[0], P[2]);
      if (Math.hypot(h[0] - P[0], h[2] - P[2]) < 1.0 || this.t > 9) this.end();
    }
    end() { this.st = 0; this.timer = rand(110, 125); this.tid = null; }
    packet() { return [this.st, this.pos[0], this.pos[1], this.pos[2], this.yaw, this.seq, this.t]; }
  }

  // ---------- Roamer, the watcher: a very tall, very still thing with a pale face and arms down to its knees.
  // No animations in the file, so it is posed here: it barely moves, breathes, now and then jerks, and its
  // head turns to whoever it is watching. mode: 'stand' (full height), 'stoop' (bent under a low ceiling,
  // head lifted toward you), 'under' (in a pool, face up under the surface, arms raised to it).
  class RoamerPose {
    constructor(tpl) {
      this.tpl = tpl;
      const J = tpl.joints, B = tpl.byName, f = (n) => (B[n] !== undefined ? B[n] : -1);
      this.n = J.length;
      this.mp = J.map(() => [0, 0, 0]); this.mq = J.map(() => [0, 0, 0, 1]);
      this.wp = J.map(() => [0, 0, 0]); this.wq = J.map(() => [0, 0, 0, 1]);
      this.E = J.map(() => null);
      this.bones = new Float32Array(this.n * 16); this.tmp = new Float32Array(16);
      this.J = { pelvis: f('pelvis'), spine: f('spine'), chest: f('chest'), neck: f('neck'), head: f('head'),
        ua: [f('upper_arm.L'), f('upper_arm.R')], fa: [f('forearm.L'), f('forearm.R')], hand: [f('hand.L'), f('hand.R')],
        thigh: [f('thigh.L'), f('thigh.R')], shin: [f('shin.L'), f('shin.R')], foot: [f('foot.L'), f('foot.R')],
        fingers: J.map((jt, j) => (/^(finger_\d|thumb)\.(L|R)$/.test(jt.name) ? j : -1)).filter((j) => j >= 0) };
      this.fk([0, 0, 0], false);
      this.bindFoot = Math.min(...this.J.foot.filter((j) => j >= 0).map((j) => this.mp[j][1]), 1e9);
      if (this.bindFoot > 1e8) this.bindFoot = 0;
      let top = 0; for (const m of tpl.meshes) for (let i = 1; i < m.pos.length; i += 3) top = Math.max(top, m.pos[i]);
      this.height = top || 3.4;
      const h = this.J.head;
      this.faceLocal = h >= 0 ? M.qrot(M.qconj(this.mq[h]), [0, 0, 1]) : [0, 0, 1]; // it faces +Z
      this.topAbove = h >= 0 ? this.height - this.mp[h][1] : 0.5;
      this.headY = h >= 0 ? this.mp[h][1] : 2.8;
      // the two glinting pinpoints in its eyes, in the head's own space
      this.eyesLocal = [];
      const pm = tpl.meshes.find((m) => tpl.materials[m.mat] && /pinpoint/i.test(tpl.materials[m.mat].name));
      if (pm && h >= 0) {
        const sides = [[0, 0, 0, 0], [0, 0, 0, 0]], cx = this.mp[h][0];
        for (let i = 0; i < pm.pos.length; i += 3) { const k = pm.pos[i] < cx + 0.07 ? 0 : 1; sides[k][0] += pm.pos[i]; sides[k][1] += pm.pos[i + 1]; sides[k][2] += pm.pos[i + 2]; sides[k][3]++; }
        const ib = tpl.ibm.subarray(h * 16, h * 16 + 16);
        for (const sd of sides) if (sd[3]) { const v = [sd[0] / sd[3], sd[1] / sd[3], sd[2] / sd[3]]; this.eyesLocal.push([ib[0] * v[0] + ib[4] * v[1] + ib[8] * v[2] + ib[12], ib[1] * v[0] + ib[5] * v[1] + ib[9] * v[2] + ib[13], ib[2] * v[0] + ib[6] * v[1] + ib[10] * v[2] + ib[14]]); }
      }
      // how tall it is when stooped (to fit it under a ceiling)
      this.pose({ pos: [0, 0, 0], yaw: 0, scale: 1, mode: 'stoop', t: 0 });
      this.stoopTop = h >= 0 ? this.mp[h][1] + this.topAbove : this.height;
    }
    fk(rootOff, useE = true) {
      const J = this.tpl.joints;
      for (const j of this.tpl.order) {
        const par = J[j].parent;
        if (par < 0) { M.add(J[j].t, rootOff, this.mp[j]); M.qcopy(J[j].r, this.mq[j]); }
        else { M.qmul(this.mq[par], J[j].r, this.mq[j]); M.add(this.mp[par], M.qrot(this.mq[par], J[j].t), this.mp[j]); }
        if (useE && this.E[j]) M.qmul(this.E[j], this.mq[j], this.mq[j]);
      }
    }
    // p: {pos (feet), yaw (0 faces +Z), scale, look (world point), mode, t, tilt (head to one side)}
    pose(p) {
      const E = this.E, Jn = this.J, t = p.t || 0, mode = p.mode || 'stand';
      E.fill(null);
      const set = (j, q) => { if (j >= 0) E[j] = E[j] ? M.qmul(q, E[j]) : q; };
      const X = (a) => M.qaxis([1, 0, 0], a), Z = (a) => M.qaxis([0, 0, 1], a);
      // almost no movement: slow breath, and every so often a sudden small jerk of the head or a hand
      const k = Math.floor(t * 6), r = M.rng(k * 977 + 41), jerk = r() < 0.14 ? 1 : 0, jx = (r() - 0.5) * jerk, jz = (r() - 0.5) * jerk, jh = r() < 0.5 ? 0 : 1;
      const br = Math.sin(t * 1.05);
      set(Jn.chest, X(0.02 * br));
      for (const j of Jn.fingers) set(j, X(0.25 + 0.15 * Math.sin(t * 0.7 + j)));
      if (mode === 'stoop') {
        // bent under the ceiling: knees forward, back curled, head lifted to see you
        for (let i = 0; i < 2; i++) { set(Jn.thigh[i], X(-1.05)); set(Jn.shin[i], X(1.75)); set(Jn.foot[i], X(-0.6)); }
        set(Jn.spine, X(0.42)); set(Jn.chest, X(0.32)); set(Jn.neck, X(-0.55)); set(Jn.head, X(-0.35));
        for (let i = 0; i < 2; i++) set(Jn.ua[i], X(-0.62 + 0.03 * br));
      } else if (mode === 'under') {
        // face up under the water, long arms reaching up to the surface
        for (let i = 0; i < 2; i++) { set(Jn.ua[i], M.qmul(Z(i ? 0.32 : -0.32), X(-2.55))); set(Jn.fa[i], X(1.15)); set(Jn.hand[i], X(0.5)); }
      }
      set(Jn.hand[jh], X(jx * 0.5));
      // feet on the ground
      this.fk([0, 0, 0]);
      let fy = 1e9; for (const j of Jn.foot) if (j >= 0) fy = Math.min(fy, this.mp[j][1]);
      this.foot = fy < 1e8 ? this.bindFoot - fy : 0;
      const qy = M.qyaw(p.yaw || 0), sc = p.scale || 1, off = [0, this.foot, 0];
      // the head (and some of the neck) turns to whoever it is looking at, its head tipped to one side
      if (p.look && Jn.head >= 0) {
        this.fk(off);
        const hw = M.add(p.pos, M.qrot(qy, M.scale(this.mp[Jn.head], sc)));
        const dm = M.norm(M.qrot(M.qconj(qy), M.sub(p.look, hw))), fm = M.qrot(this.mq[Jn.head], this.faceLocal);
        let q = M.qfromUnit(fm, dm);
        const ang = 2 * Math.acos(M.clamp(q[3], -1, 1)); if (ang > 1.2) q = M.qslerp([0, 0, 0, 1], q, 1.2 / ang);
        set(Jn.neck, M.qslerp([0, 0, 0, 1], q, 0.35));
        set(Jn.head, M.qmul(M.qslerp([0, 0, 0, 1], q, 0.65), Z((p.tilt || 0) + jz * 0.6)));
        set(Jn.head, X(jx * 0.3));
      }
      this.fk(off);
      for (let j = 0; j < this.n; j++) {
        M.add(p.pos, M.qrot(qy, M.scale(this.mp[j], sc)), this.wp[j]);
        M.qmul(qy, this.mq[j], this.wq[j]);
        M.m4compose(this.wp[j], this.wq[j], sc, this.tmp);
        M.m4mul(this.tmp, this.tpl.ibm.subarray(j * 16, j * 16 + 16), this.bones.subarray(j * 16, j * 16 + 16));
      }
      this.sc = sc;
      return this.bones;
    }
    // after pose(): where its eyes are and which way its face looks, in the world
    eyes() {
      const h = this.J.head; if (h < 0) return null;
      const q = this.wq[h], sc = this.sc || 1;
      return { pos: this.eyesLocal.map((l) => M.add(this.wp[h], M.qrot(q, M.scale(l, sc)))), fwd: M.qrot(q, this.faceLocal), head: this.wp[h].slice() };
    }
  }

  V.RoamerPose = RoamerPose;
  V.SiphusPose = SiphusPose;
  V.BloodPose = BloodPose;
  V.SiphusBrain = SiphusBrain;
  V.BloodBrain = BloodBrain;
  V.segDist = segDist;
})(globalThis.V || (globalThis.V = {}));
