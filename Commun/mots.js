/* © 2026 Francis Le Coq / $FRANC. Tous droits réservés. Voir LICENSE.
   ============================================================
   MOTS — tirage des mots pour les trois jeux de lettres.
   Lit DICT_FR / DICT_EN (mots à trouver, thèmes) et, pour Motus, VALIDES_FR / VALIDES_EN.

   Un mot est rendu sous la forme { mot:'OEUF', affiche:'œuf', nature:'m', theme:{cle,emoji,titre}|null }
   où « mot » est en capitales sans accent (ce que le joueur tape) et « affiche » l'orthographe exacte.
   ============================================================ */
const Mots = (() => {
  const RACINE = new URL('../Dictionnaires/', document.currentScript.src).href;
  const VERSION = new URL(document.currentScript.src).search;
  const nu = s => s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const auHasard = a => a[Math.random() * a.length | 0];
  const melange = a => { a = a.slice(); for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch (e) { return defaut; } };

  /* --- dictionnaire d'une langue, préparé une seule fois --- */
  const prets = {};
  function dico(lang) {
    if (prets[lang]) return prets[lang];
    const D = lang === 'en' ? window.DICT_EN : window.DICT_FR, fiches = new Map(), paliers = {}, themes = [];
    for (const l in D.mots) paliers[l] = D.mots[l].map(liste => liste.split(' ').filter(Boolean).map(e => {
      const [affiche, nature] = e.split('.'), mot = nu(affiche); fiches.set(mot, { mot, affiche, nature, theme: null }); return mot;
    }));
    for (const th of D.themes) {
      const theme = { cle: th.cle, emoji: th.emoji, titre: th.titre }, mots = th.mots.split(' ').map(affiche => ({ mot: nu(affiche), affiche }));
      themes.push({ ...theme, mots });
      for (const m of mots) { const f = fiches.get(m.mot); if (f && f.affiche === m.affiche) f.theme = f.theme || theme; }
    }
    return prets[lang] = { fiches, paliers, themes };
  }

  /* --- mémoire des derniers mots tirés : ils ne reviennent pas avant longtemps --- */
  const cleVus = (jeu, lang) => 'flc_seen_' + jeu + '_' + lang;
  const vus = (jeu, lang) => { const v = lire(cleVus(jeu, lang), []); return Array.isArray(v) ? v : []; };
  function retenir(jeu, lang, mots, max = 500) {
    const v = vus(jeu, lang).filter(m => !mots.includes(m)).concat(mots);
    try { localStorage.setItem(cleVus(jeu, lang), JSON.stringify(v.slice(-max))); } catch (e) { }
  }

  /* dosage : poids des mots faciles, moyens, difficiles, ex. [3, 1, 0] */
  function tirer(jeu, lang, longueur, dosage) {
    const D = dico(lang), deja = new Set(vus(jeu, lang)), P = D.paliers[longueur];
    let r = Math.random() * dosage.reduce((a, b) => a + b, 0), palier = 0;
    while (palier < 2 && (r -= dosage[palier]) >= 0) palier++;
    const frais = P[palier].filter(m => !deja.has(m)), mot = auHasard(frais.length ? frais : P[palier]);
    retenir(jeu, lang, [mot]);
    return { ...D.fiches.get(mot) };
  }
  const fiche = (lang, mot) => dico(lang).fiches.get(mot) || { mot, affiche: mot.toLowerCase(), nature: '', theme: null };

  /* thème le moins récemment joué parmi ceux qui offrent assez de mots jouables */
  function tirerTheme(jeu, lang, nombre, min, max) {
    const cle = 'flc_themes_' + jeu + '_' + lang, joues = lire(cle, []), D = dico(lang);
    const possibles = D.themes.filter(th => th.mots.filter(m => m.mot.length >= min && m.mot.length <= max).length >= nombre + 6);
    const jamais = possibles.filter(th => !joues.includes(th.cle));
    const th = jamais.length ? auHasard(jamais) : possibles.sort((a, b) => joues.indexOf(a.cle) - joues.indexOf(b.cle))[Math.random() * 4 | 0];
    try { localStorage.setItem(cle, JSON.stringify(joues.filter(c => c !== th.cle).concat(th.cle))); } catch (e) { }
    const deja = new Set(vus(jeu, lang)), ok = th.mots.filter(m => m.mot.length >= min && m.mot.length <= max);
    return { cle: th.cle, emoji: th.emoji, titre: th.titre, mots: melange(ok.filter(m => !deja.has(m.mot))).concat(melange(ok.filter(m => deja.has(m.mot)))) };
  }
  const theme = (lang, cle) => dico(lang).themes.find(th => th.cle === cle) || null;

  /* --- vocabulaire complet, chargé seulement par Motus --- */
  const valides = {}, demandes = {};
  function chargerValides(lang) {
    if (demandes[lang]) return; demandes[lang] = true;
    const s = document.createElement('script'); s.async = true; s.src = RACINE + 'valides_' + lang + '.js' + VERSION;
    s.onerror = () => { demandes[lang] = false; }; document.head.appendChild(s);
  }
  /* true : mot connu, false : inconnu, null : vocabulaire pas encore chargé */
  function connu(lang, mot) {
    if (dico(lang).fiches.has(mot)) return true;
    const V = lang === 'en' ? window.VALIDES_EN : window.VALIDES_FR; if (!V) return null;
    const cle = lang + mot.length;
    if (!valides[cle]) {
      const S = valides[cle] = new Set(); let avant = '';
      for (const m of (V[mot.length] || '').matchAll(/(\d)([A-Z]*)/g)) S.add(avant = avant.slice(0, +m[1]) + m[2]);
    }
    return valides[cle].has(mot);
  }

  return { nu, melange, auHasard, tirer, fiche, tirerTheme, theme, vus, retenir, chargerValides, connu };
})();
