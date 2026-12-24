/* The room: concrete wall, projector, light. Only looks, no app logic.
   It draws a frame only while something is moving. */
function startScene() {
  const T = THREE, SLOTS = 24, STEP = Math.PI * 2 / SLOTS, D = 10, TAN = Math.tan(Math.PI / 9);
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  T.ColorManagement.enabled = true; T.ColorManagement.legacyMode = false;
  let r;
  try { r = new T.WebGLRenderer({ canvas: $('room'), antialias: true }); } catch (e) { return; }
  r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  const s = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .1, 40); cam.position.z = D; s.background = new T.Color('#0d0e10');
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  const tex = c => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
  const mat = (color, rough = .6, metal = 0, more) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...more });

  /* concrete */
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const con = tex(canvas(1024, 1024, (g, w) => {
    g.fillStyle = '#77756f'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 240; i++) {
      const x = rnd() * w, y = rnd() * w, q = 40 + rnd() * 170, a = g.createRadialGradient(x, y, 0, x, y, q), c = rnd() > .5 ? '255,250,240' : '20,20,24';
      a.addColorStop(0, `rgba(${c},.055)`); a.addColorStop(1, `rgba(${c},0)`); g.fillStyle = a; g.fillRect(x - q, y - q, q * 2, q * 2);
    }
    for (let i = 0; i < 26000; i++) { g.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.09)'; g.fillRect(rnd() * w, rnd() * w, 1 + rnd() * 2, 1 + rnd() * 2); }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${.12 + rnd() * .25})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * w, 1 + rnd() * 4, 1 + rnd() * 2.5, rnd() * 3, 0, 7); g.fill(); }
    g.fillStyle = '#1d1d1f'; g.fillRect(0, 0, w, 5); g.fillRect(0, 0, 5, w); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, 5, w, 2); g.fillRect(5, 0, 2, w);
    for (const [x, y] of [[170, 170], [854, 170], [170, 854], [854, 854]]) {
      g.fillStyle = '#25262a'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 16, .3, 2.6); g.stroke();
    }
  }));
  con.wrapS = con.wrapT = T.RepeatWrapping; con.repeat.set(12, 12);
  const wall = new T.Mesh(new T.PlaneGeometry(48, 48), mat('#ffffff', .95, 0, { map: con })); wall.position.set(1.3, .6, -.02); s.add(wall);

  /* the projected picture */
  const film = document.createElement('canvas'), soft = tex(film); let filmKey = '';
  function cutFilm(w, h) {                 /* rounded film frame, a little brighter in the middle */
    const k = w + 'x' + h; if (k === filmKey) return; filmKey = k;
    const q = Math.min(1, 1024 / w), g = (film.width = Math.round(w * q), film.height = Math.round(h * q), film.getContext('2d'));
    g.scale(q, q); g.beginPath(); g.moveTo(16, 0); g.arcTo(w, 0, w, h, 16); g.arcTo(w, h, 0, h, 16); g.arcTo(0, h, 0, 0, 16); g.arcTo(0, 0, w, 0, 16); g.closePath();
    const a = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2); a.addColorStop(0, '#ffffff'); a.addColorStop(1, '#9c9c9c');
    g.fillStyle = a; g.fill(); soft.dispose(); soft.needsUpdate = true;
  }
  const pic = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: soft, transparent: true, toneMapped: false })); s.add(pic);
  const TONES = { blue: ['#1b44a6', '#3f78ff'], rust: ['#8c3513', '#ff7a3a'], coal: ['#24262a', '#aab4c8'] };
  const glow = [0, 1].map(() => { const l = new T.PointLight('#fff', 0, 9, 1.4); s.add(l); return l; });
  const beam = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false })); s.add(beam);

  /* projector */
  const P = new T.Group(); P.rotation.x = .56; s.add(P);
  const add = (geo, m, x, y, z, to = P) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const slab = (w, d, h, q) => {
    const a = new T.Shape(), x = w / 2, y = d / 2;
    a.moveTo(-x + q, -y); a.lineTo(x - q, -y); a.quadraticCurveTo(x, -y, x, -y + q); a.lineTo(x, y - q); a.quadraticCurveTo(x, y, x - q, y);
    a.lineTo(-x + q, y); a.quadraticCurveTo(-x, y, -x, y - q); a.lineTo(-x, -y + q); a.quadraticCurveTo(-x, -y, -x + q, -y);
    const g = new T.ExtrudeGeometry(a, { depth: h, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 4, curveSegments: 10 }); g.rotateX(-Math.PI / 2); return g;
  };
  const shell = mat('#d6d0c2', .5), black = mat('#151618', .45), steel = mat('#9b9c9e', .3, .85), red = mat('#ff4b26', .5);
  const table = add(new T.BoxGeometry(60, .2, 12), mat('#1b1a19', .75), 0, -.86, 3.6); table.castShadow = false;
  add(slab(3.5, 3.5, .5, .35), shell, 0, -.7, 0);
  add(slab(3.2, 3.2, .06, .3), black, 0, -.14, 0);
  for (let i = 0; i < 9; i++) add(new T.BoxGeometry(.05, .26, .02), black, -1.4 + i * .11, -.42, 1.81);
  add(new T.CylinderGeometry(.13, .13, .08, 32).rotateX(Math.PI / 2), steel, 1.3, -.42, 1.84);
  const lens = add(new T.CylinderGeometry(.36, .4, .7, 40).rotateX(Math.PI / 2), black, 0, -.32, -2.1);
  add(new T.TorusGeometry(.37, .03, 12, 40), steel, 0, 0, -.33, lens);

  const tray = new T.Group(); P.add(tray);
  add(new T.CylinderGeometry(1.6, 1.6, .2, 72), black, 0, .06, 0, tray);
  add(new T.CylinderGeometry(.72, .72, .5, 60), black, 0, .24, 0, tray);
  add(new T.TorusGeometry(1.6, .03, 10, 90).rotateX(Math.PI / 2), steel, 0, .15, 0, tray);
  add(new T.CylinderGeometry(.6, .6, .03, 60), steel, 0, .5, 0, tray);
  add(new T.BoxGeometry(.8, .1, .13), black, 0, .55, 0, tray); add(new T.BoxGeometry(.1, .11, .14), red, 0, .55, -.0, tray);
  const lab = document.createElement('canvas'); lab.width = lab.height = 1024; const labT = tex(lab);
  const ring = add(new T.RingGeometry(1.33, 1.57, 72).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: labT, roughness: .7 }), 0, .166, 0, tray); ring.castShadow = false;
  const slideG = new T.BoxGeometry(.52, .6, .06), slides = new T.InstancedMesh(slideG, mat('#ffffff', .7), SLOTS); slides.castShadow = true; tray.add(slides);

  const lamp = new T.SpotLight('#ffe2bd', 2.1, 0, .5, .9); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.0008; lamp.shadow.camera.near = 1; lamp.shadow.camera.far = 16; s.add(lamp, lamp.target);
  s.add(new T.HemisphereLight('#8ea2c4', '#0a0a0c', .2));

  /* state: a = now on screen, b = where it is heading */
  const st = { n: 0, cur: 0, tone: 'blue' }, a = { rot: 0, L: 0, drop: 0, lift: 0 }, b = { rot: 0, L: 1 };
  const col = new T.Color(TONES.blue[0]), gl = new T.Color(TONES.blue[1]), m4 = new T.Matrix4(), q4 = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), pos = new T.Vector3(), scl = new T.Vector3(), cc = new T.Color();
  const idx = k => st.n < SLOTS ? k : k + SLOTS * Math.round((st.cur - k) / SLOTS);
  let lk = '';
  function labels() {
    const k2 = Array.from({ length: SLOTS }, (_, k) => idx(k)).join() + st.n; if (k2 === lk) return; lk = k2;
    const g = lab.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#17181a'; g.fillRect(0, 0, 1024, 1024);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < SLOTS; k++) {
      const i = idx(k); g.setTransform(1, 0, 0, 1, 512, 512); g.rotate(k * STEP);
      g.fillStyle = i === 0 ? '#ff6a45' : i > 0 && i <= st.n ? '#f4f1ea' : '#5c5d60'; g.font = `700 ${i === 0 ? 40 : 50}px Saira,sans-serif`;
      if (i >= 0) g.fillText(i === 0 ? 'Now' : i, 0, -470);
    }
    labT.needsUpdate = true;
  }
  function place() {
    for (let k = 0; k < SLOTS; k++) {
      const i = idx(k), on = i >= 0 && i <= st.n, t = k * STEP, here = i === st.cur;
      const y = .44 + (here ? a.lift * .2 : 0) + (on && i === st.n && i ? a.drop * 2.2 : 0);
      pos.set(Math.sin(t) * 1.04, y, -Math.cos(t) * 1.04); q4.setFromAxisAngle(Y, Math.PI / 2 - t); scl.setScalar(on ? 1 : 0.0001);
      slides.setMatrixAt(k, m4.compose(pos, q4, scl)); slides.setColorAt(k, cc.set(i === 0 ? '#ff4b26' : here ? '#ffffff' : '#cfc9bb'));
    }
    slides.instanceMatrix.needsUpdate = true; slides.instanceColor.needsUpdate = true;
  }
  let box, box2;
  function layout() {
    const W = innerWidth, Hh = $('app').clientHeight || innerHeight;
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(W, Hh, false); $('room').style.height = Hh + 'px';
    cam.aspect = W / Hh; cam.updateProjectionMatrix();
    const at = (x, y, z) => { const u = 2 * (D - z) * TAN / Hh; return [(x - W / 2) * u, (Hh / 2 - y) * u, u]; };
    box = $('wall').getBoundingClientRect(); box2 = $('tray').getBoundingClientRect();
    const [cx, cy, u] = at(box.left + box.width / 2, box.top + box.height / 2, 0), w = box.width * u, h = box.height * u;
    cutFilm(Math.round(box.width) || 1, Math.round(box.height) || 1);
    pic.position.set(cx, cy, 0); pic.scale.set(w, h, 1);
    glow[0].position.set(cx - w * .22, cy, 1.5); glow[1].position.set(cx + w * .22, cy - h * .2, 1.5);
    const [tx, ty, v] = at(box2.left + box2.width / 2, box2.top + box2.height * .5, 4.2);
    P.visible = beam.visible = box2.height > 60;
    P.position.set(tx, ty, 4.2); P.scale.setScalar(Math.max(.01, Math.min(box2.width * .96 / 3.7, box2.height * 1.02 / 2.75) * v)); P.updateMatrixWorld(true);
    lamp.position.set(tx + 2.6, ty + 5, 8.6); lamp.target.position.set(tx, ty, 4.2);
    const e = P.localToWorld(new T.Vector3(0, -.1, -2.3)), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [cx + x * w / 2, cy + y * h / 2, .01]), V = [], C = [];
    for (let i = 0; i < 4; i++) { V.push(e.x, e.y, e.z, ...c[i], ...c[(i + 1) % 4]); C.push(1, 1, 1, .12, .12, .12, .12, .12, .12); }
    beam.geometry.setAttribute('position', new T.Float32BufferAttribute(V, 3)); beam.geometry.setAttribute('color', new T.Float32BufferAttribute(C, 3)); beam.geometry.computeBoundingSphere();
    wake();
  }
  let raf = 0, last = 0;
  const shown = new T.Color(), shownG = new T.Color();
  function frame(t) {
    raf = 0; const dt = Math.min(.05, last ? (t - last) / 1000 : .016); last = t;
    const f = still ? 1 : 1 - Math.exp(-dt * 13), to = (x, y, k = f) => Math.abs(y - x) < .0015 ? y : x + (y - x) * k;
    const lift = Math.abs(b.rot - a.rot) < .03 ? 1 : 0;
    a.rot = to(a.rot, b.rot); a.L = to(a.L, b.L, still ? 1 : 1 - Math.exp(-dt * 22)); a.lift = to(a.lift, lift); a.drop = still ? 0 : Math.max(0, a.drop - dt * 3.2);
    shown.lerp(col, f); shownG.lerp(gl, f);
    tray.rotation.y = a.rot; place();
    pic.material.color.copy(shown); pic.material.opacity = .88 * a.L;
    glow.forEach(l => { l.color.copy(shownG); l.intensity = 1.5 * a.L; });
    beam.material.color.copy(shownG); beam.material.opacity = .07 * a.L;
    r.render(s, cam);
    const off = Math.abs(shown.r - col.r) + Math.abs(shown.g - col.g) + Math.abs(shown.b - col.b) > .004;
    if (a.rot !== b.rot || a.L !== b.L || a.lift !== lift || a.drop || off) wake(); else last = 0;
  }
  const wake = () => { raf ||= requestAnimationFrame(frame); };
  function set(o) {
    Object.assign(st, o); labels(); b.L = 1;
    const goal = st.cur * STEP;                        /* turn the short way round */
    b.rot = a.rot + Math.atan2(Math.sin(goal - a.rot), Math.cos(goal - a.rot));
    col.set(TONES[st.tone][0]); gl.set(TONES[st.tone][1]); wake();
  }
  self.scene = {
    set, layout,
    turn(n, cur, dropped) { set({ n, cur }); if (!still) { b.L = 0; if (dropped) { a.drop = 1; } } }
  };
  new ResizeObserver(layout).observe($('app')); new ResizeObserver(layout).observe($('wall'));
  $('room').addEventListener('webglcontextlost', e => { e.preventDefault(); document.body.classList.add('nogl'); });
  $('room').addEventListener('webglcontextrestored', () => { document.body.classList.remove('nogl'); wake(); });
  document.fonts && document.fonts.load('700 40px Saira').catch(() => {}).then(() => { lk = ''; labels(); wake(); });
  document.body.classList.remove('nogl'); shown.copy(col); shownG.copy(gl);
  layout(); draw();
}
