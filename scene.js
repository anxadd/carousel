/* The room: concrete wall, projector, light. Only looks, no app logic.
   It draws a frame only while something is moving. */
async function startScene() {
  await booted;                       /* files first, then the heavy drawing */
  await new Promise(ok => setTimeout(ok, 30));
  const T = THREE, SLOTS = 24, STEP = Math.PI * 2 / SLOTS, D = 10, TAN = Math.tan(Math.PI / 9);
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  T.ColorManagement.enabled = true; T.ColorManagement.legacyMode = false;
  let r;
  try { r = new T.WebGLRenderer({ canvas: $('room'), antialias: true }); } catch (e) { return; }
  r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;   /* shadows are redrawn only when the tray moves */
  const s = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .1, 40); cam.position.z = D; s.background = new T.Color('#0d0e10');
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  const tex = c => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
  const mat = (color, rough = .6, metal = 0, more) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...more });

  /* what shiny parts reflect: a dark room with a cool window, a warm lamp and a thin strip light */
  {
    const e = new T.Scene(), box = (c, w, h, d, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c[0], c[1], c[2]), side: T.DoubleSide })); o.position.set(x, y, z); e.add(o); };
    box([.012, .014, .02], 20, 20, 20, 0, 0, 0); box([1.3, 1.6, 2.4], 11, 5, .1, 0, 3, -9); box([7, 5.2, 3.6], 3, .1, 3, 4, 9, 3); box([3, 3, 3], .3, 6, .1, -8, 3, 5); box([.25, .22, .2], 20, .1, 20, 0, -8, 0);
    const p = new T.PMREMGenerator(r); s.environment = p.fromScene(e, .03).texture; p.dispose();
  }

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
    for (let i = 0; i < 20; i++) {          /* water stains running down */
      const x = rnd() * w, q = 20 + rnd() * 80, h = 200 + rnd() * 700, a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, `rgba(12,12,16,${.03 + rnd() * .06})`); a.addColorStop(1, 'rgba(12,12,16,0)');
      g.fillStyle = a; g.fillRect(x, 0, q, h);
    }
    g.fillStyle = '#1d1d1f'; g.fillRect(0, 0, w, 5); g.fillRect(0, 0, 5, w); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, 5, w, 2); g.fillRect(5, 0, 2, w);
    for (const [x, y] of [[170, 170], [854, 170], [170, 854], [854, 854]]) {
      g.fillStyle = '#25262a'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 16, .3, 2.6); g.stroke();
    }
  }));
  con.wrapS = con.wrapT = T.RepeatWrapping; con.repeat.set(12, 12);
  const wall = new T.Mesh(new T.PlaneGeometry(48, 48), new T.MeshLambertMaterial({ color: '#a9a9ad', map: con })); wall.position.set(1.3, .6, -.02); s.add(wall);

  /* the projected picture */
  const gate = document.createElement('canvas'), soft = tex(gate); let filmKey = '';
  function cutFilm(w, h) {                 /* rounded film frame, a little brighter in the middle */
    const k = w + 'x' + h; if (k === filmKey) return; filmKey = k;
    const q = Math.min(1, 1024 / w), g = (gate.width = Math.round(w * q), gate.height = Math.round(h * q), gate.getContext('2d'));
    g.scale(q, q); g.beginPath(); g.moveTo(16, 0); g.arcTo(w, 0, w, h, 16); g.arcTo(w, h, 0, h, 16); g.arcTo(0, h, 0, 0, 16); g.arcTo(0, 0, w, 0, 16); g.closePath();
    const a = g.createRadialGradient(w / 2, h * .46, 0, w / 2, h * .5, Math.hypot(w, h) * .56);
    a.addColorStop(0, '#ffffff'); a.addColorStop(.45, '#dcdcdc'); a.addColorStop(1, '#6c6c6c');
    g.fillStyle = a; g.fill(); g.save(); g.clip();
    for (let i = 0; i < w * h / 5200; i++) { g.fillStyle = rnd() > .4 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.13)'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.4, 1 + rnd() * 1.4); }
    g.restore();
    /* sprocket holes: the lit wall shows through them */
    const edge = innerWidth < 900 ? 15 : 20, hh = edge * .42, n = Math.round((w - 24) / (edge * 1.15)), gap = (w - 24) / n;
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath();
    for (let i = 0; i < n; i++) for (const y of [(edge - hh) / 2 + 1, h - (edge + hh) / 2 - 1]) g.rect(12 + gap * i + gap * .22, y, gap * .56, hh);
    g.fill(); g.globalCompositeOperation = 'source-over'; soft.dispose(); soft.needsUpdate = true;
  }
  const pic = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: soft, transparent: true, toneMapped: false })); s.add(pic);
  const haloC = canvas(256, 256, g => { g.shadowColor = '#fff'; g.shadowBlur = 44; g.shadowOffsetX = 512; g.fillStyle = '#fff'; for (let i = 0; i < 2; i++) g.fillRect(56 - 512, 56, 144, 144); });
  const halo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tex(haloC), transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); s.add(halo);
  const TONES = { blue: ['#070a14', '#3f78ff'], rust: ['#120805', '#ff7a3a'], coal: ['#0a0b0d', '#aab4c8'] };
  const glow = [0, 1].map(() => { const l = new T.PointLight('#fff', 0, 9, 1.4); s.add(l); return l; });
  const beam = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false })); s.add(beam);
  const speck = tex(canvas(32, 32, g => { const a = g.createRadialGradient(16, 16, 0, 16, 16, 16); a.addColorStop(0, '#fff'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 32, 32); }));
  const dust = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: speck, size: .05, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); s.add(dust);
  const motes = Array.from({ length: 130 }, () => [rnd() * 2 - 1, rnd() * 2 - 1, .06 + rnd() * .8]);

  /* projector */
  const P = new T.Group(); P.rotation.x = .56; s.add(P);
  const add = (geo, m, x, y, z, to = P) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const slab = (w, d, h, q) => {
    const a = new T.Shape(), x = w / 2, y = d / 2;
    a.moveTo(-x + q, -y); a.lineTo(x - q, -y); a.quadraticCurveTo(x, -y, x, -y + q); a.lineTo(x, y - q); a.quadraticCurveTo(x, y, x - q, y);
    a.lineTo(-x + q, y); a.quadraticCurveTo(-x, y, -x, y - q); a.lineTo(-x, -y + q); a.quadraticCurveTo(-x, -y, -x + q, -y);
    const g = new T.ExtrudeGeometry(a, { depth: h, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 4, curveSegments: 10 }); g.rotateX(-Math.PI / 2); return g;
  };
  const shell = mat('#d9d1bf', .34), black = mat('#17181b', .42), rubber = mat('#0c0d0e', .8), steel = mat('#c3c4c6', .24, 1), red = mat('#ff4b26', .35);
  const wood = tex(canvas(2048, 1024, (g, w, h) => {
    g.fillStyle = '#38261b'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 256) {           /* four planks */
      g.save(); g.beginPath(); g.rect(0, y, w, 256); g.clip(); g.fillStyle = `rgba(${rnd() > .5 ? '14,9,6' : '104,74,52'},${.08 + rnd() * .16})`; g.fillRect(0, y, w, 256);
      const bend = rnd() * 6, amp = 8 + rnd() * 18;
      for (let i = 0; i < 150; i++) {
        const y0 = y + rnd() * 256; g.strokeStyle = `rgba(${rnd() > .35 ? '16,10,7' : '122,88,62'},${.05 + rnd() * .15})`; g.lineWidth = .6 + rnd() * 2.4; g.beginPath();
        for (let x = 0; x <= w; x += 64) g.lineTo(x, y0 + Math.sin(x / 420 + bend) * amp + Math.sin(x / 130 + y0) * 2); g.stroke();
      }
      g.restore(); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, y, w, 3);
    }
  }));
  wood.wrapS = wood.wrapT = T.RepeatWrapping; wood.repeat.set(4, 1.5);
  const table = add(new T.BoxGeometry(60, .2, 12), mat('#ffffff', .42, 0, { map: wood, envMapIntensity: .35 }), 0, -.96, 3.35); table.castShadow = false;
  /* soft dark contact shadow under the body */
  const under = new T.Mesh(new T.PlaneGeometry(5.6, 5.8).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(canvas(256, 256, g => { g.shadowColor = '#000'; g.shadowBlur = 36; g.shadowOffsetX = 512; g.fillStyle = '#000'; g.fillRect(52 - 512, 52, 152, 152); })) })); under.position.set(0, -.85, .05); P.add(under);
  for (const [x, z] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]]) add(new T.CylinderGeometry(.17, .15, .12, 24), rubber, x, -.8, z);
  add(slab(3.5, 3.5, .42, .5), shell, 0, -.68, 0);
  add(slab(3.42, 3.42, .02, .48), steel, 0, -.21, 0);
  add(slab(3.3, 3.3, .05, .44), black, 0, -.15, 0);
  /* front: vents, lamp, dial, name plate */
  for (let i = 0; i < 13; i++) add(new T.BoxGeometry(.045, .28, .04), rubber, -1.28 + i * .095, -.47, 1.79);
  add(new T.CylinderGeometry(.17, .18, .1, 48).rotateX(Math.PI / 2), steel, 1.2, -.47, 1.84); add(new T.BoxGeometry(.03, .13, .03), red, 1.2, -.42, 1.9);
  const bulb = add(new T.SphereGeometry(.045, 20, 14), new T.MeshBasicMaterial({ color: '#ffb27a' }), .82, -.47, 1.8);
  const plate = add(new T.PlaneGeometry(.78, .17), new T.MeshStandardMaterial({ roughness: .3, metalness: .6, map: tex(canvas(512, 112, (g, w, h) => {
    g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9c4b6'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#efe9da'; g.font = '700 58px Saira,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Carousel', w / 2, h / 2 + 4);
  })) }), .3, -.47, 1.802); plate.castShadow = false;
  /* lens */
  const lens = add(new T.CylinderGeometry(.42, .46, .4, 56).rotateX(Math.PI / 2), black, 0, -.3, -1.95);
  add(new T.CylinderGeometry(.37, .37, .5, 56).rotateX(Math.PI / 2), steel, 0, 0, -.3, lens); add(new T.CylinderGeometry(.41, .41, .22, 56).rotateX(Math.PI / 2), black, 0, 0, -.55, lens);

  const many = (geo, m, n, f, to) => { const o = new T.InstancedMesh(geo, m, n), d = new T.Object3D(); for (let i = 0; i < n; i++) { f(d, i); d.updateMatrix(); o.setMatrixAt(i, d.matrix); } o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const round = (R, y, n) => (d, i) => { const t = (i + .5) / n * Math.PI * 2; d.position.set(Math.sin(t) * R, y, -Math.cos(t) * R); d.rotation.y = -t; };
  const spun = tex(canvas(512, 512, g => {       /* lathe-turned metal */
    g.fillStyle = '#b9babd'; g.fillRect(0, 0, 512, 512); g.translate(256, 256);
    for (let i = 0; i < 720; i++) { g.rotate(Math.PI / 360); const v = .5 + .5 * Math.sin(i / 720 * Math.PI * 4); g.fillStyle = `rgba(${v > .5 ? '255,255,255' : '30,32,36'},${Math.abs(v - .5) * .55 + rnd() * .07})`; g.fillRect(-1.6, 0, 3.4, 256); }
    for (let q = 6; q < 256; q += 3) { g.strokeStyle = `rgba(0,0,0,${rnd() * .13})`; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, q, 0, 7); g.stroke(); }
  }));
  const tray = new T.Group(); P.add(tray);
  add(new T.CylinderGeometry(1.62, 1.62, .1, 96), black, 0, -.02, 0, tray);
  many(new T.BoxGeometry(.06, .13, .035), black, 120, round(1.62, .06, 120), tray);
  add(new T.CylinderGeometry(1.61, 1.61, .1, 96), black, 0, .1, 0, tray);
  add(new T.TorusGeometry(1.61, .022, 12, 110).rotateX(Math.PI / 2), steel, 0, .155, 0, tray);
  add(new T.TorusGeometry(1.32, .014, 10, 96).rotateX(Math.PI / 2), steel, 0, .165, 0, tray);
  many(new T.BoxGeometry(.03, .26, .56), black, SLOTS, round(1.03, .26, SLOTS), tray);       /* slot walls */
  add(new T.CylinderGeometry(.74, .78, .36, 72), black, 0, .28, 0, tray);
  add(new T.CylinderGeometry(.5, .52, .2, 72), steel, 0, .52, 0, tray);
  many(new T.BoxGeometry(.022, .17, .03), black, 64, round(.52, .53, 64), tray);              /* grip */
  add(new T.CylinderGeometry(.47, .49, .03, 72), [steel, new T.MeshStandardMaterial({ map: spun, roughness: .3, metalness: .85 }), steel], 0, .63, 0, tray);
  add(new T.BoxGeometry(.05, .02, .26), red, 0, .65, -.29, tray);
  const lab = document.createElement('canvas'); lab.width = lab.height = 1024; const labT = tex(lab);
  const ring = add(new T.RingGeometry(1.33, 1.57, 72).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: labT, roughness: .55 }), 0, .156, 0, tray); ring.castShadow = false;
  const slideG = new T.BoxGeometry(.52, .6, .06), card = mat('#ffffff', .62), film = mat('#ffffff', .3, 0, { map: tex(canvas(208, 240, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9c4b8'; g.fillRect(24, 34, w - 48, h - 92);
    const a = g.createLinearGradient(0, 40, 0, h - 60); a.addColorStop(0, '#20366f'); a.addColorStop(.55, '#a0522a'); a.addColorStop(1, '#1c1210'); g.fillStyle = a; g.fillRect(28, 38, w - 56, h - 100);
    g.fillStyle = '#8c877c'; for (let i = 0; i < 3; i++) g.fillRect(30, h - 42 + i * 11, 70 + i * 22, 3);
  })) }), slides = new T.InstancedMesh(slideG, [card, card, card, card, film, film], SLOTS); slides.castShadow = true; tray.add(slides);

  const lamp = new T.SpotLight('#ffd9ad', 1.75, 0, .8, 1); lamp.castShadow = true; { const q = matchMedia('(pointer:coarse)').matches ? 1024 : 2048; lamp.shadow.mapSize.set(q, q); }; lamp.shadow.radius = 5; lamp.shadow.bias = -.0008; lamp.shadow.camera.near = 1; lamp.shadow.camera.far = 16; s.add(lamp, lamp.target);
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
      const y = .47 + (here ? a.lift * .2 : 0) + (on && i === st.n && i ? a.drop * 2.2 : 0);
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
    halo.position.set(cx, cy, -.01); halo.scale.set(w + Math.min(w, h) * .9, h + Math.min(w, h) * .9, 1);
    glow[0].position.set(cx - w * .22, cy, 1.5); glow[1].position.set(cx + w * .22, cy - h * .2, 1.5);
    const [tx, ty, v] = at(box2.left + box2.width / 2, box2.top + box2.height * .45, 4.2);
    P.visible = beam.visible = box2.height > 60;
    P.position.set(tx, ty, 4.2); P.scale.setScalar(Math.max(.01, Math.min(box2.width * .98 / 3.7, box2.height * 1.04 / 3.25) * v)); P.updateMatrixWorld(true);
    lamp.position.set(tx + 2.4, ty + 6.4, 6.6); lamp.target.position.set(tx, ty, 4.2);
    const e = P.localToWorld(new T.Vector3(0, -.2, -2.55)), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [cx + x * w / 2, cy + y * h / 2, .01]), V = [], C = [];
    for (let i = 0; i < 4; i++) { V.push(e.x, e.y, e.z, ...c[i], ...c[(i + 1) % 4]); C.push(1, 1, 1, .12, .12, .12, .12, .12, .12); }
    beam.geometry.setAttribute('position', new T.Float32BufferAttribute(V, 3)); beam.geometry.setAttribute('color', new T.Float32BufferAttribute(C, 3)); beam.geometry.computeBoundingSphere();
    dust.visible = P.visible; dust.material.size = 3.4 * 2 * D * TAN / Hh; const M = [];
    for (const [x, y, k] of motes) M.push(e.x + (cx + x * w / 2 - e.x) * k, e.y + (cy + y * h / 2 - e.y) * k, e.z * (1 - k) + .05);
    dust.geometry.setAttribute('position', new T.Float32BufferAttribute(M, 3)); dust.geometry.computeBoundingSphere();
    wake();
  }
  let raf = 0, last = 0, posed = '';
  const shown = new T.Color(), shownG = new T.Color();
  function frame(t) {
    raf = 0; const dt = Math.min(.1, last ? (t - last) / 1000 : .016); last = t;
    const f = still ? 1 : 1 - Math.exp(-dt * 13), to = (x, y, k = f) => Math.abs(y - x) < .0015 ? y : x + (y - x) * k;
    const lift = Math.abs(b.rot - a.rot) < .03 ? 1 : 0;
    a.rot = to(a.rot, b.rot); a.L = to(a.L, b.L, still ? 1 : 1 - Math.exp(-dt * 22)); a.lift = to(a.lift, lift); a.drop = still ? 0 : Math.max(0, a.drop - dt * 3.2);
    shown.lerp(col, f); shownG.lerp(gl, f);
    const pose = [a.rot, a.lift, a.drop, st.n, st.cur, P.scale.x, P.position.y].join();
    if (pose !== posed) { posed = pose; tray.rotation.y = a.rot; place(); r.shadowMap.needsUpdate = true; }
    pic.material.color.copy(shown); pic.material.opacity = .95 * a.L;
    glow.forEach(l => { l.color.copy(shownG); l.intensity = 1.25 * a.L; });
    halo.material.color.copy(shownG); halo.material.opacity = .62 * a.L; dust.material.color.copy(shownG); dust.material.opacity = .5 * a.L; bulb.material.color.setRGB(1, .35 + .3 * a.L, .1 + .25 * a.L);
    beam.material.color.copy(shownG); beam.material.opacity = .045 * a.L;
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
  $('room').addEventListener('webglcontextrestored', () => { document.body.classList.remove('nogl'); posed = ''; wake(); });
  document.fonts && document.fonts.load('700 40px Saira').catch(() => {}).then(() => { lk = ''; labels(); wake(); });
  document.body.classList.remove('nogl'); shown.copy(col); shownG.copy(gl);
  layout(); draw();
}
