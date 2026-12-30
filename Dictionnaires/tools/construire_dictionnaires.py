#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Construit les dictionnaires des jeux de lettres (Motus, ChickenHang, Mots mêlés).

    pip install msgpack
    python3 Dictionnaires/tools/construire_dictionnaires.py            # écrit tout
    python3 Dictionnaires/tools/construire_dictionnaires.py --check    # rapport seul

Deux sortes de listes sortent d'ici, à ne pas confondre :

  dict_xx.js     les mots À TROUVER. Peu nombreux, connus de tous, au singulier
                 (verbes à l'infinitif), avec leurs accents, leur nature et trois
                 niveaux de difficulté fondés sur la fréquence réelle d'usage.
  valides_xx.js  les mots ACCEPTÉS quand le joueur les propose à Motus. Très large :
                 pluriels, féminins, conjugaisons. Sert à prévenir d'une faute de
                 frappe, jamais à refuser un essai.

À modifier à la main :
  themes_fr.txt / themes_en.txt    les thèmes de Mots mêlés et les indices du pendu
  exclus_fr.txt / exclus_en.txt    les mots à ne jamais faire deviner

Sources (téléchargées dans tools/.cache, non versionné) :
  Lexique 383 (lexique.org, CC BY-SA 4.0)   natures, lemmes et fréquences du français
  WordNet 3.1 (Princeton)                    natures et lemmes de l'anglais
  wordfreq (CC BY-SA 4.0)                    fréquences des deux langues
  Dictionnaires Hunspell fr et en            formes fléchies attestées
  an-array-of-french/english-words (MIT)     formes fléchies attestées
"""
import argparse
import collections
import csv
import gzip
import io
import json
import math
import os
import re
import sys
import tarfile
import unicodedata
import urllib.request
import zipfile

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
CACHE = os.path.join(ICI, '.cache')

LONGUEURS = range(4, 9)            # Motus et ChickenHang : 4 à 8 lettres
THEME_MIN, THEME_MAX = 3, 10       # Mots mêlés : 3 à 10 lettres
# nombre de mots par longueur : faciles, moyens, difficiles
PALIERS = {4: (240, 280, 300), 5: (400, 450, 600), 6: (450, 550, 700), 7: (450, 550, 700), 8: (450, 550, 700)}

NPM = 'https://registry.npmjs.org/%s/-/%s-%s.tgz'
SOURCES = {
    'wordnet.tgz': NPM % ('wordnet-db', 'wordnet-db', '3.1.14'),
    'hunspell_fr.tgz': NPM % ('dictionary-fr', 'dictionary-fr', '3.0.0'),
    'hunspell_en.tgz': NPM % ('dictionary-en', 'dictionary-en', '4.0.0'),
    'formes_fr.tgz': NPM % ('an-array-of-french-words', 'an-array-of-french-words', '2.0.0'),
    'formes_en.tgz': NPM % ('an-array-of-english-words', 'an-array-of-english-words', '2.0.0'),
    'lexique.whl': ('pylexique', '1.5.1'),
    'wordfreq.whl': ('wordfreq', '3.1.1'),
}


# --------------------------------------------------------------------- sources
def source(nom):
    os.makedirs(CACHE, exist_ok=True)
    chemin = os.path.join(CACHE, nom)
    if not os.path.exists(chemin):
        url = SOURCES[nom]
        if isinstance(url, tuple):                      # paquet PyPI : on demande l'adresse
            fiche = json.load(urllib.request.urlopen('https://pypi.org/pypi/%s/%s/json' % url))
            url = [u['url'] for u in fiche['urls'] if u['filename'].endswith('.whl')][0]
        sys.stderr.write('téléchargement %s\n' % url)
        urllib.request.urlretrieve(url, chemin + '.part')
        os.replace(chemin + '.part', chemin)
    return chemin


def lire_tgz(nom, membre):
    with tarfile.open(source(nom)) as t:
        return t.extractfile('package/' + membre).read()


def lire_whl(nom, membre):
    with zipfile.ZipFile(source(nom)) as z:
        return z.read(membre)


def grille(mot):
    """élève -> ELEVE, œuf -> OEUF : la graphie des cases."""
    mot = mot.lower().replace('œ', 'oe').replace('æ', 'ae')
    mot = unicodedata.normalize('NFD', mot)
    return ''.join(c for c in mot if unicodedata.category(c) != 'Mn').upper()


def simple(mot):
    """Un seul mot, sans tiret, apostrophe, espace, point ni chiffre."""
    return bool(mot) and mot.isalpha() and re.fullmatch('[A-Z]+', grille(mot)) is not None


def frequences(langue):
    """wordfreq : mot -> échelle Zipf (6 = très courant, 3 = une fois par million)."""
    import msgpack
    brut = gzip.decompress(lire_whl('wordfreq.whl', 'wordfreq/data/large_%s.msgpack.gz' % langue))
    paquets = msgpack.unpackb(brut, raw=False)[1:]
    out = {}
    for centibels, mots in enumerate(paquets):
        for m in mots:
            out[m] = 9 - centibels / 100
    return out


# ------------------------------------------------- dépliage des affixes Hunspell
def hunspell(archive, drapeau):
    """drapeau = nombre de caractères par drapeau d'affixe (2 en français, 1 en anglais)."""
    tables = {'PFX': {}, 'SFX': {}}
    lignes = lire_tgz(archive, 'index.aff').decode('utf-8').splitlines()
    i = 0
    while i < len(lignes):
        p = lignes[i].split()
        i += 1
        if len(p) >= 4 and p[0] in tables and p[2] in 'YN' and p[3].isdigit():
            regles = []
            for ligne in lignes[i:i + int(p[3])]:
                r = ligne.split()
                affixe = r[3].split('/')[0]
                si = r[4] if len(r) > 4 else '.'
                regles.append(('' if r[2] == '0' else r[2], '' if affixe == '0' else affixe,
                               re.compile('^' + si if p[0] == 'PFX' else '(?:' + si + ')$')))
            tables[p[0]][p[1]] = (p[2] == 'Y', regles)
            i += int(p[3])
    formes = set()
    for ligne in lire_tgz(archive, 'index.dic').decode('utf-8').splitlines()[1:]:
        ligne = ligne.split()
        if not ligne:
            continue
        mot, _, drapeaux = ligne[0].partition('/')
        drapeaux = [drapeaux[k:k + drapeau] for k in range(0, len(drapeaux), drapeau)]
        if '()' not in drapeaux:                        # NEEDAFFIX : la forme nue n'existe pas
            formes.add(mot)
        avec_suffixe = [mot]
        for d in drapeaux:
            croise, regles = tables['SFX'].get(d, (False, ()))
            for oter, mettre, si in regles:
                if mot.endswith(oter) and si.search(mot):
                    f = mot[:len(mot) - len(oter)] + mettre
                    formes.add(f)
                    if croise:
                        avec_suffixe.append(f)
        for d in drapeaux:
            for oter, mettre, si in tables['PFX'].get(d, (False, ()))[1]:
                for base in avec_suffixe:
                    if base.startswith(oter) and si.match(base):
                        formes.add(mettre + base[len(oter):])
    return formes


# ------------------------------------------------------------ mots candidats
def candidats_fr(freq):
    """Lexique 383 -> {graphie: [(score, mot accentué, nature)]}, lemmes seulement."""
    brut = lire_whl('lexique.whl', 'pylexique/Lexique383/Lexique383.txt').decode('cp1252')
    natures = {'NOM': 'n', 'ADJ': 'a', 'VER': 'v', 'ADV': 'd'}
    nombre = lambda s: float((s or '0').replace(',', '.'))
    formes, mots = set(), collections.defaultdict(list)
    for r in csv.DictReader(io.StringIO(brut), delimiter='\t', quoting=csv.QUOTE_NONE):
        mot = r['1_ortho'].lower()                      # « VRAI » et « FAUX » y sont en capitales
        mot = mot.replace('oe', 'œ') if mot in OE else mot
        if not simple(mot):
            continue
        formes.add(grille(mot))
        nature = natures.get(r['4_cgram'][:3])
        if not nature or r['1_ortho'].lower() != r['3_lemme'].lower() or r['6_nombre'] == 'p':
            continue
        if r['4_cgram'].startswith('ADJ:') or r['4_cgram'] == 'AUX':
            continue
        if nature == 'v' and not re.search(r'inf', r['11_infover'] or ''):
            continue
        if nature == 'n':
            nature = {'m': 'm', 'f': 'f'}.get(r['5_genre'], 'n')
        films, livres = nombre(r['7_freqlemfilms2']), nombre(r['8_freqlemlivres'])
        zipf = freq.get(mot, freq.get(r['1_ortho'], 1.0))
        # trois regards sur l'usage : dialogues de films, livres, textes récents
        score = (math.log10(films + .05) + math.log10(livres + .05) + (zipf - 3)) / 3
        mots[grille(mot)].append((score, mot, nature))
    return mots, formes


OE = set()                         # rempli par main : mots où « oe » est une ligature


# formes en -ing/-ed qui sont devenues de vrais noms ou adjectifs
ING = set('''morning evening building wedding meeting painting drawing feeling training clothing ceiling
shopping camping fishing boxing parking warning engineering housing heating lighting landing listing
recording greeting beginning blessing crossing dressing earring farming filling fencing frosting gardening
hunting jogging lightning offspring opening pudding racing sailing singing skating stuffing surfing swimming
writing reading cooking baking dancing knitting hiking cycling wrestling climbing diving rowing stocking
wing king ring spring string thing sibling dumpling darling sterling duckling gosling
hundred sacred wicked naked rugged ragged seed weed speed breed greed creed shed sled'''.split())


def candidats_en(freq):
    """WordNet -> idem. Ni noms propres, ni pluriels, ni formes conjuguées."""
    lettre = {'noun': 'n', 'verb': 'v', 'adj': 'a', 'adv': 'd'}
    vus = collections.defaultdict(collections.Counter)
    for fichier, nature in lettre.items():
        for ligne in lire_tgz('wordnet.tgz', 'dict/data.' + fichier).decode('latin-1').splitlines():
            if ligne.startswith('  '):
                continue
            p = ligne.split()
            for k in range(int(p[3], 16)):
                mot = p[4 + 2 * k].split('(')[0]
                if mot.isalpha() and mot.islower():     # une majuscule = nom propre
                    vus[mot][nature] += 1
    # sens réellement rencontrés dans les textes annotés : départage les natures
    for ligne in lire_tgz('wordnet.tgz', 'dict/index.sense').decode('latin-1').splitlines():
        cle, _, _, compte = ligne.split()
        mot, sens = cle.split('%')
        if mot in vus:
            vus[mot][{'1': 'n', '2': 'v', '3': 'a', '4': 'd', '5': 'a'}[sens[0]]] += 5 * int(compte)
    mots = collections.defaultdict(list)
    for mot, natures in vus.items():
        if len(mot) > 3 and mot.endswith('s') and not mot.endswith(('ss', 'us', 'is')) and mot[:-1] in vus:
            continue
        base = {mot[:-2], mot[:-1], mot[:-3], mot[:-3] + 'e', mot[:-4]}
        if mot.endswith(('ed', 'ing')) and any('v' in vus.get(b, ()) for b in base) \
                and mot not in ING:
            continue
        mots[grille(mot)].append((freq.get(mot, 1.0) - 3.6, mot, natures.most_common(1)[0][0]))
    return mots, set(map(grille, vus))


# ------------------------------------------------------------ fichiers à la main
def lire_exclus(langue):
    mots, debuts = set(), []
    for ligne in open(os.path.join(RACINE, 'exclus_%s.txt' % langue), encoding='utf-8'):
        for m in ligne.split('#')[0].split():
            if m.endswith('*'):
                debuts.append(m[:-1])
            else:
                mots.add(m)
    return lambda m: m in mots or any(m.startswith(d) for d in debuts)


def lire_themes(langue):
    """[cle | emoji | titre] puis les mots, séparés par des espaces."""
    themes = []
    for ligne in open(os.path.join(RACINE, 'themes_%s.txt' % langue), encoding='utf-8'):
        ligne = ligne.split('#')[0].strip()
        m = re.fullmatch(r'\[(.+)\|(.+)\|(.+)\]', ligne)
        if m:
            themes.append({'cle': m[1].strip(), 'emoji': m[2].strip(), 'titre': m[3].strip(), 'mots': []})
        elif ligne:
            themes[-1]['mots'] += ligne.split()
    return themes


# --------------------------------------------------------------------- sortie
def compresser(mots):
    """Liste triée -> chaque mot ne garde que ce qui change : ABACA ABATS -> '0ABACA3TS'."""
    out, avant = [], ''
    for m in sorted(mots):
        k = 0
        while k < min(len(m), len(avant)) and m[k] == avant[k]:
            k += 1
        out.append('%d%s' % (k, m[k:]))
        avant = m
    return ''.join(out)


ENTETE = """/* ============================================================
   © 2026 Francis Le Coq / $FRANC — %s
   Fichier GÉNÉRÉ par Dictionnaires/tools/construire_dictionnaires.py : ne pas
   l'éditer. Modifier themes_%s.txt ou exclus_%s.txt puis relancer le script.
   %s
   ============================================================ */
"""
SOURCES_TXT = {
    'fr': "Fréquences et natures : Lexique 383 (lexique.org) et wordfreq, CC BY-SA 4.0.",
    'en': "Natures : WordNet 3.1 (Princeton). Fréquences : wordfreq, CC BY-SA 4.0.",
}


def construire(langue, ecrire, montrer):
    freq = frequences(langue)
    if langue == 'fr':
        hs = hunspell('hunspell_fr.tgz', 2)
        OE.update(m.replace('œ', 'oe') for m in hs if 'œ' in m)
        mots, formes = candidats_fr(freq)
    else:
        hs = hunspell('hunspell_en.tgz', 1)
        mots, formes = candidats_en(freq)
    liste = json.loads(lire_tgz('formes_%s.tgz' % langue, 'index.json'))
    minuscules = {grille(m) for m in hs if simple(m) and m[0].islower()}
    listees = {grille(m) for m in liste if simple(m)}
    attestes = minuscules | listees | (formes if langue == 'fr' else set())
    exclu, themes = lire_exclus(langue), lire_themes(langue)

    # --- mots à trouver
    paliers = {}
    plancher = {'fr': -0.45, 'en': -0.5}[langue]
    natures = {}
    for n in LONGUEURS:
        rang = []
        for g, variantes in mots.items():
            # l'exclusion regarde les accents : « mais » écarté, « maïs » gardé
            variantes = [v for v in variantes if not exclu(v[1])]
            if len(g) != n or g not in minuscules or g not in listees or not variantes:
                continue
            score, mot, nature = max(variantes)
            if score >= plancher:
                rang.append((score, mot, nature))
        rang.sort(key=lambda r: (-r[0], r[1]))
        a, b, c = PALIERS[n]
        rang = rang[:a + b + c]
        paliers[n] = [rang[:a], rang[a:a + b], rang[a + b:]]
        for _, mot, nature in rang:
            natures[grille(mot)] = nature

    # --- thèmes
    vus, inconnus = {}, []
    for t in themes:
        propres = []
        for mot in t['mots']:
            g = grille(mot)
            if not THEME_MIN <= len(g) <= THEME_MAX or not simple(mot):
                print('  ! ignoré, longueur ou forme impossible : %s (%s)' % (mot, t['cle']))
                continue
            if g not in attestes:
                inconnus.append(mot)
            if g not in map(grille, propres):
                propres.append(mot)
            vus.setdefault(g, t['cle'])
        t['mots'] = propres

    print('--- %s' % langue.upper())
    for n in LONGUEURS:
        print('  %d lettres : %s' % (n, ' / '.join(str(len(p)) for p in paliers[n])))
    print('  thèmes : %d, %d mots différents, %s par thème'
          % (len(themes), len(vus), sorted(len(t['mots']) for t in themes)))
    if inconnus:
        print('  ! mots de thème inconnus des lexiques : ' + ' '.join(inconnus))
    if montrer:
        for n in LONGUEURS:
            for nom, p in zip(('FACILE', 'MOYEN', 'DIFFICILE'), paliers[n]):
                print('## %d %s\n%s' % (n, nom, ' '.join(m for _, m, _ in p)))
    if not ecrire:
        return

    total = sum(len(p) for ps in paliers.values() for p in ps)
    code = ['%s\nwindow.DICT_%s = {' % (
        ENTETE % ('mots à trouver, %s (%d mots, %d thèmes)' % (langue.upper(), total, len(themes)),
                  langue, langue, SOURCES_TXT[langue]), langue.upper())]
    code.append('  lang: "%s",' % langue)
    code.append('  /* longueur : [faciles, moyens, difficiles], du plus au moins courant. Dernière lettre =')
    code.append('     nature : m/f nom masculin/féminin, n nom, v verbe, a adjectif, d adverbe */')
    code.append('  mots: {')
    for n in LONGUEURS:
        code.append('    %d: [' % n)
        for p in paliers[n]:
            code.append('      %s,' % json.dumps(' '.join(m + '.' + k for _, m, k in p), ensure_ascii=False))
        code.append('    ],')
    code.append('  },')
    code.append('  themes: [')
    for t in themes:
        code.append('    {cle:%s, emoji:%s, titre:%s, mots:%s},' % tuple(
            json.dumps(x, ensure_ascii=False) for x in (t['cle'], t['emoji'], t['titre'], ' '.join(t['mots']))))
    code.append('  ],\n};\n')
    with open(os.path.join(RACINE, 'dict_%s.js' % langue), 'w', encoding='utf-8') as f:
        f.write('\n'.join(code))

    # --- mots acceptés à Motus
    acceptes = collections.defaultdict(set)
    for g in attestes | set(natures) | set(vus):
        if len(g) in LONGUEURS:
            acceptes[len(g)].add(g)
    with open(os.path.join(RACINE, 'valides_%s.js' % langue), 'w', encoding='utf-8') as f:
        f.write(ENTETE % ('mots acceptés à Motus, %s (%d formes)' % (
            langue.upper(), sum(map(len, acceptes.values()))), langue, langue,
            'Liste triée ; chaque chiffre = nombre de lettres reprises du mot précédent.'))
        f.write('window.VALIDES_%s = {\n' % langue.upper())
        for n in LONGUEURS:
            f.write('  %d: "%s",\n' % (n, compresser(acceptes[n])))
        f.write('};\n')

    # --- version lisible, pour relire les listes sans ouvrir le code
    with open(os.path.join(RACINE, 'mots_%s.txt' % langue), 'w', encoding='utf-8') as f:
        f.write('# Mots à trouver %s — %d mots, du plus au moins courant (fichier généré)\n' % (langue.upper(), total))
        for n in LONGUEURS:
            for nom, p in zip(('faciles', 'moyens', 'difficiles'), paliers[n]):
                f.write('\n## %d lettres, %s (%d)\n%s\n' % (n, nom, len(p), ' '.join(m for _, m, _ in p)))
    print('  écrit : dict_%s.js, valides_%s.js, mots_%s.txt' % (langue, langue, langue))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true', help='rapport seul, aucune écriture')
    ap.add_argument('--montrer', action='store_true', help='affiche toutes les listes')
    ap.add_argument('--lang', default='fr,en')
    args = ap.parse_args()
    for langue in args.lang.split(','):
        construire(langue.strip(), not args.check, args.montrer)


if __name__ == '__main__':
    main()
