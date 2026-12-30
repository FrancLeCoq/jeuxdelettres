/* © 2026 Francis Le Coq / $FRANC. Tous droits réservés. Voir LICENSE.
   ============================================================
   JEU — la coque commune aux trois jeux de lettres : menu, choix du niveau, compétition,
   déblocage par le wallet, cagnotte de $FRANC, sauvegarde, chrono, scores, bilans, langues.
   Chaque jeu appelle Jeu.demarrer({...}) et ne s'occupe que de sa partie :

     cle, cles{save,scores,best}   clés de stockage (inchangées : les parties enregistrées restent valables)
     niveaux[{libre, ...}]         niveau « libre » = ouvert à tous, sinon réservé aux détenteurs de $FRANC
     niveauEtape(etape)            niveau joué à chaque étape de la compétition
     preparer(G, niveau)           remplit l'état d'une nouvelle grille
     installer(zone), afficher()   construit la zone de jeu, puis dessine l'état G
     gagnee(G), perdue(G)          état d'une sauvegarde reprise après coup
     humeur(G)                     attitude de fond de Francis pendant la partie
   ============================================================ */
const Jeu = (() => {
  const WALLET_PAGE = 'https://franclecoq.github.io/Wallet/connect-wallet.html';
  const BACKEND = 'https://mubqtnqulpyehkgubhnh.supabase.co/functions/v1';
  const VIES = 3;
  const tg = window.Telegram?.WebApp;
  const $ = id => document.getElementById(id);

  /* ================================================================ textes */
  const TEXTES = {
    fr: {
      comp: 'Compétition', compInfo: 'Enchaîne sans perdre tes 3 vies', compFerme: 'Réservée aux détenteurs de $FRANC',
      libre: 'Partie libre', libreInfo: 'À ton rythme, niveau au choix', wallet: 'Mon wallet',
      wOui: 'Connecté', wEtoiles: 'Débloqué avec des étoiles', wVide: 'Connecté, sans $FRANC', wNon: 'Non connecté',
      choix: 'Choisis ton niveau', retour: 'Retour', menu: 'Menu', aide: 'Règles', compris: "C'est parti !",
      reprendre: 'Reprendre', nouvelle: 'Nouvelle partie', podium: 'Tes 3 meilleures parties', aucun: "Aucune partie terminée pour l'instant. À toi de jouer !",
      record: 'Record', ferme: 'Réservé aux détenteurs de $FRANC',
      verrou: 'Réservé aux détenteurs', verrouTexte: 'Connecte un wallet qui contient des $FRANC, ou débloque le jeu avec des étoiles Telegram.', connecter: 'Connecter mon wallet', fermer: 'Fermer',
      rejouer: 'Rejouer', niveaux: 'Changer de niveau', arreter: 'Arrêter et enregistrer',
      nouveauRecord: 'Nouveau record !', vieEnMoins: 'Une vie en moins', reste: n => n > 1 ? `Il te reste ${n} vies.` : "Attention, c'est ta dernière vie !",
      fini: 'Partie terminée', finiTexte: 'Tu as tout donné. Francis réclame une revanche !', enregistre: f => `Partie enregistrée : ${f} $FRANC`,
      pasAssez: 'Pas assez de $FRANC dans ta cagnotte.', vies: 'Vies', cagnotte: 'Cagnotte', caresse: ['Cocorico !', 'Hé, ça chatouille !', 'Un peu de sérieux, on joue !', 'Encore une gratouille ?', 'Je crois en toi, champion !'],
      reveil: ['Hein ? Quoi ? Je ne dormais pas !', 'Ah, te revoilà !'], etape: n => `Manche ${n}`,
      nom: { m: 'Nom masculin', f: 'Nom féminin', n: 'Nom', v: 'Verbe', a: 'Adjectif', d: 'Adverbe' },
    },
    en: {
      comp: 'Competition', compInfo: 'Keep going, mind your 3 lives', compFerme: '$FRANC holders only',
      libre: 'Free play', libreInfo: 'At your own pace, any level', wallet: 'My wallet',
      wOui: 'Connected', wEtoiles: 'Unlocked with stars', wVide: 'Connected, no $FRANC', wNon: 'Not connected',
      choix: 'Pick your level', retour: 'Back', menu: 'Menu', aide: 'Rules', compris: "Let's go!",
      reprendre: 'Resume', nouvelle: 'New game', podium: 'Your 3 best runs', aucun: 'No finished run yet. Your turn!',
      record: 'Best', ferme: '$FRANC holders only',
      verrou: 'Holders only', verrouTexte: 'Connect a wallet that holds $FRANC, or unlock the game with Telegram Stars.', connecter: 'Connect my wallet', fermer: 'Close',
      rejouer: 'Play again', niveaux: 'Change level', arreter: 'Stop and save',
      nouveauRecord: 'New record!', vieEnMoins: 'One life lost', reste: n => n > 1 ? `${n} lives left.` : 'Careful, this is your last life!',
      fini: 'Game over', finiTexte: 'You gave it everything. Francis wants a rematch!', enregistre: f => `Run saved: ${f} $FRANC`,
      pasAssez: 'Not enough $FRANC in your purse.', vies: 'Lives', cagnotte: 'Purse', caresse: ['Cock-a-doodle-doo!', 'Hey, that tickles!', 'Come on, focus!', 'One more scratch?', 'I believe in you, champ!'],
      reveil: ["Huh? What? I wasn't asleep!", 'Oh, there you are!'], etape: n => `Round ${n}`,
      nom: { m: 'Noun', f: 'Noun', n: 'Noun', v: 'Verb', a: 'Adjective', d: 'Adverb' },
    },
  };
  let lang = localStorage.getItem('flc_lang') === 'en' ? 'en' : 'fr';
  const t = (cle, ...a) => { const v = C.textes[lang][cle] ?? TEXTES[lang][cle] ?? cle; return typeof v === 'function' ? v(...a) : v; };
  const nombre = n => Number(n || 0).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB');
  const duree = ms => { const s = Math.floor(ms / 1000); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };

  /* ================================================================ icônes */
  const I = {
    piece: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#c98a06"/><circle cx="12" cy="11" r="10" fill="#ffc83d"/><circle cx="12" cy="11" r="7.4" fill="none" stroke="#c98a06" stroke-width="1.4"/><path d="M9.6 15.4V6.8h5.6M9.6 10.8h4.6M8 13h4.4" fill="none" stroke="#8a5a00" stroke-width="1.9" stroke-linecap="round"/></svg>',
    coeur: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C3 14.6 1.4 10.5 1.4 7.6 1.4 4.4 3.9 2.5 6.6 2.5c2.300 0 4.200 1.200 5.400 3.200 1.200-2 3.100-3.200 5.400-3.200 2.700 0 5.200 1.900 5.200 5.100 0 2.900-1.600 7-10.600 13.400z" fill="#ff3b57" stroke="#8d0f2a" stroke-width="1.300"/><ellipse cx="7" cy="7" rx="2.300" ry="1.500" fill="#fff" opacity=".75" transform="rotate(-35 7 7)"/></svg>',
    ferme: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V7.500a5 5 0 0 1 10 0V11" fill="none" stroke="currentColor" stroke-width="2.600"/><rect x="4" y="10.300" width="16" height="11.200" rx="3" fill="currentColor"/><path d="M12 14.300v3.400" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/></svg>',
    fleche: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.500l7 6.500-7 6.500" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    retour: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.500A2.500 2.500 0 0 1 6.500 4H17v3" fill="none" stroke="currentColor" stroke-width="2.200"/><rect x="3" y="6.500" width="18.500" height="14" rx="3" fill="currentColor"/><circle cx="17" cy="13.500" r="1.900" fill="#ffc83d"/></svg>',
    chrono: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.500" r="8" fill="none" stroke="currentColor" stroke-width="2.600"/><path d="M12 9.500v4.200l2.600 1.700M9.500 2.500h5" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/></svg>',
    coupe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v6a5 5 0 0 1-10 0z" fill="#ffc83d" stroke="#8a5a00" stroke-width="1.500"/><path d="M7 5H3.500c0 3.500 1.500 5 3.800 5.200M17 5h3.500c0 3.500-1.500 5-3.800 5.200M12 14v4M8 20.500h8" fill="none" stroke="#8a5a00" stroke-width="2" stroke-linecap="round"/></svg>',
    effacer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 5H20a1.800 1.800 0 0 1 1.800 1.800v10.400A1.800 1.800 0 0 1 20 19H8.500L2.500 12z" fill="currentColor"/><path d="M11.500 9.300l5.400 5.400m0-5.400l-5.400 5.400" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/></svg>',
    ampoule: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-4 12.700V17h8v-2.300A7 7 0 0 0 12 2z" fill="#ffc83d" stroke="#8a5a00" stroke-width="1.500"/><path d="M9 19.500h6M10.200 22h3.600" stroke="#8a5a00" stroke-width="1.900" stroke-linecap="round"/></svg>',
  };

  /* ============================================================== stockage */
  const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch (e) { return defaut; } };
  const ecrire = (cle, v) => { try { localStorage.setItem(cle, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) { } };
  function cagnotte() {
    const s = localStorage.getItem('flc_compPoints'); if (s === null) { ecrire('flc_compPoints', '200'); return 200; }
    return Math.max(0, parseInt(s, 10) || 0);
  }
  function crediter(d) { ecrire('flc_compPoints', String(Math.max(0, Math.round(cagnotte() + d)))); majCagnotte(true); }

  /* ================================================================== état */
  let C = null, G = null, enCours = false, detenteur = lire('flc_holder', false) === true, solde = Number(localStorage.getItem('flc_balance') || 0),
    raison = localStorage.getItem('flc_reason') || null, lie = lire('flc_walletLinked', false) === true;
  let ecran = 'menu', heros = null, hote = null, dernierGeste = Date.now(), endormi = false, tic = 0, avant = 0;

  const sauver = () => { if (G && G.mode === 'comp' && !G.over) ecrire(C.cles.save, G); };
  const effacer = () => localStorage.removeItem(C.cles.save);
  function sauvegarde() { const s = lire(C.cles.save, null); return s && C.lisible(s) ? s : null; }

  /* =============================================================== structure */
  function construire() {
    document.body.insertAdjacentHTML('afterbegin', `<div id="decor" aria-hidden="true">${C.decor || ''}</div>
    <main id="menu" class="ecran">
      <div class="barre"><div class="jeton" id="jetonMenu"></div><span class="pousse"></span><div class="langues" role="group"><button data-lang="fr">FR</button><button data-lang="en">EN</button></div></div>
      <header class="logo"><h1 id="logo"></h1><p id="accroche"></p></header>
      <div class="heros" id="heros"></div>
      <div class="boutons" id="boutonsMenu"></div>
    </main>
    <main id="niveaux" class="ecran defile masque"></main>
    <main id="comp" class="ecran defile masque"></main>
    <main id="partie" class="ecran masque">
      <div class="barre"><button class="rond" id="quitter">${I.retour}</button><div class="etat"><b id="etatTitre"></b><div class="sous"><span class="vies" id="vies"></span><span class="duree" id="duree"></span></div></div><div class="jeton" id="jetonPartie"></div><button class="rond" id="regles"><b style="font:400 22px Lilita">?</b></button></div>
      <div class="zone" id="zone"></div>
    </main>
    <div id="perte">${I.coeur}</div>`);
    document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => langue(b.dataset.lang));
    $('quitter').onclick = quitter;
    $('regles').onclick = () => montrerRegles();
    heros = Francis.creer($('heros')); heros.toile.onclick = () => caresser(heros);
    C.installer($('zone'));
    const h = $('hote'); if (h) { hote = C.marionnette ? C.marionnette(h) : Francis.creer(h); h.onclick = () => { caresser(hote); if (enCours) dire(Mots.auHasard(t('caresse')), 2200); }; }
    ['pointerdown', 'keydown'].forEach(e => addEventListener(e, activite, { capture: true, passive: true }));
    addEventListener('keydown', e => { if (e.key === 'Escape' && $('voile')?.dataset.info) fermer(); else if (ecran === 'partie' && !$('voile') && C.touche && !e.ctrlKey && !e.metaKey && !e.altKey) C.touche(e); });
    document.addEventListener('visibilitychange', () => { avant = Date.now(); if (document.hidden) sauver(); });
    addEventListener('pagehide', sauver);
  }
  function caresser(f) { f.jouer('content'); vibrer('light'); }

  function montrer(nom) {
    ecran = nom; for (const e of ['menu', 'niveaux', 'comp', 'partie']) $(e).classList.toggle('masque', e !== nom);
    document.body.dataset.ecran = nom; if (nom === 'menu') renduMenu(); if (nom === 'niveaux') renduNiveaux(); if (nom === 'comp') renduComp();
    if (nom === 'niveaux' || nom === 'comp') $(nom).insertAdjacentHTML('beforeend', '<div class="heros"></div>');
    if (nom !== 'partie') { arreterChrono(); C.quitter?.(); $(nom).querySelector('.heros').appendChild(heros.toile); }
    $(nom).scrollTop = 0; C.vue?.(nom);
  }

  /* ================================================================= menus */
  function langue(l) { lang = l; ecrire('flc_lang', l); C.langue?.(l); renduMenu(); }
  function renduMenu() {
    document.documentElement.lang = lang; document.title = t('titre') + ' — Le Coq Francis';
    document.querySelectorAll('[data-lang]').forEach(b => { b.classList.toggle('actif', b.dataset.lang === lang); b.setAttribute('aria-pressed', b.dataset.lang === lang); });
    $('logo').innerHTML = C.logo(lang); $('accroche').textContent = t('accroche');
    const sym = raison === 'ton' ? '💎' : '◎';
    const w = detenteur ? (raison === 'stars' ? t('wEtoiles') : `${t('wOui')} ${sym} ${solde ? nombre(solde) + ' $FRANC' : ''}`) : lie ? t('wVide') : t('wNon');
    $('boutonsMenu').innerHTML = `
      <button class="btn or" id="bComp">${detenteur ? I.coupe : I.ferme}<span class="corps">${t('comp')}<small>${detenteur ? t('compInfo') : t('compFerme')}</small></span>${I.fleche}</button>
      <button class="btn" id="bLibre"><span class="corps">${t('libre')}<small>${t('libreInfo')}</small></span>${I.fleche}</button>
      <button class="btn mince ${detenteur ? 'vert' : ''}" id="bWallet">${I.wallet}<span class="corps">${t('wallet')}<small>${w}</small></span></button>`;
    $('bComp').onclick = () => detenteur ? montrer('comp') : verrou();
    $('bLibre').onclick = () => montrer('niveaux');
    $('bWallet').onclick = ouvrirWallet;
    $('quitter').setAttribute('aria-label', t('menu')); $('regles').setAttribute('aria-label', t('aide'));
    majCagnotte();
  }
  function entete(titre, chapo) { return `<div class="entete"><button class="rond" data-retour aria-label="${t('retour')}">${I.retour}</button><h2 class="titre">${titre}</h2></div>${chapo ? `<p class="chapo">${chapo}</p>` : ''}`; }
  function renduNiveaux() {
    const best = lire(C.cles.best, {});
    $('niveaux').innerHTML = entete(t('choix')) + `<div class="niveaux">${C.niveaux.map((n, i) => {
      const ouvert = n.libre || detenteur;
      return `<button class="niveau ${ouvert ? '' : 'ferme'}" data-n="${i}"><span class="num">${n.num ?? i + 1}</span><span class="corps"><b>${t('nomsNiveaux')[i]}</b><span>${ouvert ? t('detailNiveau', n) : t('ferme')}</span>${best[i] !== undefined ? `<br><span class="record">${t('record')} ${duree(best[i])}</span>` : ''}</span>${ouvert ? I.fleche : I.ferme}</button>`;
    }).join('')}</div>`;
    $('niveaux').querySelector('[data-retour]').onclick = () => montrer('menu');
    $('niveaux').querySelectorAll('[data-n]').forEach(b => b.onclick = () => { const i = +b.dataset.n; C.niveaux[i].libre || detenteur ? libre(i) : verrou(); });
  }
  function renduComp() {
    const s = sauvegarde(), scores = lire(C.cles.scores, []);
    $('comp').innerHTML = entete(t('comp'), t('chapoComp')) +
      `<div class="boutons" style="margin-bottom:22px">${s ? `<button class="btn or" id="bReprendre"><span class="corps">${t('reprendre')}<small>${t('etape', etapeDe(s) + 1)} · ${t('vies')} ${s.lives} · ${nombre(s.francEarned)} $FRANC</small></span>${I.fleche}</button>` : ''}
       <button class="btn ${s ? '' : 'or'}" id="bNouvelle"><span class="corps">${t('nouvelle')}</span>${I.fleche}</button></div>
       <section class="panneau"><h3>${t('podium')}</h3>${scores.length ? scores.map((e, i) => `<div class="score"><span class="rang">${i + 1}</span><b>${nombre(e.franc ?? e.score)} $FRANC</b><span>${t('compte', C.compte(e))}<br>${new Date(e.date).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' })}</span></div>`).join('') : `<p>${t('aucun')}</p>`}</section>`;
    $('comp').querySelector('[data-retour]').onclick = () => montrer('menu');
    if (s) $('bReprendre').onclick = reprendre;
    $('bNouvelle').onclick = () => { if (s) { G = s; classer(); } competition(); };
  }
  const etapeDe = g => g.step ?? g.levelIndex ?? 0;

  /* ================================================================ wallet */
  async function detecter() {
    if (!tg?.initData) return;
    try {
      const r = await fetch(BACKEND + '/check-franc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData: tg.initData }) });
      const d = await r.json();
      lie = !!(d && d.walletLinked); detenteur = !!(d && (d.unlocked ?? (d.walletLinked && d.hasFranc)));
      raison = (d && d.reason) || (detenteur ? 'solana' : null); solde = detenteur ? Number(d.balance || 0) : 0;
      ecrire('flc_holder', detenteur); ecrire('flc_balance', String(solde)); ecrire('flc_walletLinked', lie); ecrire('flc_reason', raison || '');
    } catch (e) { return; }                                   // hors ligne : on garde le dernier état connu
    if (ecran === 'menu') renduMenu(); else if (ecran === 'niveaux') montrer('niveaux');
  }
  /* au retour de la page Wallet la mini-app n'est pas rechargée : on vérifie à nouveau */
  let attendRetour = false, ouverture = false;
  function ouvrirWallet() {
    if (ouverture) return; ouverture = true; setTimeout(() => { ouverture = false; }, 1200); attendRetour = true;
    if (typeof tg?.openLink === 'function' && tg.initData) tg.openLink(WALLET_PAGE); else location.href = WALLET_PAGE;
  }
  function surveillerRetour() {
    const f = () => { if (document.visibilityState === 'visible') { detecter(); attendRetour = false; } };
    document.addEventListener('visibilitychange', f); addEventListener('pageshow', f); addEventListener('focus', f);
    if (typeof tg?.onEvent === 'function') { tg.onEvent('activated', detecter); tg.onEvent('viewportChanged', () => { if (attendRetour) detecter(); }); }
  }
  function verrou() {
    bilan({ info: true, humeur: 'inquiet', titre: t('verrou'), texte: t('verrouTexte'), boutons: [{ texte: t('connecter'), genre: 'or', action: () => { fermer(); ouvrirWallet(); } }, { texte: t('fermer'), action: fermer }] });
  }

  /* ================================================================ partie */
  function nouvelEtat(mode, i) {
    const g = { mode, levelIndex: i, finished: false, won: false, lifeLost: false, over: false, startTime: Date.now(), elapsed: 0, lives: mode === 'comp' ? VIES : null, francEarned: 0, wins: 0, step: 0 };
    C.preparer(g, C.niveaux[i]); return g;
  }
  function libre(i) { G = nouvelEtat('unique', i); lancer(); }
  function competition() { effacer(); G = nouvelEtat('comp', C.niveauEtape(0)); sauver(); lancer(); }
  function suivante() {
    const i = C.niveauEtape(etapeDe(G) + 1); Object.assign(G, { step: etapeDe(G) + 1, levelIndex: i, finished: false, won: false, lifeLost: false, elapsed: 0, lastGain: 0 });
    C.preparer(G, C.niveaux[i]); sauver(); lancer();
  }
  function reprendre() {
    const s = sauvegarde(); if (!s) return competition();
    G = s; if (G.wins === undefined) G.wins = Math.round((G.francEarned || 0) / C.recompense);
    C.reprendre?.(G);
    if (G.won || C.gagnee(G)) { G.won = G.finished = true; lancer(true); plusTard(bilanGagne, 500); }           // déjà payée : on propose la suite
    else if (C.perdue(G)) { G.finished = true; lancer(true); perdreVie(); plusTard(G.lives > 0 ? bilanVie : bilanFin, 600); }
    else lancer();
  }
  function lancer(figee) {
    fermer(); montrer('partie'); endormi = false; dernierGeste = Date.now();
    enCours = !figee; hote?.calmer(); C.afficher(figee); majEtat(); ambiance();
    if (!figee) demarrerChrono();
    if (!figee && !lire('flc_aide_' + C.cle, false)) { ecrire('flc_aide_' + C.cle, true); montrerRegles(true); }
  }
  function quitter() { sauver(); if (G?.mode === 'comp') montrer('menu'); else montrer('niveaux'); }

  /* n'exécute fn que si la même partie est toujours à l'écran */
  function plusTard(fn, ms) { const g = G, e = etapeDe(G), d = G.startTime; setTimeout(() => { if (G === g && etapeDe(G) === e && G.startTime === d && ecran === 'partie') fn(); }, ms); }

  /* --- fin de grille : tout est compté et enregistré avant l'animation --- */
  function gagner({ bonus = 0, delai = 1400, attente = 0 } = {}) {
    if (G.finished) return; G.finished = G.won = true; enCours = false; arreterChrono(); G.wins++;
    if (G.mode === 'comp') { const gain = C.recompense + bonus; crediter(gain); G.francEarned += gain; G.lastGain = gain; sauver(); }
    else { const b = lire(C.cles.best, {}); G.record = b[G.levelIndex] === undefined || G.elapsed < b[G.levelIndex]; if (G.record) { b[G.levelIndex] = G.elapsed; ecrire(C.cles.best, b); } }
    plusTard(() => { vibrer('success'); hote?.humeur('triomphe'); majEtat(); }, attente); plusTard(bilanGagne, delai);
  }
  function perdreVie() { if (G.mode === 'comp' && !G.lifeLost) { G.lifeLost = true; G.lives--; sauver(); } }
  function perdre({ delai = 1600, attente = 0 } = {}) {
    if (G.finished) return; G.finished = true; enCours = false; arreterChrono(); perdreVie();
    plusTard(() => { vibrer('error'); hote?.humeur(C.humeurDefaite || 'pleure'); if (G.mode === 'comp') eclatVie(); majEtat(G.lives); }, attente);
    plusTard(G.mode !== 'comp' ? bilanPerdu : G.lives > 0 ? bilanVie : bilanFin, delai);
  }
  /* erreur qui coûte une vie sans arrêter la grille (Mots mêlés) */
  function erreur() {
    if (G.mode === 'comp') { G.lives--; sauver(); } else G.errors++;
    eclatVie(); vibrer('error'); const reste = G.mode === 'comp' ? G.lives : C.erreursLibres - G.errors; majEtat(reste);
    if (reste <= 0) { G.finished = true; enCours = false; arreterChrono(); hote?.humeur('pleure'); C.defaite?.(); plusTard(G.mode === 'comp' ? bilanFin : bilanPerdu, 1700); }
  }
  function acheter(cout) { if (cagnotte() < cout) { dire(t('pasAssez'), 2600); hote?.jouer('non'); vibrer('error'); return false; } crediter(-cout); return true; }

  /* ================================================================ bilans */
  const motHTML = () => { const m = C.solution?.(G); if (!m) return ''; const f = Mots.fiche(G.lang || lang, m), th = f.theme; return `<div class="solution">${f.affiche}</div><p class="nature">${th ? `${th.emoji} ${th.titre} · ` : ''}${t('nom')[f.nature] || ''}</p>`; };
  const chronoHTML = () => `<span>${I.chrono}${duree(G.elapsed)}</span>`;
  function bilanGagne() {
    const comp = G.mode === 'comp', gain = G.lastGain || C.recompense;
    Francis.confettis();
    bilan({
      ton: 'gagne', humeur: 'triomphe', titre: C.titreVictoire(G), mot: motHTML(), texte: comp ? '' : G.record ? t('nouveauRecord') : '',
      comptes: comp ? `<span>${I.piece}+${nombre(gain)} $FRANC</span>${gain > C.recompense ? `<span>${t('bonus', gain - C.recompense)}</span>` : ''}${chronoHTML()}` : chronoHTML() + (G.record ? '' : `<span>${I.coupe}${duree(lire(C.cles.best, {})[G.levelIndex] ?? G.elapsed)}</span>`),
      boutons: comp ? [{ texte: t('suite'), genre: 'or', action: suivante }, { texte: t('arreter'), action: finir }] : [{ texte: t('rejouer'), genre: 'or', action: () => libre(G.levelIndex) }, { texte: t('niveaux'), action: () => { fermer(); montrer('niveaux'); } }],
    });
  }
  function bilanPerdu() { bilan({ ton: 'perdu', humeur: 'pleure', titre: t('perdu'), mot: motHTML(), texte: t('perduTexte'), boutons: [{ texte: t('rejouer'), genre: 'or', action: () => libre(G.levelIndex) }, { texte: t('niveaux'), action: () => { fermer(); montrer('niveaux'); } }] }); }
  function bilanVie() { bilan({ ton: 'perdu', humeur: 'pleure', titre: t('vieEnMoins'), mot: motHTML(), texte: t('reste', G.lives), boutons: [{ texte: t('suite'), genre: 'or', action: suivante }, { texte: t('arreter'), action: finir }] }); }
  function bilanFin() {
    const f = G.francEarned, n = G.wins; if (!G.over) classer();
    bilan({ ton: 'perdu', humeur: 'pleure', titre: t('fini'), mot: motHTML(), texte: t('finiTexte'), comptes: `<span>${I.piece}${nombre(f)} $FRANC</span><span>${t('compte', n)}</span>`, boutons: [{ texte: t('nouvelle'), genre: 'or', action: competition }, { texte: t('comp'), action: () => { fermer(); montrer('comp'); } }] });
  }
  function classer() {
    G.over = true; effacer(); if (!G.francEarned) return;
    const s = lire(C.cles.scores, []); s.push({ ...C.score(G), franc: G.francEarned, date: Date.now() });
    ecrire(C.cles.scores, s.sort((a, b) => (b.franc ?? b.score) - (a.franc ?? a.score)).slice(0, 3));
  }
  function finir() { const f = G.francEarned; classer(); fermer(); montrer('comp'); mot(t('enregistre', nombre(f))); }

  let portrait = null;
  function bilan({ ton = '', humeur, titre, mot = '', texte = '', comptes = '', html = '', boutons, info }) {
    fermer(); const v = document.createElement('div'); v.id = 'voile'; if (info) v.dataset.info = 1;
    v.innerHTML = `<div class="bilan ${ton}" role="dialog" aria-modal="true" aria-labelledby="bilanTitre"><div class="portrait"></div><h2 id="bilanTitre">${titre}</h2>${mot}${texte ? `<p>${texte}</p>` : ''}${html}${comptes ? `<div class="comptes">${comptes}</div>` : ''}<div class="boutons serre">${boutons.map((b, i) => `<button class="btn ${b.genre || ''}" data-b="${i}">${b.texte}</button>`).join('')}</div></div>`;
    document.body.appendChild(v); $(ecran).inert = true;
    const p = v.querySelector('.portrait'); portrait = Francis.creer(p).humeur(humeur); p.onclick = () => caresser(portrait);
    v.querySelectorAll('[data-b]').forEach(b => { let fait = false; b.onclick = () => { if (fait) return; fait = true; setTimeout(() => { fait = false; }, 600); boutons[b.dataset.b].action(); }; });
    v.querySelector('.btn').focus({ preventScroll: true }); if (!info) avant = Date.now();
  }
  function fermer() { portrait?.detruire(); portrait = null; $('voile')?.remove(); for (const e of ['menu', 'niveaux', 'comp', 'partie']) $(e).inert = false; avant = Date.now(); }
  function montrerRegles() { bilan({ info: true, humeur: 'zen', titre: t('aide'), html: `<ul class="regles">${t('regles').map(([ico, txt]) => `<li>${ico}<span>${txt}</span></li>`).join('')}</ul>`, boutons: [{ texte: t('compris'), genre: 'or', action: fermer }] }); }

  /* ============================================================== affichage */
  function majCagnotte(anime) {
    for (const id of ['jetonMenu', 'jetonPartie']) { const e = $(id); if (!e) continue; e.innerHTML = I.piece + nombre(cagnotte()); e.title = t('cagnotte'); if (anime) { e.classList.remove('bouge'); void e.offsetWidth; e.classList.add('bouge'); } }
  }
  function majEtat(casse) {
    const comp = G.mode === 'comp', max = comp ? VIES : C.erreursLibres || 0, n = comp ? G.lives : max - (G.errors || 0);
    $('etatTitre').textContent = comp ? t('etape', etapeDe(G) + 1) : t('nomsNiveaux')[G.levelIndex];
    $('jetonPartie').classList.toggle('masque', !comp);
    $('vies').innerHTML = Array.from({ length: max }, (_, i) => I.coeur.replace('<svg', `<svg class="${i < n ? '' : i === n && casse !== undefined ? 'vide casse' : 'vide'}"`)).join(''); $('vies').setAttribute('aria-label', max ? `${t('vies')} ${n}/${max}` : '');
    $('duree').textContent = duree(G.elapsed); majCagnotte();
  }
  function eclatVie() { const e = $('perte'); e.classList.remove('joue'); void e.offsetWidth; e.classList.add('joue'); }

  /* --- bulle de Francis : un message de fond, remplacé un moment par une réaction --- */
  let bulleT = 0, bulleFond = '';
  function fondBulle(html) { bulleFond = html; if (!bulleT) $('bulle').innerHTML = `<div>${html}</div>`; }
  function dire(html, ms = 2600) {
    if (ecran !== 'partie') return mot(html); const b = $('bulle'); b.innerHTML = `<div>${html}</div>`; b.classList.remove('parle'); void b.offsetWidth; b.classList.add('parle');
    clearTimeout(bulleT); bulleT = setTimeout(() => { bulleT = 0; b.innerHTML = `<div>${bulleFond}</div>`; }, ms);
  }
  /* hors partie : petit message en bas d'écran */
  function mot(texte) { const e = document.createElement('div'); e.className = 'jeton'; e.setAttribute('role', 'status'); e.style.cssText = 'position:fixed;left:50%;bottom:calc(var(--bas) + 24px);transform:translateX(-50%);z-index:30;background:var(--encre);color:#fff;height:46px;border-radius:23px;padding:0 18px'; e.textContent = texte; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); }

  function ambiance() { if (hote && enCours && !endormi) hote.humeur(C.humeur ? C.humeur(G) : 'zen'); }
  function activite() {
    dernierGeste = Date.now(); if (!endormi) return; endormi = false; ambiance(); if (enCours) { hote?.jouer('choc'); dire(Mots.auHasard(t('reveil')), 1800); }
  }
  function vibrer(genre) { const h = tg?.HapticFeedback; try { if (h && tg.initData) genre === 'light' || genre === 'medium' ? h.impactOccurred(genre) : h.notificationOccurred(genre); else navigator.vibrate?.({ light: 8, medium: 18, success: [30, 40, 60], error: 110 }[genre]); } catch (e) { } }

  /* ================================================================ chrono : arrêté pendant les bilans et quand l'app est cachée */
  function demarrerChrono() {
    arreterChrono(); avant = Date.now();
    tic = setInterval(() => {
      const n = Date.now(), d = n - avant; avant = n; if (!enCours || document.hidden || $('voile')) return;
      const a = Math.floor(G.elapsed / 1000); G.elapsed += Math.min(d, 1000); if (Math.floor(G.elapsed / 1000) !== a) { $('duree').textContent = duree(G.elapsed); if (a % 5 === 0) sauver(); }
      if (!endormi && n - dernierGeste > 28000 && hote) { endormi = true; hote.humeur('dort'); }
    }, 250);
  }
  function arreterChrono() { clearInterval(tic); tic = 0; }

  /* ============================================================= démarrage */
  function demarrer(config) {
    C = config; C.migrer?.(); construire(); montrer('menu'); surveillerRetour(); detecter();
    try {
      tg?.ready(); tg?.expand(); tg?.disableVerticalSwipes?.();
      const f = getComputedStyle(document.documentElement).getPropertyValue('--barre').trim(); if (f) { tg?.setHeaderColor?.(f); tg?.setBackgroundColor?.(f); }
    } catch (e) { }
    const accueil = setInterval(() => { if (ecran === 'menu' && !document.hidden && !$('voile')) heros.jouer(Math.random() < .5 ? 'content' : 'coucou'); }, 9000); void accueil;
    setTimeout(() => heros.jouer('coucou'), 700);
  }

  return {
    demarrer, t, I, $, gagner, perdre, erreur, acheter, dire, fondBulle, majEtat, ambiance, vibrer, sauver, plusTard, nombre, duree, cagnotte, crediter,
    get G() { return G; }, get lang() { return lang; }, get hote() { return hote; }, get enCours() { return enCours; }, get libre() { return !$('voile'); },
  };
})();
