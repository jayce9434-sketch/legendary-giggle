// Vorm - VR only. Black loading screen with a tree, then straight into the headset.
(function () {
  'use strict';
  const V = globalThis.V || (globalThis.V = {});
  let M = V.m; // set again after the file check, in case math.js had to be fetched fresh
  const $ = (id) => document.getElementById(id);

  // ---------- settings (kept on this device)
  const DEFAULTS = { name: '', room: 'vorm', height: 0, eyeH: 0, turn: 'snap', handTilt: 0, arm: 1.12, vol: 0.8, vrRes: 0.8, mic: true, color: [9, 9, 9], ver: 2 };
  const S = Object.assign({}, DEFAULTS);
  try { const saved = JSON.parse(localStorage.getItem('vorm.settings') || '{}'); Object.assign(S, saved); if (!saved.ver || saved.ver < 2) { S.arm = Math.max(S.arm || 1, 1.12); S.ver = 2; } } catch (e) {}
  if (!S.name) S.name = 'ВОРМ' + ((Math.random() * 900 + 100) | 0);
  // a room code can ride on the link: .../index.html#myroom
  const hashRoom = (location.hash || '').replace('#', '');
  S.room = hashRoom ? (V.cleanRoom ? V.cleanRoom(hashRoom) : hashRoom.slice(0, 12)) : 'vorm';
  const save = () => { try { localStorage.setItem('vorm.settings', JSON.stringify(S)); } catch (e) {} };

  const app = { S };
  const msg = (t) => { const el = $('msg'); el.textContent = t || ''; el.classList.toggle('hide', !t); };
  // errors never leave you on a silent black screen: what broke is written under the tree, or said in the headset
  const errText = (e) => String((e && (e.message || e.name)) || e || 'unknown error').slice(0, 140);
  addEventListener('error', (e) => { app.lastErr = errText(e.error || e.message); });
  addEventListener('unhandledrejection', (e) => { app.lastErr = errText(e.reason); });
  function oops(where, e) {
    const text = where + ': ' + errText(e);
    console.error('[Vorm] ' + text, e);
    app.errs = app.errs || {};
    if (app.errs[text]) return;
    app.errs[text] = 1; app.lastErr = text;
    if ((app.errShown = (app.errShown || 0) + 1) > 4) return;
    try { app.hud.say('ERROR IN ' + text.toUpperCase().slice(0, 70), 7000); } catch (e2) {}
  }
  // run one part of the game; if it breaks, report it once and carry on without it
  function guard(where, fn, fallback) { try { return fn(); } catch (e) { oops(where, e); return fallback; } }

  // ---------- the loading screen: one still tree on black
  function drawTree() {
    const c = $('tree'), x = c.getContext('2d'), W = c.width, H = c.height;
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    const r = M.rng(1987);
    x.strokeStyle = x.fillStyle = '#b9b2a2';
    x.lineCap = 'round';
    const leaves = [];
    const branch = (px, py, ang, len, w, depth) => {
      const ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len;
      x.lineWidth = w; x.beginPath(); x.moveTo(px, py);
      x.quadraticCurveTo((px + ex) / 2 + (r() - 0.5) * len * 0.25, (py + ey) / 2, ex, ey); x.stroke();
      if (depth <= 0 || len < 6) { leaves.push([ex, ey]); return; }
      const n = depth > 3 ? 2 : 2 + (r() < 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) branch(ex, ey, ang + (r() - 0.5) * 1.3 + (i - (n - 1) / 2) * 0.55, len * (0.66 + r() * 0.14), w * 0.66, depth - 1);
    };
    branch(W / 2, H * 0.92, -Math.PI / 2 + (r() - 0.5) * 0.06, H * 0.2, W * 0.032, 7);
    for (const [lx, ly] of leaves) { x.beginPath(); x.arc(lx, ly, 2.2 + r() * 3.2, 0, Math.PI * 2); x.fill(); }
    x.fillRect(W * 0.3, H * 0.92, W * 0.4, 2); // a strip of ground
  }

  // a download that stalls gives up after 25 s, so the bundled copy is used instead of waiting forever
  function fetchSoon(url) {
    const ac = self.AbortController ? new AbortController() : null;
    const t = setTimeout(() => { if (ac) ac.abort(); }, 25000);
    return fetch(url, Object.assign({ cache: 'no-cache' }, ac ? { signal: ac.signal } : {})).finally(() => clearTimeout(t));
  }
  async function loadRigBytes() {
    try {
      const r = await fetchSoon('Vorm_Rig.glb');
      if (r.ok) { const b = await r.arrayBuffer(); if (new DataView(b).getUint32(0, true) === 0x46546c67) return b; }
    } catch (e) {}
    // fall back to the copy embedded in rig_data.js (used where .glb files cannot be served)
    if (!self.VORM_RIG_B64) {
      await new Promise((res) => { const s = document.createElement('script'); s.src = 'rig_data.js'; s.onload = res; s.onerror = res; document.head.appendChild(s); });
    }
    if (self.VORM_RIG_B64) return V.b64ToBuffer(self.VORM_RIG_B64);
    throw new Error('Could not load Vorm_Rig.glb');
  }

  // ---------- every script has to have run. A missing, cut-off or badly cached file is fetched fresh once;
  // if it still fails, the black screen names the file and says why, instead of a confusing error later on.
  const NEED = {
    'math.js': ['m'], 'glb.js': ['parseGLB', 'buildRig', 'b64ToBuffer'], 'world.js': ['buildWorld'], 'vents.js': ['buildVents'],
    'poolrooms.js': ['buildPoolrooms', 'poolModels'], 'loco.js': ['Loco'], 'rig.js': ['RigPose', 'analyseHands'], 'gfx.js': ['GFX'],
    'tex.js': ['makeTextures', 'nameTag'], 'scene.js': ['Scene'], 'audio.js': ['SFX', 'Sound', 'hitSound'], 'net.js': ['Net', 'cleanRoom'],
    'ui.js': ['Panel', 'Hud'], 'computer.js': ['Computer'], 'owner-public.js':['OWNER_PUBLIC','OWNER_KEY_ID'], 'admin-auth.js':['OwnerAuth'], 'admin.js':['OwnerConsole','OwnerPanel'], 'lines.js': ['MIMIC_LINES'], 'ears.js': ['Ears', 'understand'],
    'mimic.js': ['Interp', 'MonsterPose', 'MimicBrain'], 'monsters.js': ['BloodBrain', 'SiphusBrain', 'RoamerPose'], 'poolgame.js': ['PoolGame'],
  };
  const lacking = () => Object.keys(NEED).filter((f) => NEED[f].some((k) => !V[k]));
  const addScript = (src) => new Promise((res) => { const el = document.createElement('script'); el.src = src; el.onload = () => res(true); el.onerror = () => res(false); document.head.appendChild(el); });
  async function checkFiles() {
    let bad = lacking();
    if (!bad.length) return;
    console.warn('[Vorm] these files did not run, fetching them fresh:', bad.join(', '));
    for (const f of bad) if (!(await addScript(f + '?fresh=' + Date.now()))) await addScript(f);
    M = V.m;
    bad = lacking();
    if (!bad.length) return;
    const why = await Promise.all(bad.map(async (f) => {
      try {
        const r = await fetch(f + '?check=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) return f + ' is missing on the server (' + r.status + ')';
        const t = await r.text();
        try { new Function(t); } catch (e) {
          if (e && (e.name === 'EvalError' || /eval/i.test(e.message || ''))) return f + ' did not run (' + t.length + ' bytes)';
          return f + ' is broken or cut off (' + errText(e) + ', ' + t.length + ' bytes)';
        }
        return f + ' did not run (' + t.length + ' bytes)';
      } catch (e) { return f + ' could not be downloaded'; }
    }));
    throw new Error(why.join('; ') + '. Upload ' + bad.join(', ') + ' again');
  }

  let bootStage = 'starting';
  async function boot() {
    const watch = setTimeout(() => { if (!app.ready) msg('Still loading (' + bootStage + ')' + (app.lastErr ? ' - ' + app.lastErr : '') + '...'); }, 30000);
    try { await bootInner(); }
    catch (e) { console.error(e); msg('Vorm could not load (' + bootStage + '): ' + errText(e)); }
    clearTimeout(watch);
  }
  async function bootInner() {
    bootStage = 'checking files';
    await checkFiles();
    drawTree();
    if (!navigator.xr) { msg('Vorm is VR only. Open this page in the Meta Quest browser.'); return; }
    bootStage = 'graphics';
    let gfx;
    try { gfx = new V.GFX($('c')); } catch (e) { msg('This browser cannot run WebGL2.'); return; }
    bootStage = 'the rig';
    let tpl;
    try { tpl = V.buildRig(await loadRigBytes()); V.analyseHands(tpl); } catch (e) { msg('The rig failed to load: ' + errText(e)); return; }
    await new Promise((r) => setTimeout(r, 20));
    bootStage = 'the maps';
    const world = V.buildWorld(1987);
    const vents = V.buildVents(2);
    const pools = V.buildPoolrooms(3);
    bootStage = 'the textures';
    const scene = new V.Scene(gfx, world, tpl);
    scene.addVents(vents);
    scene.addPool(pools);
    scene.setLevel(1);
    await scene.ready;
    Object.assign(app, { gfx, world, scene, tpl, level: 1, worlds: { 1: world, 2: vents, 3: pools } });
    setupLevels();
    app.die = (now, kind) => die(now, kind);
    app.mimicReact = (k) => mimicReact(k);
    Object.assign(app, { goLevel, startDoor, startGray: (now) => startGray(now), startCopy: (now) => startCopy(now), startFifth: (now) => startFifth(now) });
    bootStage = 'the mimic';
    await loadMimic();
    bootStage = 'the monsters';
    await loadMonsters();
    await loadRoamer();
    bootStage = 'the player';
    app.localRig = new V.RigPose(tpl);
    scene.setHeadJoints('vorm', app.localRig.headSet);
    app.localRig.setHandTilt(S.handTilt);
    app.loco = new V.Loco(world);
    if (S.eyeH) app.loco.eyeH = S.eyeH;
    app.loco.heightOffset = S.height; app.loco.armScale = S.arm;
    app.sound = new V.Sound(); app.sound.vol = S.vol;
    app.panel = new V.Panel(gfx, app);
    app.owner = new V.OwnerConsole(app); app.ownerPanel = new V.OwnerPanel(gfx, app, app.owner);
    app.ownerHud = new V.Hud(gfx);
    app.ownerWarpRequest = ownerWarpRequest;
    app.hud = new V.Hud(gfx);
    app.remoteRigs = new Map();
    app.computer = new V.Computer(app);
    try { localStorage.removeItem('vorm.badges'); } catch (e) {} // badges are gone
    app.ears = new V.Ears();
    bootStage = 'the microphone';
    await app.ears.request(); app.ears.setEnabled(S.mic !== false); // asks for the microphone here, on the black screen, not inside VR
    bootStage = 'multiplayer';
    startNet(); // after the microphone, so voice chat has it from the first connection
    app.ready = true; bootStage = 'starting VR';
    if (V.TEST_MODE) V.app = app;
    let ok = false;
    try { ok = await navigator.xr.isSessionSupported('immersive-vr'); } catch (e) {}
    if (!ok) { msg('Vorm is VR only. Open this page in the Meta Quest browser.'); return; }
    goIn();
  }


  // ---------- the mimic's body, its true form and its voice
  async function loadBytes(file, b64name, script) {
    try { const r = await fetchSoon(file); if (r.ok) { const b = await r.arrayBuffer(); if (b.byteLength > 12 && new DataView(b).getUint32(0, true) === 0x46546c67) return b; } } catch (e) {}
    if (!self[b64name] && script) await new Promise((res) => { const s = document.createElement('script'); s.src = script; s.onload = res; s.onerror = res; document.head.appendChild(s); });
    return self[b64name] ? V.b64ToBuffer(self[b64name]) : null;
  }
  async function loadMimic() {
    app.mimicRig = new V.RigPose(app.tpl);
    app.lines = V.MIMIC_LINES.map((l) => Object.assign({}, l));
    app.lineBuf = {};
    app.brains = { 1: new V.MimicBrain(app.worlds[1], app.lines), 2: new V.MimicBrain(app.worlds[2], app.lines), 3: new V.MimicBrain(app.worlds[3], app.lines) };
    app.brains[2].timer = 70 + Math.random() * 40; // down in the vents it shows up sooner
    app.brains[3].timer = 90 + Math.random() * 50;
    app.brain = app.brains[1];
    app.mimV = new V.Interp(29, [3, 10, 17]);
    app.mimQ = new V.Interp(12, [], [3]);
    app.seen = { line: '', screech: '', kill: '', xT: 0 };
    app.evSeen = {};
    app.sfxBytes = await Promise.all(Object.values(V.SFX).map((f) => fetch(f).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)));
    app.lineBytes = await Promise.all(app.lines.map((l) => fetch(l.file).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)));
    try {
      const mb = await loadBytes('Mimic.glb', 'VORM_MIMIC_B64', 'mimic_data.js');
      if (mb) {
        app.monTpl = V.buildRig(mb);
        await app.scene.addRig('monster', app.monTpl);
        app.monPose = new V.MonsterPose(app.monTpl, V.extractClip(mb, app.monTpl, 'idle'));
        app.monScale = 2.5 / app.monPose.height;
        app.monScales = { 1: 2.5 / app.monPose.height, 2: 1.95 / app.monPose.height, 3: 2.35 / app.monPose.height }; // it has to fit in the ducts and the arches
      }
    } catch (e) { app.monPose = null; }
  }
  // Blood (a statue-like thing with no skeleton) and Siphus (four legs, no animations)
  // the watchers' body (vents and Poolrooms)
  async function loadRoamer() {
    try {
      const rb = await loadBytes('Roamer.glb', 'VORM_ROAMER_B64', 'roamer_data.js');
      if (!rb) return;
      app.roamTpl = V.buildRig(rb);
      if (!app.roamTpl.joints || app.roamTpl.joints.length < 2) return;
      await app.scene.addRig('roamer', app.roamTpl);
      app.roamPose = new V.RoamerPose(app.roamTpl);
    } catch (e) { app.roamPose = null; console.warn('[Vorm] Roamer did not load', e); }
  }
  async function loadMonsters() {
    const s1 = new V.SiphusBrain(app.worlds[3]);
    app.mons = { 1: { blood: new V.BloodBrain(app.worlds[1], 1) }, 2: { blood: new V.BloodBrain(app.worlds[2], 2) }, 3: { blood: new V.BloodBrain(app.worlds[3], 3), siphus: s1, siphus2: new V.SiphusBrain(app.worlds[3], s1.pos) } };
    app.bloodI = new V.Interp(7, [], [4]); app.siphI = new V.Interp(8, [], [3]); app.siphI2 = new V.Interp(8, [], [3]);
    app.monSeen = { bseq: null, xT: 0 };
    try {
      const bb = await loadBytes('Blood.glb', 'VORM_BLOOD_B64', 'blood_data.js');
      if (bb) {
        app.bloodTpl = V.buildRig(bb); await app.scene.addRig('blood', app.bloodTpl);
        if (app.bloodTpl.joints.length > 1) { app.bloodPose = new V.BloodPose(app.bloodTpl); app.bloodH = app.bloodPose.height; }
        else app.bloodH = app.bloodTpl.bounds ? app.bloodTpl.bounds.hi[1] : 5.9; // an old model with no skeleton still works
      }
    } catch (e) { app.bloodTpl = null; }
    try {
      const sb = await loadBytes('Siphus.glb', 'VORM_SIPHUS_B64', 'siphus_data.js');
      if (sb) {
        app.siphTpl = V.buildRig(sb); await app.scene.addRig('siphus', app.siphTpl);
        app.siphPose = new V.SiphusPose(app.siphTpl); app.siphScale = 1.85 / app.siphPose.height;
        app.mons[3].siphus.strideW = app.mons[3].siphus2.strideW = app.siphPose.stride * app.siphScale;
      }
    } catch (e) { app.siphPose = null; }
    // what you see when one of them gets you
    app.scareMakers = {
      siphus: (target, yaw, e, headW) => {
        if (!app.siphPose) return [];
        target = M.addScaled(target, M.norm(M.sub(target, headW)), 0.25 + 1.0 * app.siphScale); // its mouth, not its head, in your face
        const sc = app.siphScale, args = { pos: [0, 0, 0], yaw, phase: e * 1.5, run: 1, speed: 1, t: e * 3, scale: sc, lunge: 1, sweep: Math.sin(e * 40) * 0.3 };
        app.siphPose.pose(args); const hp = app.siphPose.headPos();
        args.pos = [target[0] - hp[0], target[1] - hp[1] - 0.1, target[2] - hp[2]];
        return [{ bones: app.siphPose.pose(args), set: 'siphus', tint: [0.8, 0.75, 0.72] }];
      },
      pike: (target, yaw, e, headW) => { const f = M.norm(M.sub(target, headW)), c = M.addScaled(headW, f, 0.32 + 0.4 * 1.7); app.scarePike = M.m4compose(c, M.qmul(M.qyaw(yaw + Math.sin(e * 47) * 0.18), M.qaxis([1, 0, 0], Math.sin(e * 31) * 0.1)), 1.7, app.scarePike || new Float32Array(16)); return []; },
    };
  }
  // in the dark levels, monsters are only as bright as the lights near them
  function litTint(p, t) {
    const W = app.world; if (!W.lightAt || app.level === 1) return t;
    const l = W.lightAt([p[0], (p[1] || 0) + 1.2, p[2]]);
    return [t[0] * (0.22 + l[0] * 0.85), t[1] * (0.22 + l[1] * 0.85), t[2] * (0.22 + l[2] * 0.85)];
  }
  // ---------- Blood and Siphus, every frame: the headset in charge of this level runs them, everyone draws them
  function monstersFrame(now, dt, live, ar, headW, headQW, players, xtra) {
    const lv = app.level, mo = app.mons[lv], out = [];
    let bq = null, sq = null, sq2 = null;
    if (live) {
      const o = {hidden:!!mo.adminHidden};
      if (mo.blood) { mo.blood.update(dt, players); bq = mo.blood.packet(); o.b = bq; }
      if (mo.siphus && !mo.adminHidden) { mo.siphus.update(dt); sq = mo.siphus.packet(); o.s = sq; }
      if (mo.siphus2 && !mo.adminHidden) { mo.siphus2.update(dt); sq2 = mo.siphus2.packet(); o.s2 = sq2; }
      xtra.mo = o; app.monWasLive = true;
    } else {
      const r = ar && ar.x && ar.x.lv === lv ? ar.x.mo : null;
      if (r && ar.xT !== app.monSeen.xT) { app.monSeen.xT = ar.xT; if (r.b) app.bloodI.push(ar.xT, r.b); if (r.s) app.siphI.push(ar.xT, r.s); if (r.s2) app.siphI2.push(ar.xT, r.s2); }
      bq = r && r.b ? (r.b[0] ? app.bloodI.sample(90) : r.b) : null; sq = r && r.s ? app.siphI.sample() : null; sq2 = r && r.s2 ? app.siphI2.sample() : null;
      // whoever takes over carries on from where it was
      if (r) { mo.adminHidden=!!r.hidden; if (mo.blood && r.b) mo.blood.adopt(r.b); if (mo.siphus && r.s) mo.siphus.adopt(r.s); if (mo.siphus2 && r.s2) mo.siphus2.adopt(r.s2); }
      app.monWasLive = false;
    }
    // Blood
    if (bq && bq[0] > 0 && app.bloodTpl) {
      const seq = Math.round(bq[5]), pos = [bq[1], bq[2], bq[3]], st = Math.round(bq[0]);
      if (app.monSeen.bseq !== seq) { app.monSeen.bseq = seq; mimicReact('blood'); app.bloodScream && app.bloodScream.stop(); app.bloodScream = app.sound.screamAt([pos[0], pos[1] + 1.8, pos[2]]); app.bloodScreamT = now; app.bloodLast = pos.slice(); app.bloodGone = false; }
      if (app.bloodScream) app.bloodScream.move([pos[0], pos[1] + 1.8, pos[2]]);
      if (st === 2 && now - app.bloodScreamT > 3300) { app.bloodScream = app.sound.screamAt([pos[0], pos[1] + 1.8, pos[2]]); app.bloodScreamT = now; }
      // footsteps: a lot of them, fast
      if (app.bloodLast && st === 2) { app.bloodDist = (app.bloodDist || 0) + Math.hypot(pos[0] - app.bloodLast[0], pos[2] - app.bloodLast[2]); if (app.bloodDist > 1.7) { app.bloodDist = 0; app.sound.stepAt(pos, 1.3, 0.95); } }
      app.bloodLast = pos.slice();
      const dh = Math.hypot(pos[0] - headW[0], pos[2] - headW[2]);
      // it got to you: it's gone, and so is your breath for a moment
      if (st === 2 && dh < 1.25 && !app.bloodGone) { app.bloodGone = true; setTimeout(() => mimicReact('blood_gone'), 600); app.bite = { t0: now, a0: 0.75, a: 0.75, ms: 800 }; app.buzz(0, 1, 260); app.buzz(1, 1, 260); app.shake = 0.6; setTimeout(() => { if (!app.dead) app.shake = 0; }, 350); if (app.bloodScream) { app.bloodScream.stop(); app.bloodScream = null; } }
      if (!app.bloodGone) {
        const H = lv === 3 ? 2.6 : lv === 2 ? 1.95 : 3.1, sc = H / (app.bloodH || 5.9); // folded down to fit in the ducts
        let bones;
        if (app.bloodPose) {
          // its legs scuttle as fast as it moves; when it has just appeared it rears up, twitching, and stares
          const moved = app.bloodPrevP ? Math.hypot(pos[0] - app.bloodPrevP[0], pos[2] - app.bloodPrevP[2]) : 0;
          app.bloodPrevP = pos.slice(); app.bloodT = (app.bloodT || 0) + dt;
          app.bloodPh = (app.bloodPh || 0) + Math.min(dt * 6, moved * 0.5 / (app.bloodPose.stride * sc));
          app.bloodRear = (app.bloodRear || 0) + ((st === 1 ? 1 : 0) - (app.bloodRear || 0)) * Math.min(1, dt * 8);
          bones = new Float32Array(app.bloodPose.pose({ pos, yaw: bq[4], scale: sc, phase: app.bloodPh, run: st === 2 ? 1 : 0, rear: app.bloodRear, t: app.bloodT, look: headW }));
        } else {
          const jit = st === 1 ? 0.05 : 0.025, q = M.qmul(M.qyaw(bq[4] + (Math.random() - 0.5) * jit * 2), M.qaxis([1, 0, 0], st === 2 ? 0.2 : (Math.random() - 0.5) * 0.08));
          bones = M.m4compose([pos[0] + (Math.random() - 0.5) * jit, pos[1], pos[2] + (Math.random() - 0.5) * jit], q, sc, app.bloodBones || (app.bloodBones = new Float32Array(16)));
        }
        out.push({ bones, set: 'blood', tint: litTint(pos, [0.9, 0.82, 0.8]) });
        threat(dh);
      }
    } else if (app.bloodScream && (!bq || !bq[0])) { app.bloodScream.stop(); app.bloodScream = null; }
    // the two Siphus
    const drawSiphus = (q, key) => {
      if (!q || !app.siphPose) return;
      const sc = app.siphScale, args = { pos: [q[0], q[1], q[2]], yaw: q[3], phase: q[4], run: q[5], sweep: q[6], speed: q[7], t: (app['siphT' + key] = (app['siphT' + key] || 0) + dt), scale: sc };
      const bones = app.siphPose.pose(args);
      out.push({ bones: new Float32Array(bones), set: 'siphus', tint: litTint(args.pos, [1, 1, 1]) });
      const step = Math.floor(q[4] * 2), sk = 'siphStep' + key;
      if (app[sk] !== undefined && step !== app[sk] && q[7] > 0.3) { const ft = app.siphPose.feet(sc); app.sound.stepAt(ft[step % 2 ? 1 : 0] || args.pos, q[5] > 0.5 ? 1.4 : 0.9, 0.78); app.sound.stepAt(ft[step % 2 ? 2 : 3] || args.pos, q[5] > 0.5 ? 1.2 : 0.7, 0.72); }
      app[sk] = step;
      const d = M.dist(args.pos, headW);
      threat(d + 2);
      if (d < 18 && now - (app.siphHeardT || -1e9) > 45000) { app.siphHeardT = now; mimicReact('steps'); }
      if (d < 9 && now - (app.siphWarnT || -1e9) > 30000) { app.siphWarnT = now; mimicReact('siphus'); }
      // it can't find you; you can only walk into it
      if (!app.dead && !app.trans && d < 6 && [headW, app.loco.handW[0], app.loco.handW[1]].some((p) => app.siphPose.touches(p, sc))) { die(now, 'siphus'); }
    };
    drawSiphus(sq, 1); drawSiphus(sq2, 2);
    return out;
  }
  // decode the voicelines once sound is allowed to start
  function decodeLines() {
    const c = app.sound.ctx; if (!c || app.decoded) return;
    app.decoded = true;
    app.lines.forEach((l, i) => {
      const b = app.lineBytes[i]; if (!b) return;
      c.decodeAudioData(b.slice(0)).then((buf) => { app.lineBuf[l.id] = buf; l.dur = buf.duration; }).catch(() => {});
    });
    Object.keys(V.SFX).forEach((name, i) => {
      const b = app.sfxBytes && app.sfxBytes[i]; if (!b) return;
      c.decodeAudioData(b.slice(0)).then((buf) => app.sound.loaded(name, buf)).catch(() => {});
    });
  }
  const solidTex = (col) => { const c = V.canvas(4, 4), x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 4, 4); return app.gfx.texture(c, { mips: false, clamp: true }); };

  // ---------- getting into the headset
  // Browsers only open VR from a press, so: try straight away (works when the page was opened
  // from inside VR), let the browser offer its own VR prompt where it can, and otherwise any
  // press anywhere on the black screen goes in. No buttons, no menu.
  let granted = false, pressArmed = false;
  if (navigator.xr && navigator.xr.addEventListener) navigator.xr.addEventListener('sessiongranted', () => { granted = true; if (app.ready && !app.vr) enterVR(); });
  async function goIn() {
    if (app.vr) return;
    if (await enterVR(true)) return;
    if (navigator.xr.offerSession && !app.offered) {
      app.offered = true;
      navigator.xr.offerSession('immersive-vr', sessionOpts()).then((s) => startSession(s)).catch(() => {});
    }
    armPress();
  }
  function armPress() {
    if (pressArmed) return;
    pressArmed = true;
    const go = () => { if (!app.vr && app.ready) enterVR(false); };
    addEventListener('pointerdown', go);
    addEventListener('keydown', go);
    $('tree').style.cursor = 'pointer';
  }
  const sessionOpts = () => ({ requiredFeatures: ['local-floor'], optionalFeatures: ['bounded-floor'] });
  async function enterVR(quiet) {
    if (app.vr || app.starting) return !!app.vr;
    app.starting = true;
    if (!quiet) app.sound.start();
    let session = null;
    try { session = await navigator.xr.requestSession('immersive-vr', sessionOpts()); }
    catch (e) {
      try { session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); } catch (e2) { session = null; }
    }
    app.starting = false;
    if (!session) return false;
    await startSession(session);
    return true;
  }
  async function startSession(session) {
    if (app.vr) { session.end(); return; }
    const gl = app.gfx.gl;
    try { await gl.makeXRCompatible(); } catch (e) {}
    let layer;
    try { layer = new XRWebGLLayer(session, gl, { antialias: false, depth: true, framebufferScaleFactor: S.vrRes }); }
    catch (e) { layer = new XRWebGLLayer(session, gl); }
    session.updateRenderState({ baseLayer: layer, depthNear: 0.03, depthFar: 900 });
    try { if ('fixedFoveation' in layer) layer.fixedFoveation = 1; } catch (e) {}
    let ref, floorShift = 0;
    try { ref = await session.requestReferenceSpace('local-floor'); }
    catch (e) { ref = await session.requestReferenceSpace('local'); floorShift = null; } // floor unknown: guessed from your first head height
    app.vr = { session, ref, floorShift, last: 0, prevButtons: [[], []], snapArmed: true, fails: 0 };
    app.cal = { start: null, samples: [] };
    app.loco.frozen = true;
    session.addEventListener('end', () => {
      app.vr = null; app.loco.initialised = false; armPress();
      if (app.crashed) msg('Vorm stopped: ' + app.crashed + '. Press to try again.');
    });
    // frames first, so you always see the game; nothing below can stop them
    session.requestAnimationFrame(xrFrame);
    guard('height', () => app.hud.say('Stand up straight and look ahead... measuring your height', 2400));
    // sound needs a press to start; a trigger pull in VR counts
    const sound = () => {
      guard('sound', () => app.sound.start());
      guard('sound lines', () => decodeLines());
      guard('microphone', () => { if (app.sound.ctx) app.ears.attach(app.sound.ctx); });
      guard('mimic voice', () => { if (app.sound.ctx) app.sound.mimicSetup(); });
    };
    sound();
    guard('ambience', () => app.sound.setAmbience(app.level === 2 ? 3 : 2));
    session.addEventListener('select', sound);
    session.addEventListener('visibilitychange',()=>{
      if (session.visibilityState!=='visible' || app.vr?.session!==session) return;
      sound();
      if (S.mic && app.ears.stream && !app.ears.stream.getAudioTracks().some(t=>t.readyState==='live')) {
        app.ears.reconnect(app.sound.ctx).then(ok=>{if(ok && S.mic)app.net.setMic(true);}).catch(()=>{app.ears.status='Mic unavailable';});
      }
    });
  }

  // ---------- settings actions (used by the VR panel)
  Object.assign(app, {
    setHeight(v) { S.height = M.clamp(Math.round(v * 100) / 100, -0.3, 0.45); app.loco.heightOffset = S.height; save(); if (app.vr) app.loco.spawnHere = true; },
    cycleTurn(d) { const o = ['snap', 'smooth', 'off']; S.turn = o[(o.indexOf(S.turn) + d + 3) % 3]; save(); },
    setHandTilt(v) { S.handTilt = M.clamp(v, -40, 40); app.localRig.setHandTilt(S.handTilt); save(); },
    setArm(v) { S.arm = M.clamp(Math.round(v * 100) / 100, 0.8, 1.3); app.loco.armScale = S.arm; save(); },
    setVol(v) { S.vol = M.clamp(Math.round(v * 10) / 10, 0, 1); app.sound.setVolume(S.vol); save(); },
    // from the computer
    joinRoom(code) {
      S.room = V.cleanRoom(code); save(); if(app.owner)app.owner.changeRoom(); app.ownerWarp=null; stopOwnerAudio(true);
      try { history.replaceState(null, '', '#' + S.room); } catch (e) {}
      if (app.net) app.net.stop();
      app.remoteRigs.clear(); app.evSeen = {}; app.myEvents = []; app.ears.clearConversation();
      app.lastAuth = null; app.lastPk = null; app.lastMimHead = null; app.speechPeers = [];
      app.mimV.clear(); app.mimQ.clear(); app.seen.ak = null;
      for (const b of Object.values(app.brains)) { b.vanish(app.simT || 0, false); b.seenSpeech.clear(); b.mem = Object.create(null); b.grudge = {}; }
      startNet();
      app.hud.say('Joining room ' + S.room.toUpperCase(), 2500);
    },
    setName(n) { S.name = String(n).toUpperCase().slice(0, 12); save(); app.net.setProfile(S.name, colorHex(S.color)); app.panel.dirty = true; },
    setColor(rgb) { S.color = rgb.map((v) => M.clamp(v | 0, 0, 9)); save(); app.net.setProfile(S.name, colorHex(S.color)); },
    setMic(on) { S.mic = !!on; save(); app.ears.setEnabled(S.mic);
      if (S.mic && !app.ears.stream?.getAudioTracks().some(t=>t.readyState==='live')) {
        app.ears.reconnect(app.sound.ctx).then(ok=>{ if(ok && S.mic) app.net.setMic(true); }).catch(()=>{app.ears.status='Mic unavailable';});
      }
      if (!S.mic) app.myEvents = []; app.net.setMic(S.mic); app.panel.dirty = true; if (app.computer) app.computer.drawKeys(); },
    respawn() { if (app.vr) app.loco.spawn(app.world.spawn[0], app.world.spawn[2], app.world.spawnYaw || 0, app.headL); },
    recalibrate() { if (app.vr) { app.cal = { start: null, samples: [] }; app.loco.frozen = true; app.hud.say('Stand up straight and look ahead... measuring your height', 2400); } },
  });

  // ---------- networking
  function startNet() {
    app.net = new V.Net({
      room: S.room, name: S.name, color: colorHex(S.color),
      micStream: () => app.ears && app.ears.stream, micOn: S.mic !== false,
      onTrack: (id, st) => app.sound.voiceAdd(id, st), onUntrack: (id) => app.sound.voiceDrop(id),
      onStatus: () => { app.panel.dirty = true; },
      onLeave: (id) => app.remoteRigs.delete(id),
    });
    app.net.start();
  }

  // pose array that goes over the network
  const poseBuf = new Array(29).fill(0);
  function packPose(head, headQ, hands, fingers, scale, vr) {
    const p = poseBuf;
    p[0] = head[0]; p[1] = head[1]; p[2] = head[2]; p[3] = headQ[0]; p[4] = headQ[1]; p[5] = headQ[2]; p[6] = headQ[3];
    for (let i = 0; i < 2; i++) {
      const b = 7 + i * 7; p[b] = hands[i].pos[0]; p[b + 1] = hands[i].pos[1]; p[b + 2] = hands[i].pos[2];
      p[b + 3] = hands[i].q[0]; p[b + 4] = hands[i].q[1]; p[b + 5] = hands[i].q[2]; p[b + 6] = hands[i].q[3];
    }
    p[21] = fingers[0][0]; p[22] = fingers[0][1]; p[23] = fingers[0][2]; p[24] = fingers[1][0]; p[25] = fingers[1][1]; p[26] = fingers[1][2];
    p[27] = scale; p[28] = vr ? 1 : 0;
    return p;
  }

  // remote players to draw this frame (everyone wears the rig's own colours)
  function remotePlayers(dt, camPos, camRight) {
    const list = [], tags = [], infos = [], all = [];
    app.net.tick();
    const tnow = performance.now();
    for (const [id, r] of app.net.remotes) {
      const p = r.sample();
      if (!p) continue;
      if (tnow - r.last < 3000 && p[28] === 1) all.push({ id, r });
      const here = ((r.x && r.x.lv) || 1) === app.level;
      app.sound.voicePos(id, [p[0], p[1], p[2]], here); // their voice comes from their head (silent on the other level)
      if (!here) continue; // somewhere else (the other level)
      let e = app.remoteRigs.get(id);
      if (!e) { e = { rig: new V.RigPose(app.tpl), tag: null, tagName: '' }; app.remoteRigs.set(id, e); }
      // during the grey event everyone is frozen where they stood (only their heads turn to you)
      const ph = grayPhase(tnow), live = poseArgs(p);
      if (ph === 2) { if (!e.frozen) e.frozen = live; } else e.frozen = null;
      const use = e.frozen || live, lq = ph === 2 ? lookAt(use.head, camPos) : null;
      e.rig.pose(Object.assign({}, use, { lookQ: lq, dt: e.frozen ? 1e-6 : dt }));
      list.push({ rig: e.rig, tint: tintOf(r.color), faceBlack: faceBlackAmt(tnow), headFwd: M.qrot(lq || use.headQ, [0, 0, -1]) });
      // what the mimic knows about this player
      const head = [p[0], p[1], p[2]], hands = [[p[7], p[8], p[9]], [p[14], p[15], p[16]]];
      let speed = 0, handSpeed = 0;
      if (e.prev && dt > 0) { speed = Math.hypot(head[0] - e.prev.head[0], head[2] - e.prev.head[2]) / dt; handSpeed = Math.max(M.dist(hands[0], e.prev.hands[0]), M.dist(hands[1], e.prev.hands[1])) / dt; }
      e.prev = { head, hands };
      const xs = r.x || {}, evs = [];
      // Keep events available until the authoritative brain actually consumes them.
      // All clients receive the same sender ID from their connection, not from speech payloads.
      for (const ev of (Array.isArray(xs.e) ? xs.e.slice(-12) : [])) {
        if (!ev || !Number.isInteger(ev.s) || ev.s < 1) continue;
        const a = M.clamp(Number(ev.a) || 0, 0, 20000) + Math.max(0, tnow - (r.xt || tnow));
        if (a > 16000) continue;
        const vec = (arr,n) => Array.isArray(arr) && arr.length === n && arr.every(x => typeof x === 'number' && Number.isFinite(x)) ? arr : null;
        evs.push({ seq:ev.s, intents:Array.isArray(ev.i) ? ev.i.filter(k=>typeof k==='string' && k.length<32).slice(0,32):['speech'],
          sev:M.clamp(ev.v|0,0,2), dur:M.clamp(+ev.d||.5,0,11), peak:M.clamp(+ev.p||.05,0,1), age:a,
          to:ev.to === 'mimic' || ev.to === 'other' ? ev.to : null, head:vec(ev.h,3), headQ:vec(ev.q,4) });
      }
      if (tnow - r.last < 4500 && p[28] === 1) infos.push({ id, name:r.name, color:r.color, local:false, head, headQ:M.qnorm([p[3],p[4],p[5],p[6]]), hands,
        speed:Math.min(speed,20), handSpeed:Math.min(handSpeed,30), talking:xs.v===1 && tnow-(r.xt||tnow)<1100, events:evs });
      if (!e.tag || r.tagDirty || e.tagName !== r.name) {
        const c = V.nameTag(r.name, '#f2efe4');
        if (e.tag) app.gfx.updateTexture(e.tag, c); else e.tag = app.gfx.texture(c, { mips: false, clamp: true });
        e.tagName = r.name; r.tagDirty = false;
      }
      const d = M.dist(camPos, [p[0], p[1], p[2]]);
      if (d < 40) tags.push({ tex: e.tag, pos: [use.head[0], use.head[1] + 0.32, use.head[2]], right: camRight, up: [0, 1, 0], w: 0.56, h: 0.14, alpha: M.clamp((40 - d) / 10, 0, 1) });
    }
    return { list, tags, infos, all };
  }
  // network pose array -> what RigPose wants
  function poseArgs(p) {
    return { head: [p[0], p[1], p[2]], headQ: M.qnorm([p[3], p[4], p[5], p[6]]), hands: [{ pos: [p[7], p[8], p[9]], q: M.qnorm([p[10], p[11], p[12], p[13]]) }, { pos: [p[14], p[15], p[16]], q: M.qnorm([p[17], p[18], p[19], p[20]]) }], fingers: [[p[21], p[22], p[23]], [p[24], p[25], p[26]]], scale: M.clamp(p[27], 0.15, 0.8) };
  }
  // player colour (#rrggbb) -> rig tint; the old default colours mean "the rig's own colours"
  function tintOf(c) {
    if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c) || /^#(ffffff|e8e2d0|d8d0c0)$/i.test(c)) return null;
    return [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
  }
  const colorHex = (rgb) => '#' + rgb.map((v) => Math.round((M.clamp(v, 0, 9) / 9) * 255).toString(16).padStart(2, '0')).join('');
  app.colorHex = colorHex;
  // grey event: 1 = faces going black (10 s before), 2 = the event (15 s)
  function grayPhase(now) { const g = app.ev && app.ev.gray; if (!g) return 0; return now - g.t0 < 10000 ? 1 : 2; }
  function faceBlackAmt(now) { const g = app.ev && app.ev.gray; return g ? Math.min(1, (now - g.t0) / 600) : 0; }
  // a head at `from` turned to look straight at `to`
  function lookAt(from, to) {
    const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
    return M.qmul(M.qyaw(Math.atan2(-dx, -dz)), M.qaxis([1, 0, 0], Math.atan2(dy, Math.hypot(dx, dz))));
  }

  const view = new Float32Array(16), vpm = new Float32Array(16);
  const xrProj = new Float32Array(16), rigM = new Float32Array(16), tmpM = new Float32Array(16);
  app.headL = [0, 1.6, 0];
  function xrFrame(t, frame) {
    const vr = app.vr; if (!vr) return;
    frame.session.requestAnimationFrame(xrFrame);
    try { frameBody(t, frame, vr); vr.fails = 0; }
    catch (e) {
      oops('frame', e);
      // a broken frame every time: leave VR so the error shows on the black screen instead of endless loading dots
      if (++vr.fails > 90) { app.crashed = errText(e); try { frame.session.end(); } catch (e2) {} }
    }
  }
  function frameBody(t, frame, vr) {
    const session = frame.session;
    const dt = vr.last ? Math.min(0.05, (t - vr.last) / 1000) : 1 / 72; vr.last = t;
    const G = app.gfx, gl = G.gl, L = app.loco;
    G.time = t / 1000;
    const pose = frame.getViewerPose(vr.ref);
    if (!pose) return;
    const hp = pose.transform.position, ho = pose.transform.orientation;
    if (vr.floorShift === null) vr.floorShift = 1.55 - hp.y; // 'local' space: assume you started standing
    const fs = vr.floorShift;
    const headL = (app.headL = [hp.x, hp.y + fs, hp.z]);
    const headQL = (app.headQL=[ho.x, ho.y, ho.z, ho.w]);

    // controllers
    const hands = [{ pos: [0, 0, 0], q: [0, 0, 0, 1], ok: false }, { pos: [0, 0, 0], q: [0, 0, 0, 1], ok: false }];
    const rays = [null, null], pads = [null, null];
    for (const src of session.inputSources) {
      const i = src.handedness === 'left' ? 0 : src.handedness === 'right' ? 1 : -1;
      if (i < 0) continue;
      if (src.gripSpace) {
        const gp = frame.getPose(src.gripSpace, vr.ref);
        if (gp) { const p = gp.transform.position, o = gp.transform.orientation; hands[i] = { pos: [p.x, p.y + fs, p.z], q: [o.x, o.y, o.z, o.w], ok: true }; }
      }
      if (src.targetRaySpace) {
        const rp = frame.getPose(src.targetRaySpace, vr.ref);
        if (rp) { const p = rp.transform.position, o = rp.transform.orientation; rays[i] = { pos: [p.x, p.y + fs, p.z], q: [o.x, o.y, o.z, o.w] }; }
      }
      pads[i] = src.gamepad || null;
      vr.src = vr.src || []; vr.src[i] = src;
    }
    // keep last known hand pose if tracking drops for a moment
    vr.lastHands = vr.lastHands || [null, null];
    for (let i = 0; i < 2; i++) { if (hands[i].ok) vr.lastHands[i] = hands[i]; else if (vr.lastHands[i]) hands[i] = Object.assign({}, vr.lastHands[i], { ok: false }); else hands[i].pos = [headL[0] + (i ? 0.2 : -0.2), headL[1] - 0.6, headL[2] - 0.2]; }

    // buttons: fingers, menu toggle, turning, clicking the panel
    const btn = (i, b) => { const g = pads[i]; return g && g.buttons[b] ? g.buttons[b] : { pressed: false, touched: false, value: 0 }; };
    const edge = (i, b) => { const now = btn(i, b).pressed, was = !!vr.prevButtons[i][b]; vr.prevButtons[i][b] = now; return now && !was; };
    const fingers = [0, 1].map((i) => {
      const trig = btn(i, 0), grip = btn(i, 1);
      const thumb = btn(i, 3).touched || btn(i, 4).touched || btn(i, 5).touched || btn(i, 4).pressed || btn(i, 5).pressed || btn(i, 3).pressed;
      return [Math.max(trig.value, trig.touched ? 0.25 : 0), grip.value, thumb ? 1 : 0];
    });
    app.grip = [fingers[0][1], fingers[1][1]];
    vr.fing = vr.fing || [[0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) vr.fing[i][k] += (fingers[i][k] - vr.fing[i][k]) * Math.min(1, dt * 18);
    if (edge(0, 3)) { if(app.ownerPanel.open) app.ownerPanel.open=false; else {app.panel.toggle(headL, headQL);app.panel.dirty=true;} }
    if(edge(1,3)&&app.owner.unlocked){app.panel.open=false;app.ownerPanel.toggle(headL,headQL);}
    const rightClick = edge(1, 0);
    edge(0, 0);
    // turning on the right stick (skipped while the menu is open)
    const ax = pads[1] && pads[1].axes ? (pads[1].axes.length >= 4 ? pads[1].axes[2] : pads[1].axes[0]) : 0;
    if (!app.panel.open && !app.ownerPanel.open && L.initialised) {
      if (S.turn === 'snap') {
        if (Math.abs(ax) > 0.75 && vr.snapArmed) { L.turn(ax > 0 ? -Math.PI / 4 : Math.PI / 4, headL); vr.snapArmed = false; }
        if (Math.abs(ax) < 0.35) vr.snapArmed = true;
      } else if (S.turn === 'smooth' && Math.abs(ax) > 0.2) L.turn(-ax * 2.4 * dt, headL, true);
    }

    // height measurement (first seconds in VR, or from the menu)
    if (!L.initialised) L.spawn(app.world.spawn[0], app.world.spawn[2], app.world.spawnYaw || 0, headL);
    if (app.cal) {
      if (app.cal.start === null) app.cal.start = t;
      app.cal.samples.push(headL[1]);
      if (t - app.cal.start > 1800 && app.cal.samples.length > 20) {
        const sm = app.cal.samples.slice().sort((a, b) => a - b), med = sm[(sm.length * 0.6) | 0];
        const eyeH = M.clamp(med, 0.9, 2.1);
        S.eyeH = eyeH; save(); L.eyeH = eyeH;
        const hw = L.toWorld(headL);
        L.spawn(hw[0], hw[2], L.rigYaw, headL);
        L.frozen = false; app.cal = null;
        app.hud.say(`Height measured (${Math.round(eyeH * 100)} cm eyes). Click the left stick for settings.`, 4500);
      }
    }
    if (L.spawnHere) { const hw = L.toWorld(headL); L.spawn(hw[0], hw[2], L.rigYaw, headL); L.spawnHere = false; }

    guard('owner commands',()=>{const n=performance.now();app.owner.poll(n);app.owner.drain(n,ownerApply);ownerWarpFrame(n);});
    L.update(dt, headL, hands);
    if (app.level === 1) guard('computer', () => app.computer.update(performance.now(), L.taps));
    guard('hit sounds', () => { for (const tp of L.taps) if (tp.speed > 0.1 && tp.speed < 15 && tp.kind !== 'keys') { if (app.floodY !== undefined && tp.pos[1] < app.floodY + 0.05) app.sound.playAt('splash', tp.pos, Math.min(1.1, 0.4 + tp.speed * 0.25)); else app.sound.tap(tp.kind, tp.speed, tp.hand ? 1 : -1, tp.level || app.level); app.buzz(tp.hand, Math.min(1, 0.15 + tp.speed / 4), 22); } });

    // pose the local rig at the followers (hands rest on surfaces instead of sinking in)
    const headW = L.headW, headQW = L.toWorldQ(headQL);
    const handW = [0, 1].map((i) => ({ pos: L.handW[i], q: L.toWorldQ(hands[i].q) }));
    const scale = L.virtualEye / app.localRig.eyeHeight;
    app.localRig.pose({ head: headW, headQ: headQW, hands: handW, fingers: vr.fing, scale, dt, hideHead: true });

    // ---------- the mimic (and dying to it)
    const now = performance.now();
    const right0 = M.qrot(headQW, [1, 0, 0]);
    // each part below is guarded: if one breaks it is reported once and the rest of the game keeps running
    let mine = [], xtra = { lv: app.level }, rp = { list: [], tags: [], all: [], infos: [] }, monDraw = [], pk = null, live = false;
    const mimicDraw = [], mimicTags = [];
    let mimHead = null;
    const myId = guard('multiplayer', () => app.net.myId(), 'me');
    guard('ears', () => {
      const f = M.qrot(headQW,[0,0,-1]), mimic = app.lastMimHead;
      let to = null;
      if (mimic && M.dist(headW,mimic) < 28) {
        const md = M.dot(f,M.norm(M.sub(mimic,headW)));
        let other = -1;
        for (const p of app.speechPeers || []) if (M.dist(p.head,headW)<14) other = Math.max(other,M.dot(f,M.norm(M.sub(p.head,headW))));
        if (md > .72 && md > other+.07) to = 'mimic';
        else if (other > .83 && other > md+.12) to = 'other';
      }
      app.ears.context = {head:headW.slice(), q:headQW.slice(), to};
      app.ears.tick(now); mine = app.ears.take(now);
    });
    guard('ears', () => {
      const round = (a,d) => Array.isArray(a) ? a.map(x=>Math.round(x*d)/d) : undefined;
      app.myEvents = (app.myEvents || []).concat((S.mic && !app.dead && !app.trans ? mine : []).map(e => ({
        s:e.seq,i:e.intents,v:e.sev,d:Math.round(e.dur*100)/100,p:Math.round(e.peak*1000)/1000,t:e.t,
        to:e.context && e.context.to,h:round(e.context && e.context.head,100),q:round(e.context && e.context.q,1000)
      }))).filter(e=>now-e.t<15000).slice(-12);
      // Only semantic tags and short-lived spatial context cross the network. Never send transcripts or recordings here.
      const shared = S.mic && !app.dead && !app.trans ? app.myEvents.map(({t,...e})=>({...e,a:Math.round(now-t)})) : [];
      xtra = { ad:app.owner.packets(), v:S.mic && app.ears.talking && !app.dead && !app.trans ? 1 : 0, e:shared, lv:app.level, ev:[app.ev.bSeq,app.ev.gSeq,app.ev.cSeq,app.ev.fSeq] };
    });
    guard('level', () => {
      if (app.level === 2) xtra.dm = app.drei.mask;
      if (app.level === 3) { if (!app.trans) app.pool.update(now, dt, L.headW, L.handW, app.grip || [0, 0], app.net.remotes); Object.assign(xtra, app.pool.xtra()); }
    });
    rp = guard('players', () => remotePlayers(dt, headW, right0), rp);
    app.lastRemoteCount = rp.list.length; app.speechPeers = rp.infos.map(p=>({id:p.id,head:p.head.slice()}));
    const meInfo = guard('players', () => ({ id: myId, name: S.name, color: colorHex(S.color), local: true, head: L.headW, headQ: headQW, hands: [L.handW[0], L.handW[1]], speed: Math.hypot(L.vel[0], L.vel[2]), handSpeed: Math.max(M.len(L.handVel[0]), M.len(L.handVel[1])), talking: xtra.v === 1, events: (xtra.e || []).map(e=>({seq:e.s,intents:e.i,sev:e.v,dur:e.d,peak:e.p,age:e.a,to:e.to,head:e.h,headQ:e.q})) }), null);
    const everyone = (app.dead || !meInfo ? [] : [meInfo]).concat(rp.infos);
    const ids = [myId].concat(rp.infos.map((p) => p.id)).sort();
    const authority = ids[0];
    guard('mimic', () => {
      const changed = app.lastAuth !== authority || app.lastAuthLevel !== app.level;
      if (changed) {
        app.mimV.clear(); app.mimQ.clear(); app.seen.xT = null;
        app.sound.stopLine(); app.seen.ak = null;
        if (authority === myId && app.lastAuth && app.lastAuth !== myId && app.lastAuthLevel === app.level) {
          app.brain.takeover(app.lastPk, everyone, app.simT || 0);
          // Do not replay old turns after a handoff, but allow recently delivered turns through.
          for (const p of everyone) for (const e of p.events || []) if (e.age > 2500 && !(app.lastPk && app.lastPk.ack)) {
            let seen = app.brain.seenSpeech.get(p.id); if (!seen) app.brain.seenSpeech.set(p.id,seen=new Map());
            seen.set(e.seq,app.simT||0);
          }
        }
      }
      app.owner.drainWorld(authority,myId,c=>ownerWorld(c,everyone,now));
      if (authority === myId) {
        app.brain.voice = Math.min(1, app.sound.mimicLevel() * 6);
        app.simT = (app.simT || 0) + dt * 1000; // the brain runs on game time
        app.brain.update(dt, app.simT, everyone);
        pk = app.brain.packet(); live = true; pk.lv = app.level;
        if (pk.v) pk.v = packPose(pk.v.head, pk.v.headQ, pk.v.hands, pk.v.fingers, app.brain.puppet.loco.virtualEye / app.mimicRig.eyeHeight, true).slice();
        xtra.m = pk;
      } else {
        const ar = app.net.remotes.get(authority);
        pk = ar && ar.x && ar.x.m && (ar.x.m.lv || 1) === app.level ? ar.x.m : null;
        if (pk && ar.xT !== app.seen.xT) { app.seen.xT = ar.xT; if (pk.v) app.mimV.push(ar.xT, pk.v); if (pk.q) app.mimQ.push(ar.xT, pk.q); }
      }
      app.lastAuth = authority; app.lastAuthLevel = app.level; if (pk || changed) app.lastPk = pk;
    });
    monDraw = guard('monsters', () => monstersFrame(now, dt, authority === myId, app.net.remotes.get(authority), headW, headQW, everyone, xtra), []) || [];
    guard('multiplayer', () => app.net.sendPose(packPose(headW, headQW, handW, vr.fing, scale, true), xtra));
    guard('mimic', () => {
      if (pk && pk.f === 'v') {
        let v = live ? pk.v : app.mimV.sample();
        if (v) {
          const ph = grayPhase(now), liveM = poseArgs(v);
          if (ph === 2) { if (!app.mimFrozen) app.mimFrozen = liveM; } else app.mimFrozen = null;
          const useM = app.mimFrozen || liveM, lqM = ph === 2 ? lookAt(useM.head, headW) : null;
          app.mimicRig.pose(Object.assign({}, useM, { lookQ: lqM, dt: app.mimFrozen ? 1e-6 : dt }));
          v = [useM.head[0], useM.head[1], useM.head[2]].concat(v.slice(3));
          mimicDraw.push({ rig: app.mimicRig, tint: tintOf(pk.c), faceBlack: faceBlackAmt(now), headFwd: M.qrot(lqM || useM.headQ, [0, 0, -1]) });
          mimHead = [v[0], v[1], v[2]];
          if (pk.n) {
            if (!app.mimTag || app.mimTagName !== pk.n) { const c = V.nameTag(pk.n, '#f2efe4'); if (app.mimTag) app.gfx.updateTexture(app.mimTag, c); else app.mimTag = app.gfx.texture(c, { mips: false, clamp: true }); app.mimTagName = pk.n; }
            const d = M.dist(headW, mimHead);
            if (d < 40) mimicTags.push({ tex: app.mimTag, pos: [v[0], v[1] + 0.32, v[2]], right: right0, up: [0, 1, 0], w: 0.56, h: 0.14, alpha: M.clamp((40 - d) / 10, 0, 1) });
            app.ears.names = [pk.n].concat(rp.infos.map(q=>q.name), S.name); // its name first, then everyone else's
          }
        }
      } else if (pk && pk.f === 'm' && app.monPose) {
        const q = live ? pk.q : app.mimQ.sample();
        if (q) {
          app.monT = (app.monT || 0) + dt;
          const bones = app.monPose.pose({ pos: [q[0], q[1], q[2]], yaw: q[3], phase: q[4], run: q[5], climb: q[6], lunge: q[7], look: app.ev.gray ? headW : [q[8], q[9], q[10]], twitch: q[11] ? 1 : Math.min(1, 0.35 + 0.5 * q[5] + (Math.sin(app.monT * 13.7) > 0.86 ? 0.6 : 0)), t: app.monT, scale: app.monScales ? app.monScales[app.level] : app.monScale });
          mimicDraw.push({ bones, set: 'monster', tint: null });
          mimHead = app.monPose.headPos();
          threat(M.dist(mimHead, headW));
          // footsteps
          const step = Math.floor(q[4] * 2);
          if (app.lastStep !== undefined && step !== app.lastStep && q[5] > 0.2) app.sound.step(Math.min(1, q[5]));
          app.lastStep = step;
        }
      }
      app.lastMimHead = pk && pk.f === 'v' && mimHead ? mimHead.slice() : null;
      if (mimHead) app.sound.mimicPos(mimHead);
      if (pk) {
        // lines, the screech and kills arrive as numbered events (so a dropped packet never repeats one).
        // Don't replay historical world events after host or level changes.
        const ak = authority + ':' + app.level;
        if (app.seen.ak !== ak) { app.seen.ak = ak; app.seen.line = ''; app.seen.screech = ak + ':' + (pk.sc || 0); app.seen.kill = pk.k ? ak + ':' + pk.k[1] : ''; app.seen.cut = pk.lc ? ak + ':' + pk.lc : ''; }
        // it got talked over and stopped mid-line
        if (pk.lc) { const ck = ak + ':' + pk.lc; if (ck !== app.seen.cut) { app.seen.cut = ck; if (ck === app.seen.line) { app.sound.stopLine(); app.ears.muteUntil = now + 150; } } }
        if (pk.l && !['what','wait_what'].includes(pk.l[0])) { const key = ak + ':' + pk.l[1]; if (key !== app.seen.line && app.lineBuf[pk.l[0]] && app.sound.ctx?.state==='running') { app.seen.line = key; const mon = pk.s === 'c' || pk.f === 'm'; app.sound.playLine(app.lineBuf[pk.l[0]], mon); const l = app.lines.find((x) => x.id === pk.l[0]); if (mimHead && M.dist(mimHead, headW) < (mon ? 30 : 10)) { app.ears.echoText=l && l.text; app.ears.echoStart=now; app.ears.muteUntil=now+((l&&l.dur)||1.5)*(mon?1.36:1)*1000+300; } } }
        const sk = ak + ':' + (pk.sc || 0);
        if (pk.sc && sk !== app.seen.screech) { app.seen.screech = sk; app.sound.untransform(mimHead); app.flickerT = now; }
        if (pk.k) { const kk = ak + ':' + pk.k[1]; if (kk !== app.seen.kill) { app.seen.kill = kk; if (pk.k[0] === myId) die(now, 'mimic'); } }
      }
    });
    guard('death', () => { if (app.dead) deathFrame(now); });
    guard('doors', () => levelFrame(now, dt, headW));
    guard('events', () => eventFrame(now, dt, myId, rp.all));
    guard('ears', () => {
      const E2 = app.ears;
      if (E2 && E2.enabled && !E2.stream && !app.reportedMic) { app.reportedMic=true; app.hud.say('MIC UNAVAILABLE · TOGGLE MIC TO RETRY',4200); }
      if (E2 && E2.enabled && E2.stream && E2.mode !== 'off') {
        const est = E2.whisperReady || (E2.sr && E2.srHits) ? 'words' : E2.whisperFailed && E2.phrases ? 'local' : E2.whisperFailed ? 'failed' : 'loading';
        if (est !== app.earsShown) { app.earsShown = est; if (est === 'words') app.hud.say('THE MIMIC UNDERSTANDS WORDS NOW', 3500); else if (est === 'failed') app.hud.say('WORDS FAILED TO LOAD: VOICE ONLY', 4500); else if (est === 'local') app.hud.say('LOCAL PHRASES · TRY TELL ME A JOKE', 3700); }
        if (E2.lastTextT && E2.lastTextT !== app.heardShownT) { app.heardShownT = E2.lastTextT; app.hud.say((E2.lastLocal?'MATCHED: ':'HEARD: ') + E2.lastText.toUpperCase().slice(0, 48), 2600); }
      }
    });
    const copyOut = guard('copy', () => copyFrame(now, dt, headW, headQW, handW, vr.fing, scale, right0), null) || { draw: [], tags: [] };
    guard('fifth event', () => { copyOut.draw = copyOut.draw.concat(fifthFrame(now, dt, headW, headQW)); });
    guard('watchers', () => { copyOut.draw = copyOut.draw.concat(watchFrame(now, dt, headW, headQW)); copyOut.tags = (copyOut.tags || []).concat(W8.tags || []); });
    guard('ears', () => { if (app.ears.status !== app.lastEarStatus) { app.lastEarStatus = app.ears.status; app.panel.dirty = true; } });
    guard('sound', () => app.sound.listener(headW, headQW));

    // settings panel pointer
    const boxes = [], quads = [];
    guard('settings panel', () => { if (app.panel.open) {
      const r = rays[1];
      if (r) {
        const o = L.toWorld(r.pos), d = M.qrot(L.toWorldQ(r.q), [0, 0, -1]);
        const hit = app.panel.pointer(L, o, d, rightClick);
        const len = hit ? hit.t : 1.2;
        boxes.push({ model: M.m4compose(o, L.toWorldQ(r.q), [0.004, 0.004, len], new Float32Array(16)), color: [0.9, 0.12, 0.08] });
        if (hit) quadsDot(quads, hit.hit, headW);
      }
      quads.unshift(app.panel.quad(L));
    } });
    guard('owner panel',()=>{const p=app.ownerPanel;if(!p.open||!app.owner.unlocked)return;const ray=rays[1];
      if(ray){const o=L.toWorld(ray.pos),d=M.qrot(L.toWorldQ(ray.q),[0,0,-1]);const hit=p.pointer(L,o,d,rightClick);boxes.push({model:M.m4compose(o,L.toWorldQ(ray.q),[.004,.004,hit?hit.t:1.2],new Float32Array(16)),color:[.22,.85,.45]});if(hit)quadsDot(quads,hit.hit,headW);}
      if(p.open)quads.unshift(p.quad(L));});
    guard('owner message',()=>{const q=app.ownerHud.quad(headW,headQW,dt);if(q){q.pos=[q.pos[0],q.pos[1]+.35,q.pos[2]];quads.push(q);}});
    guard('hud', () => { const hq = app.hud.quad(headW, headQW, dt); if (hq) quads.push(hq); });
    // the texts by the doors
    guard('door texts', () => { for (const tq of levelTexts(headW)) quads.push(tq); });
    guard('overlays', () => overlays(quads, now, headW, headQW, right0));
    G.gray = guard('events', () => (grayPhase(now) === 2 ? 1 : 0), 0);

    // render both eyes
    const layer = session.renderState.baseLayer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    gl.clearColor(G.fog[0], G.fog[1], G.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // a violent shake when something gets you
    const sh = app.shake || 0, jit = sh > 0.01 ? [(Math.random() - 0.5) * 0.05 * sh, (Math.random() - 0.5) * 0.05 * sh, (Math.random() - 0.5) * 0.05 * sh] : [0, 0, 0];
    M.m4compose([L.rigPos[0] + jit[0], L.rigPos[1] + fs + jit[1], L.rigPos[2] + jit[2]], M.qmul(M.qyaw(L.rigYaw + jit[0] * 0.8), M.qaxis([1, 0, 0], jit[1] * 0.8)), 1, rigM);
    const scare = app.dead && app.dead.scare ? guard('death', () => scareModels(now, headW, headQW), []) || [] : [];
    const players = [{ rig: app.localRig, tint: guard('colour', () => tintOf(colorHex(S.color)), null) }].concat(rp.list, mimicDraw, monDraw, copyOut.draw, scare);
    const scareFish = app.dead && app.dead.scare && app.dead.kind === 'pike' && app.scarePike ? { model: app.scarePike, mesh: 'pike', tex: 'white', tint: [1, 1, 1], unlit: 0.8 } : null;
    // worked out once for both eyes
    const props = app.level === 3 ? guard('poolrooms', () => app.pool.props(now, headW, scareFish), null) : null;
    const panels = app.level === 1 ? guard('computer', () => app.computer.panels(), null) : null;
    const tags = rp.tags.concat(mimicTags, copyOut.tags || []);
    for (const v of pose.views) {
      const vp = layer.getViewport(v);
      gl.viewport(vp.x, vp.y, vp.width, vp.height);
      M.m4mul(rigM, v.transform.matrix, tmpM);
      M.m4invert(tmpM, view);
      xrProj.set(v.projectionMatrix);
      M.m4mul(xrProj, view, vpm);
      app.scene.draw(vpm, headW, players, { tags, boxes, quads, dreidels: app.level === 2 ? app.dreiDraw : null, props, panels });
    }
  }

  // ---------- caught: the thing that got you in your face, a red/black strobe, the world shaking,
  // then black with ТЫ УМЕР twitching on it and your heart pounding in your hands, then back at the start
  function die(now, kind) {
    if (app.dead) return;
    app.dead = { t0: now, kind: kind || 'mimic' };
    app.deaths = (app.deaths || 0) + 1;
    app.loco.frozen = true;
    app.sound.play('death', 1);
    app.ears.muteUntil = now + 5500;
    app.buzz(0, 1, 700); app.buzz(1, 1, 700);
  }
  function deathFrame(now) {
    const D = app.dead, e = (now - D.t0) / 1000;
    D.scare = e < 0.8;
    if (e < 0.8) { app.fade = 0; app.shake = 1 - e * 0.6; }
    else if (e < 1.4) { const s = Math.floor((e - 0.8) / 0.07) % 2; app.fadeRed = !s; app.fade = s ? 1 : 0.92; app.shake = 0.45; }
    else if (e < 4.0) {
      app.fadeRed = false; app.fade = 1; app.shake = 0; D.text = true;
      const beat = Math.floor(e / 0.85); if (beat !== D.beat) { D.beat = beat; app.buzz(0, 0.8, 70); app.buzz(1, 0.8, 70); setTimeout(() => { app.buzz(0, 0.5, 60); app.buzz(1, 0.5, 60); }, 180); }
    } else if (e < 4.8) {
      D.text = false;
      if (!D.back) { D.back = true; app.loco.spawn(app.world.spawn[0], app.world.spawn[2], app.world.spawnYaw || 0, app.headL); app.loco.frozen = false; }
      app.fade = 1 - (e - 4.0) / 0.8;
    } else { app.fade = 0; app.shake = 0; app.dead = null; }
  }
  // the killer, right in front of your eyes and lunging at you
  function scareModels(now, headW, headQW) {
    const D = app.dead, e = (now - D.t0) / 1000, f = M.qrot(headQW, [0, 0, -1]), yaw = Math.atan2(-f[0], -f[2]);
    const dist = 0.75 - Math.min(0.4, e * 0.7), target = M.addScaled(headW, f, dist);
    const maker = app.scareMakers && app.scareMakers[D.kind];
    if (maker) return maker(target, yaw, e, headW);
    if (!app.monPose) return [];
    const sc = 1.6 / app.monPose.height, args = { pos: [0, 0, 0], yaw, phase: e * 3, run: 0.2, climb: 0, lunge: 1, look: headW, twitch: 1, t: app.monT || e, scale: sc };
    app.monPose.pose(args); const hp = app.monPose.headPos();
    args.pos = [target[0] - hp[0], target[1] - hp[1] - 0.05, target[2] - hp[2]];
    return [{ bones: app.monPose.pose(args), set: 'monster', tint: [0.75, 0.6, 0.6] }];
  }
  // something that can kill you is near: the edges of your sight go dark, pulsing faster as it closes in
  function threat(d) { app.threatD = Math.min(app.threatD === undefined ? 1e9 : app.threatD, d); }
  function overlays(quads, now, headW, headQW, right0) {
    if (!app.texBlack) { app.texFlash = solidTex('#77766e'); app.texBlack = solidTex('#000000'); }
    const f = M.qrot(headQW, [0, 0, -1]), up = M.qrot(headQW, [0, 1, 0]), at = (k) => M.addScaled(headW, f, k);
    const full = (tex, alpha, k) => quads.push({ tex, pos: at(k || 0.12), right: right0, up, w: 1.2, h: 1.2, alpha: Math.min(1, alpha), noDepth: true });
    // dread
    const td = app.threatD === undefined ? 1e9 : app.threatD; app.threatD = undefined;
    if (td < 16 && !app.dead) {
      if (!app.texVig) { const c = V.canvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 10, 32, 32, 34); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.6, 'rgba(0,0,0,0.4)'); g.addColorStop(1, 'rgba(25,0,0,1)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); app.texVig = app.gfx.texture(c, { mips: false, clamp: true }); }
      const k = M.clamp((16 - td) / 13, 0, 1), rate = 1.2 + 3 * k, pulse = 0.75 + 0.25 * Math.sin(now / 1000 * rate * Math.PI * 2);
      quads.push({ tex: app.texVig, pos: at(0.13), right: right0, up, w: 1.0, h: 1.0, alpha: k * 0.85 * pulse, noDepth: true });
      const beat = Math.floor((now / 1000) * rate); if (beat !== app.lastDreadBeat) { app.lastDreadBeat = beat; app.buzz(0, 0.25 + 0.5 * k, 40); app.buzz(1, 0.25 + 0.5 * k, 40); }
    }
    if (app.copyFlash && now - app.copyFlash < 450) full(app.texBlack, 1);
    // the world flickers out when the disguise comes off
    if (app.flickerT && now - app.flickerT < 700) { const s = Math.floor((now - app.flickerT) / 90) % 2; if (!s) full(app.texBlack, 0.88); }
    // a bite or Blood going through you: everything goes dark for a moment, then comes back, on every level
    if (app.bite) { const k = 1 - (now - app.bite.t0) / (app.bite.ms || 800); app.bite.a = Math.max(0, (app.bite.a0 || 0.6) * k); if (k <= 0) app.bite = null; }
    const wash = Math.max(app.dead ? app.fade : 0, app.transFade || 0, app.ev.black ? 1 : 0);
    if (wash > 0.001) full(app.dead && app.fadeRed && !app.ev.black ? app.texFlash : app.texBlack, wash); // dying: black and grey static, no red
    if (app.bite && !app.dead && !app.ev.black && app.bite.a > 0.001) full(app.texBlack, Math.min(0.92, app.bite.a * 1.2));
    if (app.dead && app.dead.text && !app.ev.black) {
      if (!app.texDeath) app.texDeath = app.gfx.texture(V.lowText('ТЫ УМЕР'), { nearest: true, clamp: true, mips: false });
      const right = right0;
      // far enough away that both eyes see one word, jittering like a bad signal
      const j2 = () => (Math.random() - 0.5) * 0.07, off = (k) => [right[0] * j2() * k + up[0] * j2() * k, right[1] * j2() * k + up[1] * j2() * k, right[2] * j2() * k + up[2] * j2() * k];
      quads.push({ tex: app.texDeath, pos: M.add(at(1.2), off(1)), right, up, w: 1.15 * (1 + 0.04 * Math.sin(now / 37)), h: 0.36, alpha: Math.random() < 0.08 ? 0.3 : 0.95, noDepth: true, color: [0.78, 0.77, 0.72] });
      if (Math.random() < 0.3) quads.push({ tex: app.texDeath, pos: M.add(at(1.21), off(2.5)), right, up, w: 1.2, h: 0.38, alpha: 0.3, noDepth: true, color: [0.78, 0.77, 0.72] });
    }
  }
  // ---------- levels: the door in the field, the vents, the dreidels
  function setupLevels() {
    const vents = app.worlds[2], g = app.gfx;
    const tex = (c) => g.texture(c, { nearest: true, clamp: true, mips: false });
    app.texEnter = tex(V.lowText('enter the door'));
    app.texCount = tex(V.lowText('0 dreidels')); app.countShown = 0;
    app.drei = { mask: 0, st: vents.dreidels.map(() => ({ t0: null })) };
    app.dreiTint = vents.dreidels.map((d) => vents.lightAt([d.pos[0], 0.5, d.pos[2]]).map((c) => Math.max(0.32, Math.min(1.1, c * 1.4))));
    app.dreiDraw = vents.dreidels.map(() => ({ model: new Float32Array(16), tint: [1, 1, 1] }));
    app.pool = new V.PoolGame(app);
    app.ev = { blackT: 180 + Math.random() * 20, grayT: 300 + Math.random() * 50, copyT: 250 + Math.random() * 50, fifthT: 270 + Math.random() * 60, bSeq: 0, gSeq: 0, cSeq: 0, fSeq: 0, fifth: null, black: null, gray: null, copy: null, seenAuth: null };
  }
  const popcount = (m) => { let n = 0; for (let k = 0; k < 8; k++) if (m & (1 << k)) n++; return n; };
  function goLevel(level, out) {
    const w = app.worlds[level];
    app.level = level; app.world = w; app.loco.w = w; app.myEvents = []; app.ears.clearConversation(); app.lastMimHead = null; app.speechPeers = [];
    app.scene.setLevel(level);
    app.sound.setAmbience(level === 2 ? 3 : 2);
    if (level > 1) setTimeout(() => mimicReact('level'), 4000);
    app.brain = app.brains[level];
    app.mimV = new V.Interp(29, [3, 10, 17]); app.mimQ = new V.Interp(12, [], [3]);
    app.seen.ak = null; app.lastStep = undefined;
    const sp = out || { x: w.spawn[0], z: w.spawn[2], yaw: w.spawnYaw || 0 };
    app.loco.spawn(sp.x, sp.z, sp.yaw, app.headL);
    if (level === 2) {
      // nobody else down here: a fresh set of dreidels
      const others = [...app.net.remotes.values()].some((r) => r.x && r.x.lv === 2 && performance.now() - r.last < 3000);
      if (!others) { app.drei.mask = 0; app.drei.st.forEach((s) => { s.t0 = null; }); }
    }
    if (level === 3) {
      const others = [...app.net.remotes.values()].some((r) => r.x && r.x.lv === 3 && performance.now() - r.last < 3000);
      if (!others) app.pool.reset();
    }
    if (app.ev.copy) endCopy(performance.now());
    if (app.ev.fifth) endFifth(performance.now());
    if (app.bloodI) { app.bloodI.clear(); app.siphI.clear(); app.siphI2.clear(); app.siphStep1 = app.siphStep2 = undefined; app.monSeen.bseq = null; if (app.bloodScream) { app.bloodScream.stop(); app.bloodScream = null; } }
  }
  function startDoor(to, out, now) {
    if (app.trans || app.dead) return;
    app.trans = { t0: now, to, out, switched: false };
    app.loco.frozen = true;
    app.sound.play('door', 1);
    app.ears.muteUntil = Math.max(app.ears.muteUntil || 0, now + 2500);
  }
  function levelFrame(now, dt, headW) {
    const L = app.loco;
    // walking through a door
    if (app.trans) {
      const e = (now - app.trans.t0) / 1000;
      if (e < 0.45) app.transFade = e / 0.45;
      else if (!app.trans.switched) { app.trans.switched = true; app.transFade = 1; if(app.trans.to===app.level&&app.trans.out){const p=app.trans.out;L.spawn(p.x,p.z,p.yaw,app.headL);}else goLevel(app.trans.to,app.trans.out); }
      else if (e < 1.35) app.transFade = 1 - (e - 0.55) / 0.8;
      else { app.transFade = 0; app.trans = null; if (!app.dead && !app.cal) L.frozen = false; }
    } else if (!app.dead && !app.cal && L.initialised) {
      const d = app.world.door;
      if (app.level === 1 && d && (V.inDoor(d, headW) || L.handW.some((h) => V.inDoor(d, h, 0.12)))) startDoor(2, null, now);
      if (app.level === 2 && d && popcount(app.drei.mask) >= 8 && (V.inDoor(d, headW, 0.55) || L.handW.some((h) => V.inDoor(d, h, 0.2)))) startDoor(3, null, now);
      if (app.level === 3 && d && app.pool.complete() && (V.inDoor(d, headW, 0.55) || L.handW.some((h) => V.inDoor(d, h, 0.2)))) { startDoor(1, app.worlds[1].door && app.worlds[1].door.out, now); }
    }
    if (app.level !== 2) return;
    // dreidels: spin one by touching it; everyone down here shares the count
    const ds = app.worlds[2].dreidels, D = app.drei;
    for (const [, r] of app.net.remotes) {
      if (!r.x || r.x.lv !== 2 || typeof r.x.dm !== 'number' || performance.now() - r.last > 3000) continue;
      const fresh = r.x.dm & 255 & ~D.mask;
      if (fresh) for (let k = 0; k < 8; k++) if (fresh & (1 << k)) spinDreidel(k, now, true);
    }
    if (!app.dead && !app.trans) for (let k = 0; k < ds.length; k++) {
      if (D.mask & (1 << k)) continue;
      const c = [ds[k].pos[0], 0.3, ds[k].pos[2]];
      if (L.handW.some((h) => M.dist(h, c) < 0.36)) spinDreidel(k, now, false);
    }
    const n = popcount(D.mask);
    if (n !== app.countShown) { app.countShown = n; app.gfx.updateTexture(app.texCount, V.lowText(n + ' dreidels')); if (n === 7) mimicReact('lastone'); }
    for (let k = 0; k < ds.length; k++) dreidelPose(k, now);
  }
  // the Mimic notices things that happen (only the headset running it tells it)
  function mimicReact(kind) { if (app.brain && app.lastAuth === app.net.myId()) app.brain.react(kind, app.simT || 0); }
  function spinDreidel(k, now, remote) {
    const D = app.drei, d = app.worlds[2].dreidels[k];
    mimicReact('dreidel');
    D.mask |= 1 << k; D.st[k].t0 = now;
    app.sound.playAt('spin', [d.pos[0], 0.35, d.pos[2]], remote ? 0.9 : 1);
    if (!remote) { app.buzz(0, 0.4, 60); app.buzz(1, 0.4, 60); }
  }
  // spinning fast, slowing, wobbling, then it falls over and stays down
  function dreidelPose(k, now) {
    const d = app.worlds[2].dreidels[k], st = app.drei.st[k], spun = app.drei.mask & (1 << k), S = 0.8;
    let spin = d.yaw, tilt = 0, prec = d.yaw;
    if (spun) {
      const e = st.t0 === null ? 99 : (now - st.t0) / 1000;
      if (e < 3.4) { spin = d.yaw + 30 * (1 - Math.exp(-0.55 * e)) / 0.55; tilt = 0.04 + 0.22 * (e / 3.4) * (e / 3.4); prec = d.yaw + e * 5; }
      else if (e < 3.9) { const q = (e - 3.4) / 0.5; spin = d.yaw + 30 * (1 - Math.exp(-0.55 * 3.4)) / 0.55 + q * 1.2; tilt = 0.26 + 0.86 * q * q; prec = d.yaw + 17 + q * 1.5; }
      else { spin = d.yaw + 30 * (1 - Math.exp(-0.55 * 3.4)) / 0.55 + 1.2; tilt = 1.12; prec = d.yaw + 18.5; }
    }
    const lift = Math.max(0, 0.17 * Math.sin(tilt) - 0.22 * Math.cos(tilt)) * S;
    const q = M.qmul(M.qmul(M.qyaw(prec), M.qaxis([1, 0, 0], tilt)), M.qyaw(spin - prec));
    M.m4compose([d.pos[0], lift, d.pos[2]], q, S, app.dreiDraw[k].model);
    app.dreiDraw[k].tint = app.dreiTint[k];
  }
  function levelTexts(headW) {
    if (app.level === 3) return app.pool.texts();
    const out = [], d = app.world.door; if (!d || !d.text) return out;
    const tx = d.text, dist = M.dist(headW, tx.pos);
    const tex = app.level === 1 ? app.texEnter : app.texCount;
    const a = app.level === 1 ? M.clamp((16 - dist) / 5, 0, 1) : 1;
    if (a > 0.01) out.push({ tex, pos: tx.pos, right: tx.right, up: tx.up, w: tx.w, h: tx.h, alpha: a });
    return out;
  }

  // ---------- verified owner actions ----------
  function ownerWarpRequest(args,global){
    const [lv,where,x,z,yaw]=args;app.ownerWarp={lv,where,x,z,yaw,global,until:performance.now()+25000};
  }
  function ownerSafeSpot(w,x,z,yaw){
    // Reject points outside the map, in a wall, or inside another solid object.
    const bound=w.GN?w.GN*w.CW*.5-0.3:w.WALL-3;
    const valid=(a,b)=>{if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>bound||Math.abs(b)>bound)return false;
      const y=w.heightAt(a,b);return Number.isFinite(y)&&!w.penetration([a,y+.24,b],.2)&&!w.penetration([a,y+.78,b],.25);};
    if(valid(x,z))return{x,z,yaw};
    for(const r of [.5,.9,1.3,1.8,2.5,3.5])for(let j=0;j<12;j++){const a=j*Math.PI/6,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;if(valid(px,pz))return{x:px,z:pz,yaw};}
    return{x:w.spawn[0],z:w.spawn[2],yaw:w.spawnYaw||0};
  }
  function ownerWarpFrame(now){
    const req=app.ownerWarp;if(!req)return;if(now>req.until){app.ownerWarp=null;return;}if(app.dead||app.trans||app.cal||!app.loco.initialised)return;
    const w=app.worlds[req.lv];if(!w){app.ownerWarp=null;return;}
    let p={x:w.spawn[0],z:w.spawn[2],yaw:w.spawnYaw||0};
    if(req.where==='point'){
      const yaw=Number.isFinite(req.yaw)?req.yaw:0;
      // Offset remote players slightly around the requested point and check local collision.
      const code=String(app.net.myId()).split('').reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0);
      const off=code%12*Math.PI/6;
      p=ownerSafeSpot(w,req.x+Math.cos(off)*.8,req.z+Math.sin(off)*.8,yaw);
    }else if(req.where==='exit'&&w.door){
      const d=w.door,f=d.fwd||[0,0,1],r=w.level===2?1.05:1.9;
      p=ownerSafeSpot(w,d.pos[0]+f[0]*r,d.pos[2]+f[2]*r,Math.atan2(f[0],f[2]));
    }
    app.ownerWarp=null;startDoor(req.lv,p,now);
    app.ownerHud.say(req.global?'OWNER: ROOM TELEPORT':'OWNER TELEPORT',2500);
  }
  function stopOwnerAudio(all){
    if(app.ownerMusic){app.ownerMusic.stop();app.ownerMusic=null;}
    if(all&&app.ownerSounds){for(const h of app.ownerSounds)if(h)h.stop();app.ownerSounds=[];}
  }
  function stopOwnerEvents(now){
    const E=app.ev;
    if(E.blackSound)E.blackSound.stop();if(E.graySound)E.graySound.stop();E.blackSound=null;E.graySound=null;E.black=null;E.gray=null;
    if(E.copy)endCopy(now);if(E.fifth)endFifth(now);
    E.blackT=180+Math.random()*20;E.grayT=300+Math.random()*50;E.copyT=250+Math.random()*50;E.fifthT=270+Math.random()*60;app.sound.duck(1,1);
  }
  function ownerApply(c,now){
    switch(c.kind){
      case 'warp': ownerWarpRequest(c.args,true);break;
      case 'message':app.ownerHud.say('OWNER: '+c.args[0],7000,true);break;
      case 'event':{const e=c.args[0];stopOwnerEvents(now);if(e==='black')startBlack(now);else if(e==='gray')startGray(now);else if(e==='copy')startCopy(now);else if(e==='fifth')startFifth(now);break;}
      case 'audio':{
        const key=c.args[0];if(key==='stop_music'){stopOwnerAudio(false);break;}if(key==='stop_audio'){stopOwnerAudio(true);break;}
        if(key==='drift'||key==='tension'){stopOwnerAudio(false);app.ownerMusic=app.sound.play('owner_'+key,.55,0,true);}
        else {const h=app.sound.play(key,.5,0,false);if(h){app.ownerSounds=(app.ownerSounds||[]).slice(-12);app.ownerSounds.push(h);}}
        break;
      }
      case 'monster':if(c.args[0]===app.level&&app.watch){
        if(c.args[1]==='roamer'&&app.level>1){app.watch.level=app.level;app.watch.next=0;app.watch.fig=null;}
        else if(c.args[1]==='clear'){app.watch.fig=null;app.watch.next=now+60000;}
      }break;
    }
  }
  function ownerWorld(c,players,now){
    const action=c.args[1],lv=app.level,mo=app.mons[lv],b=app.brain;
    if(action==='mimic'&&players.length){b.vanish(app.simT||0,false);b.spawn(players,app.simT||0);}
    else if(action==='blood'&&mo.blood){mo.blood.end();mo.blood.timer=0;}
    else if(action==='siphus'&&lv===3){mo.adminHidden=false;for(const s of [mo.siphus,mo.siphus2])if(s){if(s===mo.siphus2&&mo.siphus)s.avoid=mo.siphus.pos;s.place();s.speed=0;s.target=null;}}
    else if(action==='clear'){b.vanish(app.simT||0,false);if(mo.blood)mo.blood.end();if(lv===3)mo.adminHidden=true;}
    else if(action==='restore'){if(lv===3)mo.adminHidden=false;if(b.state==='dormant')b.timer=Math.min(b.timer,45);if(mo.blood&&mo.blood.st===0)mo.blood.timer=Math.min(mo.blood.timer,45);}
  }

  // ---------- events: black screen every 180-200 s; with others around, every 300-350 s the world goes grey,
  // every head turns to you for 15 s, then the black screen. One player keeps the clock for everyone.
  function eventFrame(now, dt, myId, all) {
    const E = app.ev, ids = [myId].concat(all.map((a) => a.id)).sort(), auth = ids[0], crowd = ids.length >= 2;
    const busy = E.black || E.gray || E.copy || E.fifth;
    if (!busy) { E.blackT -= dt; E.copyT -= dt; E.fifthT -= dt; if (crowd) E.grayT -= dt; }
    if (auth === myId) {
      if (crowd && E.grayT <= 0 && !busy) { E.gSeq++; startGray(now); }
      else if (E.blackT <= 0 && !busy) { E.bSeq++; startBlack(now); }
      else if (E.copyT <= 0 && !busy) { E.cSeq++; startCopy(now); }
      else if (E.fifthT <= 0 && !busy) { E.fSeq++; startFifth(now); }
    } else {
      const a = all.find((x) => x.id === auth), ev = a && a.r.x && Array.isArray(a.r.x.ev) ? a.r.x.ev : null;
      if (ev) {
        if (E.seenAuth !== auth) { E.seenAuth = auth; E.seenB = ev[0]; E.seenG = ev[1]; E.seenC = ev[2]; E.seenF = ev[3]; }
        else {
          if (ev[3] !== undefined && ev[3] !== E.seenF) { E.seenF = ev[3]; startFifth(now); }
          if (ev[2] !== undefined && ev[2] !== E.seenC) { E.seenC = ev[2]; startCopy(now); }
          if (ev[1] !== E.seenG) { E.seenG = ev[1]; startGray(now); }
          if (ev[0] !== E.seenB) { E.seenB = ev[0]; startBlack(now); }
        }
      }
    }
    if (E.gray && !E.gray.music && now - E.gray.t0 > 10000) { E.gray.music = true; if(E.graySound)E.graySound.stop(); E.graySound=app.sound.play('looks',1,15); app.ears.muteUntil = Math.max(app.ears.muteUntil || 0, now + 15400); }
    if (E.gray && now - E.gray.t0 > 25000) { E.gray = null; startBlack(now); mimicReact('gray'); }
    if (E.black && now - E.black.t0 > 8000) { E.black = null; E.blackT = 180 + Math.random() * 20; mimicReact('blackout'); }
  }
  function startGray(now) {
    const E = app.ev; if (E.gray || E.black) return;
    if (E.copy) endCopy(now);
    if (E.fifth) endFifth(now);
    E.gray = { t0: now, music: false }; E.grayT = 300 + Math.random() * 50; E.blackT = Math.max(E.blackT, 50);
  }
  function startBlack(now) {
    const E = app.ev; if (E.black) return;
    if (E.copy) endCopy(now);
    if (E.fifth) endFifth(now);
    E.black = { t0: now }; E.blackT = 180 + Math.random() * 20;
    if(E.blackSound)E.blackSound.stop(); E.blackSound=app.sound.play('blackout',1,8,true);
    app.ears.muteUntil = Math.max(app.ears.muteUntil || 0, now + 8400);
  }

  // ---------- the fourth event, "ТЫ": every 250-300 s the world goes silent and you are not alone. Out at
  // the edge of your sight stands you: your body, your colours, your name, a black face, doing what you
  // did a second ago, mirrored. It never moves while you look at it. Look away and it is closer.
  // When it reaches you it looks into your face, and the lights go out for a moment. Only you see yours.
  const copyHist = [];
  function startCopy(now) {
    const E = app.ev; if (E.copy || E.black || E.gray || !app.loco || !app.loco.initialised) return;
    const W = app.world, h = app.loco.headW, f = M.qrot(app.lastHeadQ || [0, 0, 0, 1], [0, 0, -1]), fa = Math.atan2(f[0], f[2]);
    let pos = null;
    for (let k = 0; k < 60 && !pos; k++) {
      let p;
      if (W.spawnSpots) { const s = W.spawnSpots([h]).filter((q) => { const d = Math.hypot(q[0] - h[0], q[2] - h[2]); return d > 7 && d < 18; }); if (!s.length) break; p = s[(Math.random() * s.length) | 0]; }
      else { const a = fa + (Math.random() < 0.5 ? -1 : 1) * (0.75 + Math.random() * 0.35), r = 13 + Math.random() * 6; p = [h[0] + Math.sin(a) * r, 0, h[2] + Math.cos(a) * r]; }
      const g = W.heightAt(p[0], p[2]);
      if (W.penetration([p[0], g + 1.0, p[2]], 0.35) || W.penetration([p[0], g + 1.6, p[2]], 0.3)) continue;
      pos = [p[0], g, p[2]];
    }
    if (!pos) { E.copyT = 15; return; } // nowhere to stand right now: try again soon
    E.copy = { t0: now, pos, hidden: 0, steps: 0, reach: null, seen: false };
    app.sound.duck(0, 1.2);
    mimicReact('gray');
  }
  function endCopy(now) {
    const E = app.ev; if (!E.copy) return;
    E.copy = null; E.copyT = 250 + Math.random() * 50; app.sound.duck(1, 2.5);
  }
  function copyFrame(now, dt, headW, headQW, handW, fing, scale, right0) {
    app.lastHeadQ = headQW;
    // what you did, kept for a couple of seconds, in your own facing
    const yaw = M.yawOf(headQW), inv = M.qconj(M.qyaw(yaw)), g0 = app.world.heightAt(headW[0], headW[2]);
    copyHist.push({ t: now, h: headW[1] - g0, hq: M.qmul(inv, headQW), hands: handW.map((x) => ({ p: M.qrot(inv, M.sub(x.pos, headW)), q: M.qmul(inv, x.q) })), f: fing.map((x) => x.slice()) });
    while (copyHist.length > 2 && now - copyHist[1].t > 2500) copyHist.shift();
    const out = { draw: [], tags: [] }, C = app.ev.copy;
    if (!C) return out;
    const W = app.world, e = (now - C.t0) / 1000;
    const d = Math.hypot(C.pos[0] - headW[0], C.pos[2] - headW[2]);
    const to = M.norm([C.pos[0] - headW[0], C.pos[1] + 1.4 - headW[1], C.pos[2] - headW[2]]), fwd = M.qrot(headQW, [0, 0, -1]);
    const looking = M.dot(to, fwd) > Math.cos(0.95) && !(W.sphereCast && W.sphereCast(headW, [C.pos[0], C.pos[1] + 1.4, C.pos[2]], 0.05).hit);
    if (looking) { C.seen = true; C.hidden = 0; } else C.hidden += dt;
    if (!C.reach) {
      // you looked away: it is closer, and you hear one step
      if (C.hidden > 0.7 && C.seen && C.steps < 7) {
        const want = Math.max(1.4, d * 0.58);
        let p = C.pos.slice();
        for (let k = 0; k < 200 && Math.hypot(p[0] - headW[0], p[2] - headW[2]) > want; k++) {
          const wp = W.route ? W.route([p[0], 1, p[2]], headW) : headW, dx = wp[0] - p[0], dz = wp[2] - p[2], l = Math.hypot(dx, dz) || 1;
          p[0] += (dx / l) * 0.4; p[2] += (dz / l) * 0.4;
        }
        p[1] = W.heightAt(p[0], p[2]);
        C.pos = p; C.hidden = 0; C.steps++; C.seen = false;
        app.sound.stepAt([p[0], p[1] + 0.1, p[2]], 1.2, 0.85);
      }
      if (d < 2.4 && looking) C.reach = now;
      if (e > 40 && !looking) { endCopy(now); return out; }
    } else if (now - C.reach > 1500) {
      app.copyFlash = now; app.buzz(0, 0.9, 120); app.buzz(1, 0.9, 120); endCopy(now); return out;
    }
    // its body: your movements from a second ago, mirrored, facing you
    let s = copyHist[0];
    for (let i = copyHist.length - 1; i >= 0; i--) if (now - copyHist[i].t >= 1000) { s = copyHist[i]; break; }
    const dir = M.norm([headW[0] - C.pos[0], 0, headW[2] - C.pos[2]]), qc = M.qyaw(Math.atan2(-dir[0], -dir[2]));
    const mv = (v) => [-v[0], v[1], v[2]], mq = (q) => [q[0], -q[1], -q[2], q[3]];
    const head = [C.pos[0], C.pos[1] + Math.max(0.9, s.h), C.pos[2]];
    const hands = [0, 1].map((i) => ({ pos: M.add(head, M.qrot(qc, mv(s.hands[1 - i].p))), q: M.qmul(qc, mq(s.hands[1 - i].q)) }));
    const reachLook = C.reach ? lookAt(head, headW) : null;
    app.copyRig = app.copyRig || new V.RigPose(app.tpl);
    app.copyRig.pose({ head, headQ: M.qmul(qc, mq(s.hq)), lookQ: reachLook, hands, fingers: [s.f[1], s.f[0]], scale, dt });
    out.draw.push({ rig: app.copyRig, tint: tintOf(colorHex(S.color)), faceBlack: 1, headFwd: M.qrot(reachLook || M.qmul(qc, mq(s.hq)), [0, 0, -1]) });
    if (!app.copyTag || app.copyTagName !== S.name) { const c = V.nameTag(S.name, '#f2efe4'); if (app.copyTag) app.gfx.updateTexture(app.copyTag, c); else app.copyTag = app.gfx.texture(c, { mips: false, clamp: true }); app.copyTagName = S.name; }
    out.tags.push({ tex: app.copyTag, pos: [head[0], head[1] + 0.32, head[2]], right: right0, up: [0, 1, 0], w: 0.56, h: 0.14, alpha: 1 });
    threat(d + 6);
    return out;
  }

  // ---------- the fifth event: one for each place, at the same moment for everyone (every 270-330 s).
  // Field: ТУМАН - a fog rolls in, footsteps circle you in it, a tall black shape waits at the edge.
  // Vents: СТУК - the lights die and something knocks its way through the ducts toward you.
  // Poolrooms: ПОТОП - every light goes mad and the water rises over the floors, then drains away.
  function startFifth(now) {
    const E = app.ev; if (E.fifth || E.black || E.gray || E.copy || !app.loco) return;
    const F = (E.fifth = { t0: now, level: app.level, next: 0, ang: Math.random() * 6.28 });
    const W = app.world, h = app.loco.headW;
    if (app.level === 1) { app.sound.duck(0.12, 3); mimicReact('fog'); }
    else if (app.level === 2) {
      const far = (W.spawnSpots ? W.spawnSpots([h]) : []).filter((s) => Math.hypot(s[0] - h[0], s[2] - h[2]) > 14);
      const s = far.length ? far[(Math.random() * far.length) | 0] : [h[0] + 20, 0, h[2]];
      F.pos = [s[0], (W.HGT || 2.3) - 0.15, s[2]];
      app.sound.duck(0.35, 1); mimicReact('bang');
    } else { mimicReact('flood'); }
  }
  function endFifth(now) {
    const E = app.ev; if (!E.fifth) return;
    E.fifth = null; E.fifthT = 270 + Math.random() * 60;
    app.sound.duck(1, 3); app.scene.dim = 1; app.scene.flickerAll = false; app.scene.flood = undefined; app.floodY = undefined;
    app.scene.setLevel(app.level);
  }
  // ---------- watchers, in the vents and the Poolrooms. Something stands far off down a duct or across the
  // rooms and stares at you. Walk up to it, or stare back for a moment, and the lights blink and it is gone;
  // look away and it is gone when you look back. In the Poolrooms one sometimes waits under the water.
  // Only you see them. In the vents each one comes a little closer than the last.
  const W8 = { next: 0, fig: null, n: 0, level: 0, blinkUntil: 0, frame: 0 };
  app.watch = W8;
  function watchFrame(now, dt, headW, headQW) {
    const out = [], W = app.world, lv = app.level, sc = app.scene;
    W8.tags = [];
    if (W8.blinkUntil && now > W8.blinkUntil) { W8.blinkUntil = 0; sc.lampKill = 1; sc.blink = 1; }
    if (lv !== 2 && lv !== 3) { W8.fig = null; W8.level = lv; return out; }
    if (W8.level !== lv) { W8.level = lv; W8.n = 0; W8.fig = null; W8.next = now + (25 + Math.random() * 20) * 1000; sc.lampKill = 1; sc.blink = 1; }
    const E = app.ev || {}, hunting = app.lastPk && app.lastPk.f === 'm';
    const busy = app.dead || app.trans || E.black || E.gray || E.copy || E.fifth || hunting;
    const fwd = M.qrot(headQW, [0, 0, -1]), f2 = M.norm([fwd[0], 0.0001, fwd[2]]);
    if (!W8.fig) {
      if (now < W8.next || busy) return out;
      W8.next = now + 3000; // nowhere good to stand right now: try again in a moment
      let spot = null, type = null;
      if (lv === 3 && W.underSpots && Math.random() < 0.35) {
        const us = W.underSpots(headW).filter((q) => M.dot(M.norm([q.pos[0] - headW[0], 0.0001, q.pos[2] - headW[2]]), f2) > 0.35);
        if (us.length) { spot = us[(Math.random() * us.length) | 0]; type = 'under'; }
      }
      if (!spot && W.watchSpots) {
        const minD = (lv === 2 ? Math.max(2, 4 - W8.n) : 2) * W.CW - 0.1, maxD = 4 * W.CW + 0.1, all = W.watchSpots(headW).filter((q) => M.dot(q.dir, f2) > -0.25);
        let ws = all.filter((q) => q.dist >= minD && q.dist <= maxD);
        if (!ws.length) ws = all; // anywhere down a straight run will do
        const best = Math.max(0, ...ws.map((q) => q.lit || 0));
        if (best) ws = ws.filter((q) => q.lit === best); // somewhere with light to see it by: right under a lamp if there is one
        for (const q of ws) q.score = M.dot(q.dir, f2) + Math.random() * 0.6;
        ws.sort((a, b) => b.score - a.score);
        if (ws.length) { spot = ws[0]; type = !app.roamPose && lv === 2 && app.monPose && Math.random() < 0.4 ? 'crawler' : 'stander'; }
      }
      if (!spot) return out;
      W8.next = now + (lv === 2 ? 40 + Math.random() * 40 : 45 + Math.random() * 45) * 1000;
      W8.n++;
      W8.fig = { type, pos: spot.pos.slice(), t0: now, seen: 0, away: 0, everSeen: false, clear: true, first: true, roll: (Math.random() - 0.5) * 0.7 };
    }
    const F = W8.fig, e = (now - F.t0) / 1000;
    const eye = F.type === 'under' ? 0 : app.roamPose ? (lv === 2 ? 1.85 : F.pos[1] < -0.3 ? 1.65 : 2.6) : F.type === 'crawler' ? 1.0 : lv === 2 ? 1.35 : 1.6;
    const tgt = [F.pos[0], F.pos[1] + eye, F.pos[2]];
    const dist = Math.hypot(tgt[0] - headW[0], tgt[2] - headW[2]), to = M.norm(M.sub(tgt, headW));
    if (F.type !== 'under' && (W8.frame++ % 6 === 0)) F.clear = !(W.sphereCast && W.sphereCast(headW, tgt, 0.05).hit);
    const inView = M.dot(to, fwd) > 0.93 && (F.type === 'under' || F.clear);
    if (inView) { F.seen += dt; F.everSeen = true; F.away = 0; } else if (F.everSeen || e > 6) F.away += dt;
    // while you look at it the lamps near you struggle
    if (inView && !W8.blinkUntil) sc.lampKill = Math.random() < 0.08 ? 0.15 : 1;
    const close = dist < (F.type === 'under' ? 2.4 : lv === 2 ? 4.6 : 6.5) && !W8.stay, stared = F.seen > (F.type === 'under' ? 2.2 : 1.1) && !W8.stay; // stay: tests only
    if (close || stared || busy) {
      if (!busy) {
        // the lights blink and it is gone
        W8.blinkUntil = now + 230; sc.lampKill = 0; sc.blink = 0.22;
        app.buzz(0, 0.5, 70); app.buzz(1, 0.5, 70);
        if (F.type === 'crawler' || (lv === 2 && Math.random() < 0.5)) { app.sound.playAt('tap2', F.pos, 1.3, 0.62); mimicReact('bang'); } // something going off down the duct
        if (F.type === 'under') app.sound.playAt('splash', F.pos, 0.9, 0.7); // and something going under
      }
      else { sc.lampKill = 1; sc.blink = 1; }
      W8.fig = null; return out;
    }
    if (F.away > 2.5 || e > 15) { W8.fig = null; sc.lampKill = 1; return out; } // you looked away: when you look back it isn't there
    // draw it: the Roamer when it loaded, otherwise the old black shapes
    if (app.roamPose) {
      const R = app.roamPose, mode = F.type === 'under' ? 'under' : lv === 2 ? 'stoop' : 'stand';
      const sc = mode === 'stoop' ? Math.min(1, 2.15 / R.stoopTop) : mode === 'under' ? 0.8 : 0.85;
      const pos = mode === 'under' ? [F.pos[0], W.WATER - 0.3 - R.headY * sc, F.pos[2]] : F.pos;
      const bones = new Float32Array(R.pose({ pos, yaw: Math.atan2(headW[0] - pos[0], headW[2] - pos[2]), scale: sc, mode, t: e, look: headW, tilt: F.roll }));
      const lt = litTint(mode === 'under' ? [F.pos[0], 0, F.pos[2]] : F.pos, mode === 'under' ? [0.55, 0.72, 0.62] : [1, 1, 1]);
      // its pale face catches what little light there is
      const face = lt.map((v) => Math.min(1.35, v * 1.3 + 0.2));
      out.push({ bones, set: 'roamer', tintAll: lt, tintMat: { 2: face }, glow: [3] });
      const ey = R.eyes();
      if (ey) for (const p of ey.pos) {
        const to = M.norm(M.sub(headW, p)), r2 = M.norm(M.cross([0, 1, 0], to)), u2 = M.cross(to, r2);
        W8.tags.push({ tex: app.gfx.white, pos: M.addScaled(p, ey.fwd, 0.01), right: r2, up: u2, w: 0.034, h: 0.024, alpha: mode === 'under' ? 0.55 : 0.9, color: [0.86, 0.94, 0.8] });
      }
      return out;
    }
    if (F.type === 'crawler') {
      const sc2 = 1.85 / app.monPose.height;
      out.push({ bones: new Float32Array(app.monPose.pose({ pos: F.pos, yaw: Math.atan2(headW[0] - F.pos[0], headW[2] - F.pos[2]), phase: 0, run: 0, climb: 0, lunge: 0, look: headW, twitch: 0.35, t: e, scale: sc2 })), set: 'monster', tint: [0.07, 0.065, 0.06] });
      const hp = app.monPose.headPos(), fw = M.norm([headW[0] - hp[0], 0.0001, headW[2] - hp[2]]);
      eyes(hp, fw, 0.07 * sc2 * 2.5 / 1.85, 0.13, headW, 0.85);
      return out;
    }
    const rig = W8.rig || (W8.rig = new V.RigPose(app.tpl)), s = (F.type === 'under' ? 1.5 : eye) / rig.eyeHeight;
    const head = F.type === 'under' ? [F.pos[0], W.WATER - 0.24, F.pos[2]] : tgt;
    const look = lookAt(head, headW), yaw = M.yawOf(look), qy = M.qyaw(yaw);
    const headQ = M.qmul(look, M.qaxis([0, 0, 1], F.roll)); // head tipped to one side
    const off = (x, y, z) => M.add(head, M.qrot(qy, [x * s, y * s, z * s]));
    const hands = F.type === 'under'
      ? [{ pos: off(-0.3, 0.1, -0.12), q: M.qmul(qy, M.qaxis([1, 0, 0], 1.25)) }, { pos: off(0.3, 0.12, -0.1), q: M.qmul(qy, M.qaxis([1, 0, 0], 1.25)) }] // pressed up against the surface
      : [{ pos: off(-0.3, -0.9, -0.12), q: M.qmul(qy, M.qaxis([1, 0, 0], -0.1)) }, { pos: off(0.3, -0.9, -0.12), q: M.qmul(qy, M.qaxis([1, 0, 0], -0.1)) }];
    rig.pose({ head, headQ, hands, fingers: [[0.2, 0.3, 0], [0.2, 0.3, 0]], scale: s, dt: F.first ? 1 : 1e-6, snapBody: F.first });
    F.first = false;
    out.push({ rig, tint: F.type === 'under' ? [0.42, 0.45, 0.42] : [0.07, 0.065, 0.06], faceBlack: 1, headFwd: M.qrot(headQ, [0, 0, -1]) });
    eyes(head, M.qrot(look, [0, 0, -1]), 0.045 * s * rig.eyeHeight / 1.5, 0.12 * s * rig.eyeHeight / 1.5, headW, F.type === 'under' ? 0.55 : 0.8);
    return out;
  }
  // two small pale eyes on a watcher, so you can see it staring at you out of the dark (no fog on them)
  function eyes(head, fwd, apart, ahead, cam, alpha) {
    const rt = M.norm(M.cross([0, 1, 0], [-fwd[0], -fwd[1], -fwd[2]]));
    for (const sd of [-1, 1]) {
      const p = [head[0] + rt[0] * apart * sd + fwd[0] * ahead, head[1] + 0.01 + fwd[1] * ahead, head[2] + rt[2] * apart * sd + fwd[2] * ahead];
      const to = M.norm(M.sub(cam, p)), r2 = M.norm(M.cross([0, 1, 0], to)), u2 = M.cross(to, r2);
      W8.tags.push({ tex: app.gfx.white, pos: p, right: r2, up: u2, w: 0.04, h: 0.026, alpha, color: [0.92, 0.9, 0.8] });
    }
  }

  function fifthFrame(now, dt, headW, headQW) {
    const F = app.ev.fifth, out = []; if (!F) return out;
    if (F.level !== app.level) { endFifth(now); return out; }
    const e = (now - F.t0) / 1000, G = app.gfx, W = app.world, fwd = M.qrot(headQW, [0, 0, -1]);
    if (F.level === 1) {
      const D = 30, k = Math.max(0, Math.min(1, e / 4, (D - e) / 4));
      G.fog = [0.6, 0.62, 0.58]; G.fogDen = 0.0042 + k * 0.17;
      // footsteps going round you in the fog, closer every lap
      if (e < D - 5 && now > F.next) {
        F.next = now + 420 + Math.random() * 520; F.ang += 0.45 + Math.random() * 0.5;
        const r = 10 - Math.min(6, e * 0.28), p = [headW[0] + Math.sin(F.ang) * r, 0, headW[2] + Math.cos(F.ang) * r];
        p[1] = W.heightAt(p[0], p[2]); app.sound.stepAt(p, 1.1, 0.9);
      }
      // a tall black shape at the edge of what you can see; look at it for a moment and it's gone
      if (e > 19 && e < D - 4 && !F.figDone) {
        if (!F.fig) { const a = Math.atan2(fwd[0], fwd[2]) + (Math.random() - 0.5) * 0.7, p = [headW[0] + Math.sin(a) * 6.5, 0, headW[2] + Math.cos(a) * 6.5]; p[1] = W.heightAt(p[0], p[2]); F.fig = { pos: p, seen: 0, yaw: Math.atan2(headW[0] - p[0], headW[2] - p[2]) }; }
        const to = M.norm(M.sub([F.fig.pos[0], F.fig.pos[1] + 1.6, F.fig.pos[2]], headW));
        if (M.dot(to, fwd) > 0.85) F.fig.seen += dt;
        if (F.fig.seen > 1.1) { F.figDone = true; app.buzz(0, 0.6, 80); app.buzz(1, 0.6, 80); }
        else if (app.monPose) out.push({ bones: new Float32Array(app.monPose.pose({ pos: F.fig.pos, yaw: F.fig.yaw, phase: 0, run: 0, climb: 0, lunge: 0, look: headW, twitch: 0.25, t: e, scale: 3.2 / app.monPose.height })), set: 'monster', tint: [0.035, 0.035, 0.04] });
      }
      if (e > D) endFifth(now);
    } else if (F.level === 2) {
      const D = 26;
      app.scene.dim = F.endAt ? 1 : e < 0.6 ? 1 - (e / 0.6) * 0.88 : 0.12;
      if (!F.done && now > F.next) {
        const d = Math.hypot(F.pos[0] - headW[0], F.pos[2] - headW[2]), n = 2 + ((Math.random() * 3) | 0), at = F.pos.slice();
        for (let i = 0; i < n; i++) setTimeout(() => app.sound.playAt('tap2', at, 1.6, 0.68 + Math.random() * 0.2), i * (90 + Math.random() * 70));
        if (d < 6) { app.shake = Math.max(app.shake || 0, 0.35 * (1 - d / 6)); setTimeout(() => { if (!app.dead) app.shake = 0; }, 250); }
        // it moves on through the ducts toward you
        const p = F.pos.slice();
        for (let k = 0; k < 12; k++) { const wp = W.route ? W.route([p[0], 1, p[2]], headW) : headW, dx = wp[0] - p[0], dz = wp[2] - p[2], l = Math.hypot(dx, dz) || 1, st = Math.min(l, 0.25); p[0] += (dx / l) * st; p[2] += (dz / l) * st; }
        F.pos = [p[0], F.pos[1], p[2]];
        F.next = now + 600 + Math.random() * 700 - Math.min(400, e * 15);
        if (d < 1.5 || e > D - 2) {
          // right above you
          F.done = true; F.endAt = now + 1500;
          app.sound.playAt('tap2', [headW[0], headW[1] + 0.6, headW[2]], 2.0, 0.6);
          app.shake = 0.8; setTimeout(() => { if (!app.dead) app.shake = 0; }, 400); app.buzz(0, 1, 200); app.buzz(1, 1, 200);
        }
      }
      if ((F.endAt && now > F.endAt) || e > D + 2) endFifth(now);
    } else {
      const D = 32, rise = Math.max(0, Math.min(1, e / 6, (D - e) / 6));
      app.scene.flickerAll = e < D - 3;
      app.floodY = app.scene.flood = W.WATER + (0.42 - W.WATER) * rise;
      if (e > D) endFifth(now);
    }
    return out;
  }

  function quadsDot(quads, p, head) {
    if (!app.dotTex) { const c = V.canvas(32, 32), x = c.getContext('2d'); x.fillStyle = '#ff3b2b'; x.beginPath(); x.arc(16, 16, 12, 0, 7); x.fill(); app.dotTex = app.gfx.texture(c, { mips: false, clamp: true }); }
    const toHead = M.norm(M.sub(head, p)), right = M.norm(M.cross([0, 1, 0], toHead)), up = M.cross(toHead, right);
    quads.push({ tex: app.dotTex, pos: M.addScaled(p, toHead, 0.004), right, up, w: 0.014, h: 0.014, noDepth: true });
  }
  app.buzz = (i, strength, ms) => {
    try {
      const src = app.vr && app.vr.src && app.vr.src[i];
      const ha = src && src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0];
      if (ha && ha.pulse) ha.pulse(strength, ms);
    } catch (e) {}
  };


  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', boot); else boot();
})();
