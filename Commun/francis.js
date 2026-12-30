/* © 2026 Francis Le Coq / $FRANC. Tous droits réservés. Voir LICENSE.
   ============================================================
   FRANCIS — la marionnette animée des jeux de lettres.

   Quatre dessins (Commun/francis/*.webp) recalés sur le même gabarit de 416 × 480 sont posés
   sur un maillage souple : la tête, la queue, l'aile et les pattes bougent chacune de leur côté,
   avec du poids et du retard. Larmes, cœurs, sueur et plumes sont dessinés par-dessus.

     const f = Francis.creer(element);          // remplit l'élément, en gardant les proportions
     f.humeur('inquiet');                        // attitude de fond : zen, inquiet, pleure, triomphe, dort, pendu
     f.jouer('content');                         // geste ponctuel : content, choc, non, bec, coucou
     f.regarder(x, y);                           // tourne la tête vers un point de l'écran
     Francis.confettis();                        // pluie de confettis et de plumes sur tout l'écran

   Sans WebGL, le dessin entier bouge d'un bloc. Si l'appareil demande moins d'animations,
   les mouvements sont réduits et les confettis supprimés.
   ============================================================ */
const Francis = (() => {
  const L = 416, H = 480, SOL = 474, AXE = 216;      // gabarit des dessins
  const NX = 24, NY = 28;                            // maillage
  const TAU = Math.PI * 2;
  const DOSSIER = new URL('francis/', document.currentScript.src).href;
  const PLUME = new URL('../Visuels/plume_or.png', document.currentScript.src).href;
  const CALME = matchMedia('(prefers-reduced-motion: reduce)');

  /* repères relevés sur chaque dessin : yeux [x, y, rayon x, rayon y], départ des larmes, paupière */
  const VISAGES = {
    zen:    { yeux: [[239, 144, 26, 22], [306, 142, 20, 22]], paupiere: '#5d3b2c' },
    joie:   { yeux: [[238, 138, 25, 23], [313, 137, 22, 23]], larmes: [[222, 158], [326, 156]] },
    triste: { yeux: [[241, 146, 23, 20], [308, 148, 19, 20]], larmes: [[220, 172], [313, 178]], paupiere: '#b5652f' },
    choc:   { yeux: [[251, 133, 30, 29], [331, 137, 29, 29]], larmes: [[230, 160], [340, 166]] },
  };

  const borne = (v, a, b) => v < a ? a : v > b ? b : v;
  const doux = (a, b, x) => { const t = borne((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hasard = (a, b) => a + Math.random() * (b - a);
  const ressort = (s, but, f, amorti, dt) => {       // s = [position, vitesse]
    const w = f * TAU, n = Math.ceil(dt / .012), h = dt / n;
    for (let i = 0; i < n; i++) { s[1] += (w * w * (but - s[0]) - 2 * amorti * w * s[1]) * h; s[0] += s[1] * h; }
    return s[0];
  };

  /* ---------------------------------------------------------------- images */
  const images = {}, pretes = {};
  const plume = new Image(); plume.src = PLUME;
  for (const n of Object.keys(VISAGES)) {
    const im = images[n] = new Image();
    im.onload = () => { pretes[n] = true; };
    im.src = DOSSIER + n + '.webp';
  }

  /* --------------------------------------------------------------- maillage */
  const sommets = [], triangles = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const x = L * i / NX, y = H * j / NY;
    // la tête s'arrête où commence la queue : une frontière qui descend en biais sous le béret
    const bord = 146 + 34 * doux(130, 172, y) - 22 * doux(215, 262, y);
    const tete = doux(300, 212, y) * doux(bord - 9, bord + 9, x);
    const queue = doux(0, 118, (x - 160) * -.93 + (y - 292) * -.36) * (1 - doux(bord - 16, bord, x)) * (1 - doux(300, 352, y));
    const e = Math.hypot((x - 134) / 74, (y - 326) / 62);
    const aile = (1 - doux(.62, 1.15, e)) * doux(6, 92, Math.hypot(x - 192, y - 284)) * (1 - queue * .7) * (1 - tete);
    const bas = doux(392, 432, y), partage = 209 + (y > 440 ? (y - 440) * .3 : 0);
    sommets.push({ x, y, tete, queue, aile, pg: bas * (1 - doux(partage - 8, partage + 8, x)), pd: bas * doux(partage - 8, partage + 8, x) });
    if (i < NX && j < NY) { const a = j * (NX + 1) + i, b = a + NX + 1; triangles.push(a, a + 1, b, a + 1, b + 1, b); }
  }

  /* Déplace un point du dessin selon la pose, encore dans le repère du dessin (pieds en AXE, SOL). */
  function plier(p, s) {
    let x = s.x, y = s.y;
    if (s.queue) {
      const a = p.queue * s.queue, c = Math.cos(a), n = Math.sin(a), dx = x - 160, dy = y - 292;
      x += (160 + dx * c - dy * n - x) * 1; y += (292 + dx * n + dy * c - y) * 1;
    }
    if (s.aile) {
      const a = p.aile * s.aile, c = Math.cos(a), n = Math.sin(a), dx = x - 192, dy = y - 284;
      x = 192 + dx * c - dy * n; y = 284 + dx * n + dy * c;
    }
    if (s.tete) {
      const a = p.tete * s.tete, c = Math.cos(a), n = Math.sin(a), dx = x - 228, dy = y - 282;
      x = 228 + dx * c - dy * n + p.tx * s.tete; y = 282 + dx * n + dy * c + p.ty * s.tete;
    }
    y -= p.pg * s.pg + p.pd * s.pd;
    x += p.penche * (SOL - y) * .9;                  // se pencher : cisaillement, les pieds restent posés
    return [AXE + (x - AXE) * p.sx, SOL + (y - SOL) * p.sy];
  }
  /* Poids d'un point quelconque, par interpolation du maillage. */
  function poids(x, y) {
    const i = borne(Math.round(x / L * NX), 0, NX), j = borne(Math.round(y / H * NY), 0, NY), s = sommets[j * (NX + 1) + i];
    return { ...s, x, y };
  }

  /* ----------------------------------------------------- WebGL, un seul pour tous */
  let gl = null, toile = null, prog = null, tampon = null, indices = null, textures = {}, sansGL = false, echelleGL = null;
  const donnees = new Float32Array(sommets.length * 4);
  function initGL() {
    toile = document.createElement('canvas');
    const o = { alpha: true, premultipliedAlpha: true, antialias: true };
    gl = toile.getContext('webgl2', o) || toile.getContext('webgl', o);
    if (!gl) { sansGL = true; return; }
    toile.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; textures = {}; });
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec4 p;uniform vec2 r;varying vec2 u;void main(){u=p.zw;gl_Position=vec4(p.x/r.x*2.-1.,1.-p.y/r.y*2.,0.,1.);}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,u);}'));
    gl.linkProgram(prog); gl.useProgram(prog); echelleGL = gl.getUniformLocation(prog, 'r');
    tampon = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
    const a = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 0, 0);
    indices = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  function texture(nom) {
    if (textures[nom]) return textures[nom];
    const t = gl.createTexture(), v2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, images[nom]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (v2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return textures[nom] = t;
  }

  /* -------------------------------------------------------------- attitudes
     Chaque attitude reçoit t (secondes écoulées), u (0→1 pour un geste) et modifie la pose p.
     k vaut 1, ou moins quand l'appareil demande des animations réduites. */
  const ATTITUDES = {
    zen: { visage: 'zen', pose(p, t, k) {
      p.sy += Math.sin(t * 2.1) * .012 * k; p.sx -= Math.sin(t * 2.1) * .007 * k;
      p.tete += Math.sin(t * .8) * .035 * k; p.queue += Math.sin(t * 1.4) * .05 * k; p.aile += Math.sin(t * 2.1) * .02 * k;
    } },
    inquiet: { visage: 'zen', pose(p, t, k, f) {
      p.x += Math.sin(t * 41) * 1.5 * k; p.sy -= .03; p.sx += .015;
      p.tete += (Math.sin(t * 1.9) > 0 ? .07 : -.05) * doux(0, .25, Math.abs(Math.sin(t * 1.9))) * k + .02; p.ty += 7;
      p.queue -= .16; p.pd += Math.max(0, Math.sin(t * 13)) * 9 * k;
      f.toutes('sueur', .55, () => f.goutte());
    } },
    pleure: { visage: 'triste', pose(p, t, k, f) {
      const c = t % 4.2, cri = doux(2.4, 2.75, c) * (1 - doux(3.75, 4.1, c)), sanglot = Math.pow(Math.max(0, Math.sin(t * 6.4)), 3);
      p.sy += (-.045 + sanglot * .035 + cri * .05) * k; p.sx += .02 - cri * .03;
      p.tete += (.09 * (1 - cri) - .13 * cri + Math.sin(t * 34) * .012 * cri) * k; p.ty += 9 * (1 - cri) + sanglot * 5;
      p.queue -= .24 - cri * .1; p.aile += sanglot * .08 + cri * (.22 + Math.sin(t * 21) * .12) * k;
      f.toutes('larme', cri > .4 ? .035 : .16, () => f.larme(cri > .4));
      f.flaque = Math.min(1, f.flaque + .0016);
    } },
    triomphe: { visage: 'joie', pose(p, t, k, f) {
      const b = t * 2.15, m = b % 8, pas = Math.floor(b) % 2 ? 1 : -1, s = Math.abs(Math.sin(b * Math.PI));
      if (m < 6) { p.y += s * 26 * k; p.penche += pas * .1 * Math.sin((b % 1) * Math.PI) * k; p.tete -= pas * .1 * k; }
      else { const u = (m - 6) / 2; p.y += Math.sin(u * Math.PI) * 92 * k; p.tour = u * TAU * (k === 1 ? 1 : 0); }
      p.sy += (s - .5) * .07 * k; p.sx -= (s - .5) * .05 * k;
      p.aile += (.35 + Math.sin(t * 24) * .33) * k; p.queue += Math.sin(b * Math.PI) * .16 * k;
      f.toutes('coeur', .42, () => f.coeur());
    } },
    dort: { visage: 'zen', pose(p, t, k, f) {
      p.sy += Math.sin(t * 1.2) * .024 * k - .025; p.sx -= Math.sin(t * 1.2) * .012 * k;
      p.tete += .17 + Math.sin(t * 1.2) * .03 * k; p.ty += 15; p.queue -= .2; p.cligne = 1;
      f.toutes('zzz', 1.3, () => f.ajouter({ genre: 'z', x: 330, y: 95, vx: 16, vy: -34, vie: 2.4, taille: 26 }));
    } },
    pendu: { visage: 'triste', pose(p, t, k, f) {
      p.aile += .5 + Math.sin(t * 3.1) * .1 * k + (t % 3.4 < .7 ? Math.sin(t * 30) * .3 : 0) * k; p.queue += .3 + Math.sin(t * 2.1) * .07 * k;
      p.tete += Math.sin(t * 2.1 - .8) * .12 * k; p.sy += .035; p.sx -= .02;
      f.toutes('larme', .13, () => f.larme(false));
    } },
    /* --- gestes ponctuels --- */
    content: { visage: 'joie', duree: 1.5, pose(p, t, k, f, u) {
      const s = Math.abs(Math.sin(u * Math.PI * 2)); p.y += s * 48 * (1 - u * .35) * k;
      p.sy += (s < .22 ? -.09 : .04) * (1 - u) * k; p.sx += (s < .22 ? .07 : -.03) * (1 - u) * k;
      p.aile += (.3 + Math.sin(t * 27) * .34) * (1 - doux(.8, 1, u)) * k; p.tete -= .09 * Math.sin(u * Math.PI); p.queue += Math.sin(t * 11) * .13 * k;
      f.une('coeurs', () => { for (let i = 0; i < 4; i++) setTimeout(() => f.coeur(), i * 110); });
    } },
    choc: { visage: 'choc', duree: 1.35, pose(p, t, k, f, u) {
      const saut = Math.sin(borne(u / .3, 0, 1) * Math.PI); p.y += saut * 60 * k; p.sy += saut * .13 * k; p.sx -= saut * .07 * k;
      p.penche -= .06 * (1 - doux(.7, 1, u)); p.tete -= .13 * (1 - doux(.75, 1, u)) * k;
      p.x += Math.sin(t * 52) * 3.4 * (u > .3 ? 1 - u : 0) * k; p.aile += (.75 * (1 - doux(.35, .9, u))) * k; p.queue += .22 * (1 - u);
      p.exorbite = Math.sin(borne(u / .75, 0, 1) * Math.PI);
      f.une('gouttes', () => { for (let i = 0; i < 6; i++) f.goutte(true); });
    } },
    non: { visage: 'zen', duree: 1, pose(p, t, k, f, u) {
      const a = Math.sin(u * TAU * 2.5) * (1 - u); p.tx += a * 15 * k; p.tete += a * .07 * k; p.ty += 5 * Math.sin(u * Math.PI); p.cligne = Math.max(p.cligne, .55 * Math.sin(u * Math.PI));
    } },
    bec: { duree: .75, pose(p, t, k, f, u) {
      const a = Math.pow(Math.max(0, Math.sin(u * TAU * 1 )), 1) + Math.max(0, Math.sin(u * TAU - Math.PI)) * .9;
      p.tete += a * .34 * k; p.ty += a * 26 * k; p.penche += a * .05 * k; p.queue += a * .2 * k;
    } },
    coucou: { duree: 1.4, pose(p, t, k, f, u) {
      const a = Math.sin(u * Math.PI); p.aile += (a * .85 + Math.sin(t * 17) * .22 * a) * k; p.tete -= a * .1 * k; p.penche += a * .035;
    } },
  };

  /* ---------------------------------------------------------- une marionnette */
  const vivants = new Set();
  class Marionnette {
    constructor(el, options) {
      this.el = el; this.opt = options || {};
      this.toile = document.createElement('canvas'); this.toile.className = 'francis-toile'; this.toile.setAttribute('aria-hidden', 'true');
      el.appendChild(this.toile); this.ctx = this.toile.getContext('2d');
      this.fond = 'zen'; this.geste = null; this.t0 = this.tg = 0; this.t = Math.random() * 5;
      this.visage = 'zen'; this.pop = 1; this.flaque = 0; this.grains = []; this.minuteurs = {};
      this.oeil = [0, 0]; this.vise = null; this.cligne = 2; this.rTete = [0, 0]; this.rQueue = [0, 0]; this.precY = 0;
      /* place : où poser le point « ancre » du dessin dans la toile (pixels CSS), à quelle échelle, avec quel angle */
      this.place = null; this.dessous = this.dessus = null;
      this.prochain = hasard(4, 8);
      vivants.add(this); lancer();
    }
    humeur(nom) {
      if (this.fond === nom) return this;
      this.fond = nom; this.t0 = this.t; this.minuteurs = {}; this.pop = 0; if (nom !== 'pleure') this.flaque = Math.min(this.flaque, .5);
      return this;
    }
    jouer(nom, apres) { this.geste = nom; this.tg = this.t; this.fini = apres || null; this.minuteurs = {}; this.pop = 0; return this; }
    calmer() { this.geste = null; this.grains = []; this.flaque = 0; return this.humeur('zen'); }
    regarder(x, y) { this.vise = x === null ? null : [x, y, this.t + 1.6]; }
    detruire() { vivants.delete(this); this.toile.remove(); }

    /* helpers des attitudes */
    toutes(cle, periode, fn) { const m = this.minuteurs; if (!(this.t < m[cle])) { m[cle] = this.t + periode * hasard(.8, 1.2); fn(); } }
    une(cle, fn) { if (!this.minuteurs['1' + cle]) { this.minuteurs['1' + cle] = 1; fn(); } }
    ajouter(g) { if (this.grains.length < 90 && !(CALME.matches && Math.random() < .6)) { g.age = 0; g.rot = g.rot || 0; g.local = !g.monde; this.grains.push(g); } }
    coeur() { this.ajouter({ genre: 'coeur', x: hasard(90, 330), y: hasard(60, 200), vx: hasard(-22, 22), vy: hasard(-95, -60), vie: hasard(1.1, 1.7), taille: hasard(20, 36), rot: hasard(-.4, .4) }); }
    goutte(fort) {
      const c = hasard(0, 1) < .5 ? -1 : 1;
      this.ajouter({ genre: 'eau', x: 250 + c * 85, y: 75, vx: c * hasard(60, fort ? 260 : 120), vy: hasard(fort ? -330 : -190, -90), g: 640, vie: .9, taille: hasard(9, 14) });
    }
    larme(fort) {
      const v = VISAGES[this.visage].larmes; if (!v) return;
      const i = Math.random() < .5 ? 0 : 1, c = i ? 1 : -1, q = this.versToile(poids(v[i][0], v[i][1])), e = this.echelle;
      this.ajouter({ genre: 'eau', monde: true, x: q[0], y: q[1], vx: c * (fort ? hasard(90, 230) : hasard(0, 22)) * e, vy: (fort ? hasard(-300, -170) : hasard(0, 40)) * e,
        g: (fort ? 640 : 460) * e, vie: 1.6, taille: hasard(8, 13) * e, sol: this.solToile });
    }
    plume(x, y) { this.ajouter({ genre: 'plume', monde: true, x, y, vx: hasard(-20, 20), vy: -60, g: 60, vie: 2.8, taille: 46, phase: hasard(0, 6), frein: 1 }); }

    /* du repère du dessin à la toile */
    versToile(s) {
      const q = plier(this.p, s), a = this.ancre, e = this.echelle;
      let x = (q[0] - a[0]) * e * this.p.flip, y = (q[1] - a[1]) * e; const r = this.angle, c = Math.cos(r), n = Math.sin(r);
      return [this.ox + x * c - y * n, this.oy + x * n + y * c];
    }

    image(dt) {
      const w = this.toile.clientWidth, h = this.toile.clientHeight; if (!w || !h) return;
      const dpr = Math.min(2.5, devicePixelRatio || 1), W = Math.round(w * dpr), HH = Math.round(h * dpr);
      if (this.toile.width !== W || this.toile.height !== HH) { this.toile.width = W; this.toile.height = HH; }
      this.t += dt; const t = this.t, k = CALME.matches ? .25 : 1;

      /* --- pose --- */
      const p = this.p = { x: 0, y: 0, sx: 1, sy: 1, tete: 0, tx: 0, ty: 0, queue: 0, aile: 0, penche: 0, pg: 0, pd: 0, tour: 0, flip: 1, cligne: 0, exorbite: 0 };
      const base = ATTITUDES[this.fond]; let g = this.geste && ATTITUDES[this.geste], u = 0;
      if (g) { u = (t - this.tg) / g.duree; if (u >= 1) { this.geste = null; g = null; this.pop = 0; if (this.fini) { const f = this.fini; this.fini = null; f(); } } }
      if (!g || !g.visage) base.pose(p, t - this.t0, k, this, 0);
      if (g) g.pose(p, t - this.tg, k, this, u);
      else if (this.fond === 'zen' && t > this.prochain) { this.prochain = t + hasard(5, 10); this.jouer(Math.random() < .6 ? 'bec' : 'coucou'); }

      /* changement de tête : écrasement éclair, le dessin est remplacé au plus bas */
      const veut = g && g.visage || base.visage;
      if (this.pop < 1) { this.pop = Math.min(1, this.pop + dt * 5.5); const e = Math.sin(this.pop * Math.PI); if (veut !== this.visage && this.pop > .28) this.visage = veut; p.sy -= e * .1 * k; p.sx += e * .08 * k; }
      else this.visage = veut;

      /* tête et queue suivent avec du retard */
      const vy = (p.y - this.precY) / Math.max(dt, .001); this.precY = p.y;
      p.tete += ressort(this.rTete, borne(-vy * .00022, -.16, .16), 3.2, .3, dt); p.queue += ressort(this.rQueue, borne(vy * .0006, -.35, .35), 2.4, .22, dt);

      /* regard vers le doigt ou la case active */
      let rx = 0, ry = 0;
      if (this.vise) {
        const b = this.toile.getBoundingClientRect(), dx = this.vise[0] - (b.left + this.ox), dy = this.vise[1] - (b.top + this.oy - 300 * this.echelle);
        const d = Math.hypot(dx, dy) || 1; rx = dx / d; ry = dy / d; if (t > this.vise[2]) this.vise = null;
      }
      this.oeil[0] += (rx - this.oeil[0]) * Math.min(1, dt * 7); this.oeil[1] += (ry - this.oeil[1]) * Math.min(1, dt * 7);
      p.tete += this.oeil[1] * .12 * k; p.tx += this.oeil[0] * 7 * k; p.ty += Math.max(0, this.oeil[1]) * 6 * k;

      /* clignement */
      if ((this.cligne -= dt) < 0) { const c = -this.cligne / .17; p.cligne = Math.max(p.cligne, Math.sin(borne(c, 0, 1) * Math.PI)); if (c > 1) this.cligne = Math.random() < .2 ? .12 : hasard(2, 5.5); }
      if (p.tour) { p.flip = Math.cos(p.tour); if (Math.abs(p.flip) < .06) p.flip = .06 * Math.sign(p.flip || 1); }

      /* --- placement --- */
      const q = this.place;
      if (q) { this.ancre = q.ancre || [AXE, SOL]; this.echelle = q.echelle; this.angle = q.angle || 0; this.ox = q.x + p.x * q.echelle; this.oy = q.y - p.y * q.echelle; this.solToile = q.sol; }
      else {
        /* par défaut : debout au bas de la toile, avec de la marge autour pour sauter et pleurer */
        this.ancre = [AXE, SOL]; this.echelle = Math.min(h / 640, w / 470); this.angle = 0; this.ox = w / 2 + p.x * this.echelle; this.solToile = h - 14 * this.echelle; this.oy = this.solToile - p.y * this.echelle;
      }

      /* --- dessin --- */
      const c = this.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, HH); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.dessous) this.dessous(c, dt, t);
      if (!q || q.ombre) this.ombre(c, p);
      if (pretes[this.visage]) { this.corps(c, W, HH, dpr); this.yeux(c, dpr, p, t); c.setTransform(dpr, 0, 0, dpr, 0, 0); }
      this.particules(c, dt);
      if (this.dessus) this.dessus(c, dt, t);
    }

    ombre(c, p) {
      const e = this.echelle, r = 1 - borne(p.y / 220, 0, .55), y = this.solToile - 4 * e;
      if (this.flaque > .02) {
        c.fillStyle = 'rgba(120,205,255,.55)'; c.beginPath(); c.ellipse(this.ox, y + 3 * e, (90 + 120 * this.flaque) * e, (9 + 13 * this.flaque) * e, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(this.ox - 60 * e, y, 40 * this.flaque * e, 4 * e, 0, 0, TAU); c.fill();
      }
      c.fillStyle = `rgba(0,0,0,${.28 * r})`; c.beginPath(); c.ellipse(this.ox, y, 112 * e * r, 13 * e * r, 0, 0, TAU); c.fill();
    }

    corps(c, W, HH, dpr) {
      if (!gl && !sansGL) initGL();
      if (sansGL) {
        const coin = (x, y) => this.versToile({ x, y, tete: 0, queue: 0, aile: 0, pg: 0, pd: 0 }), o = coin(0, 0), a = coin(L, 0), b = coin(0, H);
        c.save(); c.transform((a[0] - o[0]) / L, (a[1] - o[1]) / L, (b[0] - o[0]) / H, (b[1] - o[1]) / H, o[0], o[1]); c.drawImage(images[this.visage], 0, 0); c.restore();
        return;
      }
      if (toile.width < W || toile.height < HH) { toile.width = Math.max(toile.width, W); toile.height = Math.max(toile.height, HH); }
      let n = 0;
      for (const s of sommets) { const q = this.versToile(s); donnees[n++] = q[0] * dpr; donnees[n++] = q[1] * dpr; donnees[n++] = s.x / L; donnees[n++] = s.y / H; }
      gl.viewport(0, toile.height - HH, W, HH); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindTexture(gl.TEXTURE_2D, texture(this.visage)); gl.uniform2f(echelleGL, W, HH);
      gl.bindBuffer(gl.ARRAY_BUFFER, tampon); gl.bufferData(gl.ARRAY_BUFFER, donnees, gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(toile, 0, 0, W, HH, 0, 0, W, HH); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /* paupières, cœurs qui battent, yeux exorbités : redessinés par-dessus, collés à la tête */
    yeux(c, dpr, p, t) {
      const v = VISAGES[this.visage]; if (Math.abs(p.flip) < .3) return;
      for (const [x, y, rx, ry] of v.yeux) {
        const s = poids(x, y), o = this.versToile(s), a = this.versToile({ ...s, x: x + 10 }), b = this.versToile({ ...s, y: y + 10 });
        c.setTransform(dpr * (a[0] - o[0]) / 10, dpr * (a[1] - o[1]) / 10, dpr * (b[0] - o[0]) / 10, dpr * (b[1] - o[1]) / 10, dpr * o[0], dpr * o[1]);
        let z = 1; if (this.visage === 'joie') z = 1 + .1 * Math.max(0, Math.sin(t * 9)); if (p.exorbite) z = 1 + .34 * p.exorbite;
        if (z > 1.01) { c.save(); c.scale(z, z); c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.clip(); c.drawImage(images[this.visage], -x, -y); c.restore(); }
        if (v.paupiere && p.cligne > .04) {
          c.save(); c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.clip();
          const bas = -ry + 1.5 * ry * p.cligne, creux = ry * .75 * p.cligne;      // le bord de la paupière s'arrondit en se fermant
          c.beginPath(); c.moveTo(-rx - 2, -ry - 2); c.lineTo(rx + 2, -ry - 2); c.lineTo(rx + 2, bas - 1); c.quadraticCurveTo(0, bas + creux * 1.3, -rx - 2, bas - 1); c.closePath();
          if (p.cligne > .97) { c.fillStyle = v.paupiere; c.fillRect(-rx, -ry, 2 * rx, 2 * ry); } else { c.fillStyle = v.paupiere; c.fill(); }
          c.beginPath(); c.moveTo(-rx * .82, bas); c.quadraticCurveTo(0, bas + creux * 1.3, rx * .82, bas); c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = '#1b0f0a'; c.stroke(); c.restore();
        }
      }
    }

    particules(c, dt) {
      const e = this.echelle;
      this.grains = this.grains.filter(g => {
        g.age += dt; if (g.age > g.vie) return false;
        const m = g.local ? e : 1; g.vy += (g.g || 0) * dt; if (g.frein) { g.vy = Math.min(g.vy, 42); g.vx = Math.sin(g.age * 3.4 + g.phase) * 48; g.rot = Math.sin(g.age * 3.4 + g.phase + 1) * .7; }
        g.x += g.vx * dt; g.y += g.vy * dt;
        if (g.sol && g.y > g.sol) return false;
        const x = g.local ? this.ox + (g.x - AXE) * m : g.x, y = g.local ? this.solToile + (g.y - SOL) * m : g.y, d = g.taille * m, f = g.age / g.vie;
        c.save(); c.translate(x, y); c.globalAlpha = f > .7 ? (1 - f) / .3 : 1;
        if (g.genre === 'coeur') { c.rotate(g.rot); const z = Math.min(1, g.age * 6); c.scale(z, z); coeurs(c, d); }
        else if (g.genre === 'eau') { c.rotate(Math.atan2(g.vy, g.vx) - Math.PI / 2); goutte(c, d); }
        else if (g.genre === 'plume' && plume.complete) { c.rotate(g.rot); c.drawImage(plume, -d / 2, -d * .2, d, d * .39); }
        else if (g.genre === 'z') { c.rotate(Math.sin(g.age * 3) * .2); c.font = `${d * (.6 + f * .8)}px Lilita, sans-serif`; c.fillStyle = '#fff'; c.strokeStyle = 'rgba(20,20,60,.6)'; c.lineWidth = d * .16; c.lineJoin = 'round'; c.strokeText('Z', 0, 0); c.fillText('Z', 0, 0); }
        c.restore(); return true;
      });
    }
  }
  function coeurs(c, d) {
    const r = d / 2; c.beginPath(); c.moveTo(0, r * .9); c.bezierCurveTo(-r * 1.5, -r * .15, -r * .75, -r * 1.15, 0, -r * .35); c.bezierCurveTo(r * .75, -r * 1.15, r * 1.5, -r * .15, 0, r * .9);
    c.fillStyle = '#ff3b57'; c.fill(); c.lineWidth = d * .08; c.strokeStyle = 'rgba(110,0,30,.55)'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(-r * .42, -r * .38, r * .17, r * .11, -.7, 0, TAU); c.fill();
  }
  function goutte(c, d) {
    c.beginPath(); c.moveTo(0, -d); c.quadraticCurveTo(d * .62, 0, d * .42, d * .3); c.arc(0, d * .3, d * .42, 0, Math.PI); c.quadraticCurveTo(-d * .62, 0, 0, -d);
    c.fillStyle = '#8fdcff'; c.fill(); c.lineWidth = Math.max(.6, d * .1); c.strokeStyle = 'rgba(20,90,160,.7)'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(-d * .13, d * .22, d * .09, d * .17, 0, 0, TAU); c.fill();
  }

  /* ----------------------------------------------------------------- boucle */
  let enRoute = false, avant = 0;
  function lancer() { if (!enRoute) { enRoute = true; avant = performance.now(); requestAnimationFrame(tour); } }
  function tour(maintenant) {
    const dt = Math.min(.05, (maintenant - avant) / 1000); avant = maintenant;
    if (!document.hidden) for (const m of vivants) if (m.toile.offsetParent !== null || m.opt.fixe) m.image(dt);
    if (vivants.size) requestAnimationFrame(tour); else enRoute = false;
  }

  /* -------------------------------------------------------------- confettis */
  function confettis(n = 110) {
    if (CALME.matches) return;
    const t = document.createElement('canvas'), c = t.getContext('2d'), w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1);
    t.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90'; t.width = w * d; t.height = h * d; document.body.appendChild(t);
    const teintes = ['#2f6bff', '#ffffff', '#ff3b57', '#ffc93c', '#3ddc84'], G = [];
    for (let i = 0; i < n; i++) {
      const g = i % 2 ? 1 : 0;
      G.push({ x: g ? w + 10 : -10, y: h * hasard(.45, .7), vx: (g ? -1 : 1) * hasard(120, 620), vy: hasard(-880, -330), r: hasard(0, TAU), vr: hasard(-9, 9), l: hasard(6, 11), c: teintes[i % 5], p: i % 11 === 0 });
    }
    let av = performance.now(), age = 0;
    (function pas(m) {
      const dt = Math.min(.04, Math.max(0, (m - av) / 1000)); av = m; age += dt; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
      for (const g of G) {
        g.vy += 760 * dt; g.vx *= 1 - 1.1 * dt; g.vy = Math.min(g.vy, g.p ? 120 : 260); g.x += (g.vx + Math.sin(age * 4 + g.r) * 30) * dt; g.y += g.vy * dt; g.r += g.vr * dt;
        c.save(); c.translate(g.x, g.y); c.rotate(g.r); c.globalAlpha = borne(3.4 - age, 0, 1);
        if (g.p && plume.complete) c.drawImage(plume, -24, -9, 48, 19); else { c.scale(1, Math.cos(age * 7 + g.l)); c.fillStyle = g.c; c.fillRect(-g.l / 2, -g.l / 3, g.l, g.l * .66); }
        c.restore();
      }
      if (age < 3.4) requestAnimationFrame(pas); else t.remove();
    })(av);
  }

  return { creer: (el, o) => new Marionnette(el, o), confettis, L, H, SOL, AXE };
})();
