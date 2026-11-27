import type { Category, Gear, GearShape, Look, Offers } from './model'

/** Mêmes sources de prix que `parts.ts`. */
const USED: Record<Category, number> = {
  ecran: 0.62,
  clavier: 0.55,
  souris: 0.5,
  tapis: 0.5,
  casque: 0.5,
  micro: 0.6,
  webcam: 0.5,
  enceintes: 0.6,
  bureau: 0.5,
  chaise: 0.5,
  bras: 0.55,
  lampe: 0.55,
}

const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5)

interface Price {
  neuf?: number
  neufEstime?: number
  ali?: number
  occasion?: number
}

function offers(category: Category, p: Price): Offers {
  const out: Offers = {}
  if (p.neuf !== undefined) out.amazon = { price: p.neuf, basis: 'releve' }
  if (p.neufEstime !== undefined) out.amazon = { price: p.neufEstime, basis: 'estime' }
  if (p.ali !== undefined) out.aliexpress = { price: p.ali, basis: 'estime' }
  const base = p.neuf ?? p.neufEstime
  const used = p.occasion ?? (base === undefined ? undefined : round5(base * USED[category]))
  if (used !== undefined && used >= 8) out.leboncoin = { price: used, basis: 'estime' }
  return out
}

interface Extra {
  look?: Look
  rgb?: boolean
  query?: string
  why: string
  facts: string[]
  shape?: GearShape
}

const gear =
  (category: Category) =>
  (id: string, brand: string, name: string, rank: number, price: Price, x: Extra): Gear => ({
    id: `${category}-${id}`,
    category,
    brand,
    name,
    rank,
    look: x.look ?? 'noir',
    rgb: x.rgb ?? false,
    query: x.query ?? `${brand} ${name}`,
    why: x.why,
    facts: x.facts,
    shape: x.shape ?? {},
    offers: offers(category, price),
  })

const ecran = gear('ecran')
const clavier = gear('clavier')
const souris = gear('souris')
const tapis = gear('tapis')
const casque = gear('casque')
const micro = gear('micro')
const webcam = gear('webcam')
const enceintes = gear('enceintes')
const bureau = gear('bureau')
const chaise = gear('chaise')
const bras = gear('bras')
const lampe = gear('lampe')

export const GEAR: Gear[] = [
  // Écrans. Fréquence, dalle et temps de réponse gris à gris : fiches constructeur lues le 27/11/2026 (LG, MSI, AOC, Samsung,
  // Gigabyte, Asus) ; fréquence maximale annoncée, surcadençage compris (LG 24G411A et 27G411A : 120 Hz natifs, 144 Hz en
  // surcadençage ; AOC Q27G4ZR : 240 Hz, 260 Hz en surcadençage). Sans temps de réponse quand seul le chiffre MPRT est publié.
  // OLED : 0,03 ms annoncés par Samsung (G91SD) et repris par MSI et Asus pour leurs dalles QD-OLED.
  ecran('24g411', 'LG', '24G411A-B', 34, { neuf: 90.19 }, { facts: ['24 pouces', '1080p', '144 images par seconde'], why: 'Le plus petit prix pour une image fluide.', shape: { res: '1080p', inches: 24, hz: 144, panel: 'ips', ms: 5 } }),
  ecran('244f', 'MSI', 'MAG 244F', 40, { neuf: 94.9 }, { facts: ['24 pouces', '1080p', 'très rapide'], why: 'Très fluide, parfait pour les jeux de tir.', shape: { res: '1080p', inches: 24, hz: 200, panel: 'ips', ms: 0.5 } }),
  ecran('q27g42', 'AOC', 'Q27G42XE', 58, { neuf: 117.99 }, { facts: ['27 pouces', '1440p', 'jeu rapide'], why: 'Grand et net : le meilleur rapport qualité et prix du catalogue.', shape: { res: '1440p', inches: 27, hz: 180, panel: 'ips', ms: 1 } }),
  ecran('kol27', 'Koorui', '27E1QA', 50, { ali: 125, neufEstime: 139 }, { facts: ['27 pouces', '1440p'], why: 'Grand et net, vendu aussi sur AliExpress.', shape: { res: '1440p', inches: 27, hz: 144, panel: 'va' } }),
  ecran('q27g4zr', 'AOC', 'Q27G4ZR', 66, { neuf: 149.95 }, { facts: ['27 pouces', '1440p', 'très rapide'], why: 'Très rapide et net, à petit prix.', shape: { res: '1440p', inches: 27, hz: 260, panel: 'ips', ms: 1 } }),
  ecran('274qf', 'MSI', 'MAG 274QF X24', 70, { neuf: 169.9 }, { facts: ['27 pouces', '1440p', 'très rapide'], why: 'Le choix solide pour jouer vite et net.', shape: { res: '1440p', inches: 27, hz: 240, panel: 'ips', ms: 0.5 } }),
  ecran('cu34', 'AOC', 'CU34G4', 73, { neuf: 198.99 }, { facts: ['34 pouces', 'très large', 'incurvé'], why: 'L’immersion d’un écran très large à prix contenu.', shape: { res: '1440p', inches: 34, ultrawide: true, curved: true, hz: 180, panel: 'va', ms: 1 } }),
  ecran('c34g55', 'Samsung', 'Odyssey G5 34 pouces', 75, { neuf: 229.99 }, { facts: ['34 pouces', 'très large', 'très incurvé'], why: 'Très large et très courbé, pour s’immerger.', shape: { res: '1440p', inches: 34, ultrawide: true, curved: true, hz: 165, panel: 'va' } }),
  ecran('gs27u', 'Gigabyte', 'GS27U', 79, { neuf: 329 }, { facts: ['27 pouces', '4K', '160 images par seconde'], why: 'La netteté du 4K, fluide en plus.', shape: { res: '4k', inches: 27, hz: 160, panel: 'ips', ms: 1 } }),
  ecran('27g411', 'LG', '27G411A', 38, { neuf: 107.99 }, { facts: ['27 pouces', '1080p', '144 images par seconde'], why: 'Grand écran fluide au plus petit prix.', shape: { res: '1080p', inches: 27, hz: 144, panel: 'ips', ms: 5 } }),
  ecran('s27fg606', 'Samsung', 'Odyssey G6 S27FG606', 77, { neuf: 259.99 }, { facts: ['27 pouces', '1440p', 'très rapide'], why: 'Ultra fluide pour les jeux de tir.', shape: { res: '1440p', inches: 27, hz: 350, panel: 'ips', ms: 1 } }),
  ecran('vg34wq', 'Asus', 'TUF Gaming VG34WQML5A', 76, { neuf: 327.99 }, { facts: ['34 pouces', 'très large', 'incurvé'], why: 'Immersif, net et bien fini.', shape: { res: '1440p', inches: 34, ultrawide: true, curved: true, hz: 250, panel: 'va', ms: 1 } }),
  ecran('xg27ucsr', 'Asus', 'ROG Strix XG27UCSR', 84, { neuf: 353.39 }, { facts: ['27 pouces', '4K', 'très rapide'], why: 'La netteté du 4K avec une vraie fluidité.', shape: { res: '4k', inches: 27, hz: 160, panel: 'ips' } }),
  ecran('pg27ucwm', 'Asus', 'ROG Swift PG27UCWM', 96, { neuf: 1050.89 }, { facts: ['27 pouces', '4K', 'OLED'], why: 'Le 4K OLED en format raisonnable.', shape: { res: '4k', inches: 27, hz: 240, panel: 'oled', ms: 0.03 } }),
  ecran('271qp', 'MSI', 'MAG 271QP QD-OLED X28', 88, { neuf: 399.9 }, { facts: ['27 pouces', 'QD-OLED', '1440p', '280 images par seconde'], why: 'Le plus bel écran rapide à ce prix.', shape: { res: '1440p', inches: 27, hz: 280, panel: 'oled', ms: 0.03 } }),
  ecran('g91sd', 'Samsung', 'Odyssey G9 G91SD', 92, { neuf: 699.99 }, { facts: ['49 pouces', 'OLED', 'deux écrans en un'], why: 'Toute la largeur du bureau, en OLED.', shape: { res: '1440p', inches: 49, ultrawide: true, curved: true, hz: 144, panel: 'oled', ms: 0.03 } }),
  // 899,99 € chez TopAchat, relevé non daté.
  ecran('322urx', 'MSI', 'MPG 322URX QD-OLED', 95, { neufEstime: 900 }, { facts: ['32 pouces', '4K', 'QD-OLED', '240 images par seconde'], why: 'Le grand 4K OLED rapide, moins cher que les ROG.', shape: { res: '4k', inches: 32, hz: 240, panel: 'oled', ms: 0.03 } }),
  ecran('pg32', 'Asus', 'ROG Swift PG32UCDM3', 97, { neuf: 1208.99 }, { facts: ['32 pouces', '4K', 'OLED'], why: 'Le plus bel écran de la sélection.', shape: { res: '4k', inches: 32, hz: 240, panel: 'oled', ms: 0.03 } }),
  // Écrans ajoutés le 27/11/2026 pour couvrir chaque cran de fréquence. Prix neufs sans relevé du jour : estimations datées.
  // 285,35 € au comparateur-gamer.fr, relevé du 01/07/2026. 4K à 60 Hz, dalle IPS (fiche LG).
  ecran('27up850', 'LG', '27UP850K-W', 60, { neufEstime: 285.35 }, { look: 'neutre', facts: ['27 pouces', '4K', '60 images par seconde', 'IPS'], why: 'Le 4K net pour travailler, sans payer la vitesse de jeu.', shape: { res: '4k', inches: 27, hz: 60, panel: 'ips' } }),
  // 89,99 € chez TopAchat, relevé non daté. IPS 75 Hz, 1 ms en MPRT seulement (fiche TopAchat).
  ecran('g2441', 'Iiyama', 'G-Master G2441HSU-B1', 30, { neufEstime: 89.99 }, { facts: ['24 pouces', '1080p', '75 images par seconde', 'IPS'], why: 'Le plus petit prix pour un écran correct au bureau.', shape: { res: '1080p', inches: 24, hz: 75, panel: 'ips' } }),
  // 119 € chez PcComponentes, comparateur-gamer.fr, relevé du 02/07/2026. IPS 100 Hz, haut-parleurs (fiche MSI).
  ecran('mp243xw', 'MSI', 'PRO MP243XW blanc', 30, { neufEstime: 119 }, { look: 'blanc', facts: ['24 pouces', '1080p', '100 images par seconde', 'IPS', 'blanc'], why: 'Un écran blanc et simple, haut-parleurs compris.', shape: { res: '1080p', inches: 24, hz: 100, panel: 'ips' } }),
  // 285,56 € chez Cdiscount, relevé non daté (291,24 € chez senetic.fr le 06/08/2026). 4K IPS 120 Hz (fiche Dell).
  ecran('s2725qs', 'Dell', 'S2725QS', 74, { neufEstime: 285.56 }, { look: 'neutre', facts: ['27 pouces', '4K', '120 images par seconde', 'IPS'], why: 'Le 4K le moins cher qui reste fluide en jeu.', shape: { res: '4k', inches: 27, hz: 120, panel: 'ips' } }),
  // 465,49 € chez TopAchat, comparateur-gamer.fr, relevé du 01/07/2026. 24,5 pouces, TN rapide, 240 Hz, DyAc 2.
  ecran('xl2546x', 'BenQ', 'Zowie XL2546X', 60, { neufEstime: 465.49 }, { facts: ['24,5 pouces', '1080p', '240 images par seconde', 'TN'], why: 'L’écran des joueurs pros : une image très nette en mouvement.', shape: { res: '1080p', inches: 24, hz: 240, panel: 'tn' } }),
  // 265,31 € chez PcComponentes, comparateur-gamer.fr, relevé du 01/07/2026. Mini-LED 336 zones, 180 Hz, DisplayHDR 1000.
  ecran('q27g3xmn', 'AOC', 'Q27G3XMN', 80, { neufEstime: 265.31 }, { facts: ['27 pouces', '1440p', '180 images par seconde', 'Mini-LED'], why: 'Un vrai HDR lumineux à prix d’écran ordinaire.', shape: { res: '1440p', inches: 27, hz: 180, panel: 'miniled' } }),
  // 554,03 € chez Cdiscount, relevé par Tom's Guide, non daté. QD-OLED 360 Hz, 0,03 ms (fiche Samsung).
  ecran('g60sd', 'Samsung', 'Odyssey OLED G6 G60SD', 91, { neufEstime: 554.03 }, { look: 'neutre', facts: ['27 pouces', '1440p', 'QD-OLED', '360 images par seconde'], why: 'L’OLED le plus rapide de la sélection, pour l’esport.', shape: { res: '1440p', inches: 27, hz: 360, panel: 'oled', ms: 0.03 } }),

  // Claviers
  clavier('k120', 'Logitech', 'K120', 10, { neuf: 14.99 }, { facts: ['Filaire', 'touches souples'], why: 'Il tape, il dure, il ne coûte rien.', shape: { layout: 'full' } }),
  clavier('ornata', 'Razer', 'Ornata V3 X', 28, { neuf: 29.95 }, { rgb: true, facts: ['Filaire', 'touches souples', 'repose-poignet'], why: 'Confortable et éclairé pour débuter.', shape: { layout: 'full' } }),
  clavier('g413tkl', 'Logitech', 'G413 TKL SE', 44, { neuf: 37.95 }, { facts: ['Mécanique', 'sans pavé numérique'], why: 'Le vrai mécanique le moins cher d’une grande marque.', shape: { layout: 'tkl' } }),
  clavier('g512', 'Logitech', 'G512', 56, { neuf: 79.99 }, { rgb: true, facts: ['Mécanique', 'pavé numérique', 'lumineux'], why: 'Grand clavier mécanique, solide et complet.', shape: { layout: 'full' } }),
  clavier('mk770', 'Cooler Master', 'MK770', 66, { neuf: 79.95 }, { rgb: true, facts: ['Mécanique', 'sans pavé numérique', 'sans fil'], why: 'Mécanique et sans fil, au prix d’un filaire.', shape: { layout: 'tkl', wireless: true } }),
  clavier('keyzhe', 'The G-Lab', 'Keyz HE', 52, { neuf: 46.99 }, { rgb: true, facts: ['Magnétique', 'réaction réglable'], why: 'Touches magnétiques, très réactives, à petit prix.', shape: { layout: 'tkl' } }),
  clavier('rubidium-w', 'The G-Lab', 'Keyz Rubidium blanc', 50, { neuf: 55.99 }, { look: 'blanc', rgb: true, facts: ['Mécanique', 'blanc'], why: 'Mécanique et blanc sans se ruiner.', shape: { layout: 'tkl' } }),
  clavier('f75', 'Aula', 'F75 AZERTY', 66, { ali: 64, neufEstime: 84 }, { look: 'blanc', rgb: true, query: 'Aula F75 azerty', facts: ['Mécanique', 'sans fil', 'compact', 'AZERTY'], why: 'Le son et le toucher d’un clavier deux fois plus cher.', shape: { layout: '75', wireless: true } }),
  clavier('mxkeys', 'Logitech', 'MX Keys S', 60, { neuf: 79.99 }, { look: 'neutre', facts: ['Sans fil', 'touches plates', 'silencieux'], why: 'Le plus agréable pour écrire, en silence.', shape: { layout: 'full', wireless: true } }),
  clavier('g316-w', 'Logitech', 'G316 X 75 blanc', 68, { neuf: 86.99 }, { look: 'blanc', rgb: true, facts: ['Compact', 'mécanique', 'blanc'], why: 'Compact, blanc et sérieux.', shape: { layout: '75' } }),
  clavier('g316', 'Logitech', 'G316 X 75', 67, { neuf: 83.99 }, { rgb: true, facts: ['Compact', 'mécanique'], why: 'Compact, sobre et réactif.', shape: { layout: '75' } }),
  clavier('k70tkl', 'Corsair', 'K70 Core TKL Wireless', 74, { neuf: 99.95 }, { rgb: true, facts: ['Mécanique', 'sans fil', 'molette'], why: 'Sans fil, doux et bien fini.', shape: { layout: 'tkl', wireless: true } }),
  clavier('gprox-w', 'Logitech', 'G Pro X TKL Rapid blanc', 84, { neuf: 110.99 }, { look: 'blanc', rgb: true, facts: ['Magnétique', 'compétition', 'blanc'], why: 'La réactivité des joueurs professionnels.', shape: { layout: 'tkl' } }),
  clavier('g915', 'Logitech', 'G915 X Lightspeed', 82, { neuf: 124.99 }, { rgb: true, facts: ['Mécanique plat', 'sans fil'], why: 'Très plat, très beau, sans fil.', shape: { layout: 'full', wireless: true } }),
  clavier('falchion', 'Asus', 'ROG Falchion Ace 75 HE', 90, { neuf: 179.95 }, { rgb: true, facts: ['Magnétique', 'compact'], why: 'Compact, magnétique, finition haut de gamme.', shape: { layout: '75' } }),

  // Souris
  souris('b110', 'Logitech', 'B110 Silent', 8, { neuf: 6.69 }, { facts: ['Filaire', 'silencieuse'], why: 'Elle clique sans bruit pour le prix d’un sandwich.' }),
  souris('g203', 'Logitech', 'G203 LightSync', 34, { neuf: 18.59 }, { rgb: true, facts: ['Filaire', 'légère'], why: 'La petite souris de jeu que tout le monde connaît.' }),
  souris('g502hero', 'Logitech', 'G502 Hero', 58, { neuf: 28.45 }, { rgb: true, facts: ['Filaire', 'onze boutons', 'poids réglable'], why: 'La souris de jeu la plus vendue, à prix cassé.' }),
  souris('m55w', 'Corsair', 'M55 Wireless', 52, { neuf: 34.95 }, { facts: ['Sans fil', 'légère'], why: 'Sans fil, légère et sobre.', shape: { wireless: true } }),
  souris('mxvertical', 'Logitech', 'MX Vertical', 48, { neuf: 44.99 }, { look: 'neutre', facts: ['Sans fil', 'verticale', 'confort du poignet'], why: 'Poignet droit, moins de fatigue au travail.', shape: { wireless: true } }),
  souris('sabre-v2', 'Corsair', 'Sabre V2 Pro', 82, { neuf: 89.95 }, { facts: ['Sans fil', 'légère', 'compétition'], why: 'Rapide et légère pour les jeux de tir.', shape: { wireless: true } }),
  souris('mxmaster4', 'Logitech', 'MX Master 4', 80, { neuf: 99.99 }, { look: 'neutre', facts: ['Sans fil', 'ergonomique', 'retour tactile'], why: 'La référence du travail de bureau.', shape: { wireless: true } }),
  souris('da', 'Razer', 'DeathAdder Essential', 38, { neuf: 21.99 }, { facts: ['Filaire', 'grande main'], why: 'Forme très confortable pour les grandes mains.' }),
  souris('g305', 'Logitech', 'G305 Lightspeed', 50, { neuf: 28.89 }, { facts: ['Sans fil', 'à pile'], why: 'Le sans fil fiable le moins cher.', shape: { wireless: true } }),
  souris('x3', 'Attack Shark', 'X3 blanche', 62, { ali: 31, neufEstime: 42 }, { look: 'blanc', query: 'Attack Shark X3 blanche', facts: ['Sans fil', '49 g', 'trois modes'], why: 'Minuscule poids, gros capteur : la star d’AliExpress.', shape: { wireless: true } }),
  souris('basilisk', 'Razer', 'Basilisk V3', 56, { neuf: 34.99 }, { rgb: true, facts: ['Filaire', 'onze boutons'], why: 'Beaucoup de boutons et une molette libre.' }),
  souris('aerox5', 'SteelSeries', 'Aerox 5 Wireless', 60, { neuf: 46.67 }, { rgb: true, facts: ['Sans fil', 'ajourée'], why: 'Légère, ajourée, sans fil.', shape: { wireless: true } }),
  souris('g309', 'Logitech', 'G309 Lightspeed', 66, { neuf: 59.99 }, { facts: ['Sans fil', 'longue autonomie'], why: 'Précise et endurante.', shape: { wireless: true } }),
  souris('dav3', 'Razer', 'DeathAdder V3 HyperSpeed', 74, { neuf: 64.99 }, { facts: ['Sans fil', '55 g'], why: 'Très légère, forme de référence.', shape: { wireless: true } }),
  souris('mx3s', 'Logitech', 'MX Master 3S', 70, { neuf: 73.99 }, { look: 'neutre', facts: ['Sans fil', 'ergonomique', 'travail'], why: 'La meilleure pour travailler toute la journée.', shape: { wireless: true } }),
  souris('g502x', 'Logitech', 'G502 X Lightspeed', 76, { neuf: 79.99 }, { facts: ['Sans fil', 'treize commandes'], why: 'La polyvalente : jeu, montage, raccourcis.', shape: { wireless: true } }),
  souris('harpe', 'Asus', 'ROG Harpe II Ace', 82, { neuf: 99 }, { facts: ['Sans fil', 'ultra légère'], why: 'Une plume pour les jeux de tir.', shape: { wireless: true } }),
  souris('dex-w', 'Logitech', 'G Pro X Superlight 2 Dex blanche', 92, { neuf: 158.99 }, { look: 'blanc', facts: ['Sans fil', '60 g', 'compétition'], why: 'Celle des professionnels, en blanc.', shape: { wireless: true } }),

  // Tapis
  tapis('g240', 'Logitech', 'G240', 24, { neuf: 6.99 }, { facts: ['Petit', 'tissu'], why: 'Une surface propre pour la souris.' }),
  tapis('selenium-w', 'The G-Lab', 'Pad Selenium blanc', 34, { neuf: 9.99 }, { look: 'blanc', facts: ['Moyen', 'blanc'], why: 'Blanc et pas cher.' }),
  tapis('desk-ali', 'Générique', 'sous-main 90 x 40 cm', 44, { ali: 12 }, { look: 'neutre', query: 'desk mat 900x400', facts: ['Très grand', 'sous le clavier'], why: 'Couvre tout le bureau pour presque rien.', shape: { large: true } }),
  tapis('g840', 'Logitech', 'G840 XL', 64, { neuf: 21.99 }, { facts: ['Très grand', 'sous le clavier'], why: 'Le grand format le moins cher d’une grande marque.', shape: { large: true } }),
  tapis('qck-heavy', 'SteelSeries', 'QcK Heavy XXL', 66, { neuf: 30.39 }, { facts: ['Très grand', 'très épais'], why: 'Épais et confortable pour le poignet.', shape: { large: true } }),
  tapis('gigantus', 'Razer', 'Gigantus V2 XXL', 67, { neuf: 34.28 }, { facts: ['Très grand', 'tissu épais'], why: 'Grand, épais, base antidérapante.', shape: { large: true } }),
  tapis('hone-ace', 'Asus', 'ROG Hone Ace XXL', 68, { neuf: 39.95 }, { facts: ['Très grand', 'surface lisse'], why: 'Surface très lisse pour la précision.', shape: { large: true } }),
  tapis('qckxxl', 'SteelSeries', 'QcK XXL', 66, { neuf: 24.99 }, { facts: ['Très grand', 'tissu épais'], why: 'Une glisse régulière, sans surprise.', shape: { large: true } }),
  tapis('scabbard', 'Asus', 'ROG Scabbard II XXL Arctic Grey', 72, { neuf: 34.95 }, { look: 'blanc', facts: ['Très grand', 'gris clair', 'anti-taches'], why: 'Clair, immense, se nettoie d’un coup d’éponge.', shape: { large: true } }),
  tapis('mm700', 'Corsair', 'MM700 RGB', 74, { neuf: 42.99 }, { rgb: true, facts: ['Très grand', 'bord lumineux'], why: 'Le contour s’illumine.', shape: { large: true } }),

  // Casques
  casque('nova1', 'SteelSeries', 'Arctis Nova 1', 42, { neuf: 21.57 }, { facts: ['Filaire', 'léger', 'micro'], why: 'Un vrai bon casque à ce prix, c’est rare.' }),
  casque('g321-w', 'Logitech', 'G321 Lightspeed blanc', 52, { neuf: 32.29 }, { look: 'blanc', facts: ['Sans fil', 'léger'], why: 'Le sans fil blanc au plus petit prix.', shape: { wireless: true } }),
  casque('h6', 'Fifine', 'casque H6', 34, { ali: 30 }, { look: 'blanc', rgb: true, query: 'Fifine H6 casque', facts: ['Filaire USB', 'lumineux'], why: 'Casque lumineux vendu sur AliExpress.' }),
  casque('nova3', 'SteelSeries', 'Arctis Nova 3', 56, { neuf: 45.03 }, { rgb: true, facts: ['Filaire', 'confort'], why: 'Très confortable pour les longues soirées.' }),
  casque('barracuda-x', 'Razer', 'Barracuda X', 66, { neuf: 63.91 }, { facts: ['Sans fil', 'léger', 'micro'], why: 'Léger et sans fil, PC et téléphone.', shape: { wireless: true } }),
  casque('stinger3w', 'HyperX', 'Cloud Stinger 3 Wireless', 70, { neuf: 79.99 }, { facts: ['Sans fil', 'léger', 'long usage'], why: 'Confortable pour de longues soirées.', shape: { wireless: true } }),
  casque('pelta', 'Asus', 'ROG Pelta', 72, { neuf: 84.95 }, { rgb: true, facts: ['Sans fil', 'léger', 'lumineux'], why: 'Léger, sans fil, avec de la lumière.', shape: { wireless: true } }),
  casque('hs80max', 'Corsair', 'HS80 Max Wireless', 84, { neuf: 119.9 }, { facts: ['Sans fil', 'son précis', 'très confortable'], why: 'Un son large et un grand confort.', shape: { wireless: true } }),
  casque('bsv2pro', 'Razer', 'BlackShark V2 Pro', 88, { neuf: 149.95 }, { facts: ['Sans fil', 'compétition', 'micro net'], why: 'Pensé pour entendre où est l’adversaire.', shape: { wireless: true } }),
  casque('a50x', 'Logitech', 'Astro A50 X', 97, { neuf: 269.99 }, { facts: ['Sans fil', 'base de recharge', 'plusieurs appareils'], why: 'Haut de gamme : console, PC et téléphone.', shape: { wireless: true } }),
  casque('cloud3', 'HyperX', 'Cloud III', 64, { neuf: 56.99 }, { facts: ['Filaire', 'très confortable', 'bon micro'], why: 'La référence du confort filaire.' }),
  casque('hs55-w', 'Corsair', 'HS55 Stereo blanc', 58, { neuf: 57.99 }, { look: 'blanc', facts: ['Filaire', 'blanc'], why: 'Simple, léger, blanc.' }),
  casque('g733-w', 'Logitech', 'G733 Lightspeed blanc', 70, { neuf: 75.74 }, { look: 'blanc', rgb: true, facts: ['Sans fil', 'lumineux', 'blanc'], why: 'Le plus joli des sans fil blancs.', shape: { wireless: true } }),
  casque('cloud3s', 'HyperX', 'Cloud III S Wireless', 76, { neuf: 90.99 }, { facts: ['Sans fil', 'très longue autonomie'], why: 'On oublie de le recharger.', shape: { wireless: true } }),
  casque('nova5', 'SteelSeries', 'Arctis Nova 5 Wireless', 78, { neuf: 94.19 }, { facts: ['Sans fil', 'réglages par jeu'], why: 'Très bon son, réglé pour chaque jeu.', shape: { wireless: true } }),
  casque('gprox2-w', 'Logitech', 'G Pro X 2 Lightspeed blanc', 84, { neuf: 112.39 }, { look: 'blanc', facts: ['Sans fil', 'compétition', 'blanc'], why: 'Le son précis des joueurs professionnels.', shape: { wireless: true } }),
  casque('nova7-w', 'SteelSeries', 'Arctis Nova 7 Gen 2 blanc', 88, { neuf: 139.99 }, { look: 'blanc', facts: ['Sans fil', 'Bluetooth en plus'], why: 'PC et téléphone en même temps.', shape: { wireless: true } }),
  casque('a50-w', 'Logitech', 'Astro A50 Gen 5 blanc', 94, { neuf: 169.99 }, { look: 'blanc', facts: ['Sans fil', 'base de recharge'], why: 'Haut de gamme, se pose sur sa base pour charger.', shape: { wireless: true } }),

  // Micros
  micro('k669', 'Fifine', 'K669', 40, { ali: 28, neufEstime: 32 }, { facts: ['USB', 'petit trépied'], why: 'On te comprend enfin, pour trente euros.' }),
  micro('atr4750', 'Audio-Technica', 'ATR4750', 36, { neuf: 28 }, { facts: ['USB', 'col souple'], why: 'Discret, parfait pour les appels.' }),
  micro('orb-w', 'Logitech', 'Yeti Orb blanc', 54, { neuf: 39.95 }, { look: 'blanc', rgb: true, facts: ['USB', 'blanc', 'lumineux'], why: 'Petit, blanc, son propre.' }),
  micro('orb', 'Logitech', 'Yeti Orb', 53, { neuf: 39.95 }, { rgb: true, facts: ['USB', 'lumineux'], why: 'Petit et efficace.' }),
  micro('am8', 'Fifine', 'AM8', 64, { ali: 46, neufEstime: 55 }, { look: 'blanc', rgb: true, query: 'Fifine AM8 blanc', facts: ['USB et XLR', 'isole du bruit'], why: 'Coupe bien le bruit du clavier.', shape: { arm: true } }),
  micro('seiren', 'Razer', 'Seiren V3 Chroma', 62, { neuf: 61.05 }, { rgb: true, facts: ['USB', 'lumineux', 'anti-choc'], why: 'Bon son et jolie lumière.' }),
  micro('seiren-mini', 'Razer', 'Seiren V3 Mini', 46, { neuf: 31.01 }, { facts: ['USB', 'très petit'], why: 'Mini micro, voix claire.' }),
  micro('quad2s', 'HyperX', 'QuadCast 2 S', 78, { neuf: 113.99 }, { rgb: true, facts: ['USB', 'lumineux', 'quatre directions'], why: 'Le favori du stream, avec de la lumière.' }),
  micro('carnyx-w', 'Asus', 'ROG Carnyx blanc', 88, { neuf: 169.95 }, { look: 'blanc', facts: ['USB et XLR', 'blanc', 'voix de studio'], why: 'Une voix de studio, en blanc.' }),
  micro('quad2', 'HyperX', 'QuadCast 2', 72, { neuf: 74.99 }, { facts: ['USB', 'quatre directions'], why: 'Le favori des débuts en stream.' }),
  micro('quad2-w', 'HyperX', 'QuadCast 2 blanc', 72, { neuf: 88.99 }, { look: 'blanc', facts: ['USB', 'quatre directions', 'blanc'], why: 'Le favori des débuts en stream, en blanc.' }),
  micro('yetigx-w', 'Logitech', 'Yeti GX blanc', 76, { neuf: 84.99 }, { look: 'blanc', rgb: true, facts: ['USB', 'isole du bruit', 'blanc'], why: 'Dynamique : il n’entend que toi.', shape: { arm: true } }),
  micro('wave3', 'Elgato', 'Wave 3 Mk.2', 84, { neuf: 119.99 }, { facts: ['USB', 'mixeur intégré'], why: 'Le plus pratique pour streamer sérieusement.' }),
  // 59,49 € chez AiO.lv, 45,95 € sur la boutique Fifine (épuisé), relevés non datés : micro, bras et filtre en un kit.
  micro('a6t', 'Fifine', 'AmpliGame A6T avec bras', 60, { neufEstime: 59.49 }, { rgb: true, query: 'Fifine A6T bras', facts: ['USB', 'bras articulé fourni', 'lumineux'], why: 'Le micro sur bras le moins cher, tout compris.', shape: { arm: true } }),
  // 107,99 € chez Kaufland.fr, 79,90 € chez Galaxus, relevés non datés.
  micro('am8t', 'Fifine', 'AM8T avec bras', 68, { neufEstime: 107.99 }, { rgb: true, query: 'Fifine AM8T bras', facts: ['USB et XLR', 'bras articulé fourni', 'isole du bruit'], why: 'Le AM8 et son bras, prêts à pincer au bureau.', shape: { arm: true } }),
  micro('podmic', 'Rode', 'PodMic USB', 90, { neuf: 219.95 }, { facts: ['USB et XLR', 'voix de radio'], why: 'Une voix de studio, sur bras articulé.', shape: { arm: true } }),

  // Webcams
  webcam('c270', 'Logitech', 'C270', 20, { neuf: 15.95 }, { facts: ['HD', 'simple'], why: 'On te voit, c’est déjà ça.' }),
  webcam('brio100', 'Logitech', 'Brio 100', 44, { neuf: 24.99 }, { facts: ['Full HD', 'cache'], why: 'Nette, avec un cache pour l’intimité.' }),
  webcam('brio100-w', 'Logitech', 'Brio 100 blanche', 44, { neuf: 29.99 }, { look: 'blanc', facts: ['Full HD', 'cache', 'blanche'], why: 'Nette, blanche, avec un cache pour l’intimité.' }),
  webcam('ali2k', 'Générique', 'webcam 2K autofocus', 36, { ali: 26 }, { query: 'webcam 2k autofocus', facts: ['2K', 'mise au point auto'], why: 'Correcte et peu chère sur AliExpress.' }),
  webcam('c920', 'Logitech', 'C920', 58, { neuf: 54.99 }, { facts: ['Full HD', 'autofocus'], why: 'La valeur sûre depuis des années.' }),
  webcam('brio300-w', 'Logitech', 'Brio 300 blanche', 54, { neuf: 55.99 }, { look: 'blanc', facts: ['Full HD', 'cache', 'blanche'], why: 'Nette, blanche, avec cache pour l’intimité.' }),
  webcam('c922', 'Logitech', 'C922', 62, { neuf: 62.99 }, { facts: ['Full HD', 'fond flou'], why: 'Image nette et fluide en stream.' }),
  webcam('brio4k', 'Logitech', 'Brio 4K', 78, { neuf: 99.99 }, { facts: ['4K', 'bonne lumière'], why: 'Très nette même en lumière faible.' }),
  webcam('neo', 'Elgato', 'Facecam Neo', 66, { neuf: 69.99 }, { look: 'blanc', facts: ['Full HD', 'image douce'], why: 'Belle image sans réglage.' }),
  webcam('kiyo-w', 'Razer', 'Kiyo V2 X blanche', 70, { neuf: 74.99 }, { look: 'blanc', facts: ['2K', 'blanche'], why: 'Une image fine, en blanc.' }),
  webcam('facecam2', 'Elgato', 'Facecam MK.2', 80, { neuf: 104.99 }, { facts: ['Full HD fluide', 'bon capteur'], why: 'Très bonne même avec peu de lumière.' }),
  webcam('mxbrio', 'Logitech', 'MX Brio', 90, { neuf: 149.99 }, { look: 'neutre', facts: ['4K', 'gros capteur'], why: 'La plus belle image de la sélection.' }),

  // Enceintes
  enceintes('z150-w', 'Logitech', 'Z150 blanches', 26, { neuf: 18.99 }, { look: 'blanc', facts: ['Filaires', 'compactes'], why: 'Du son propre dans peu de place.' }),
  enceintes('z207', 'Logitech', 'Z207', 40, { neuf: 35.34 }, { facts: ['Bluetooth', 'compactes'], why: 'Elles se relient aussi au téléphone.' }),
  enceintes('ali', 'Hecate', 'G2000', 46, { ali: 46, neuf: 59.99 }, { rgb: true, facts: ['Bluetooth', 'lumineuses'], why: 'Petites, puissantes, lumineuses.' }),
  enceintes('z407', 'Logitech', 'Z407', 60, { neuf: 82.95 }, { facts: ['Caisson de basses', 'Bluetooth'], why: 'De vraies basses à prix doux.' }),
  enceintes('r1280db', 'Edifier', 'R1280DB', 72, { neuf: 109.95 }, { facts: ['Bluetooth', 'bois', 'son chaud'], why: 'Un son généreux, en caissons de bois.' }),
  enceintes('nommo', 'Razer', 'Nommo V2 X', 70, { neuf: 119.99 }, { rgb: true, facts: ['USB', 'lumineuses'], why: 'Compactes et lumineuses pour le bureau.' }),
  enceintes('qr65-w', 'Edifier', 'QR65 blanches', 90, { neuf: 274.9 }, { look: 'blanc', facts: ['Bluetooth', 'blanches', 'très bon son'], why: 'Un son de salon en format bureau.' }),
  enceintes('qr30-w', 'Edifier', 'QR30 blanches', 66, { neuf: 89.9 }, { look: 'blanc', rgb: true, facts: ['Bluetooth', 'lumineuses', 'blanches'], why: 'Belles et chaleureuses sur un bureau clair.' }),
  enceintes('mr3-w', 'Edifier', 'MR3 blanches', 74, { neuf: 99.9 }, { look: 'blanc', facts: ['Monitoring', 'Bluetooth'], why: 'Un son neutre, idéal pour le montage.' }),
  enceintes('m60', 'Edifier', 'M60', 78, { neuf: 119.99 }, { facts: ['USB-C', 'haute définition'], why: 'Petites et étonnamment pleines.' }),
  enceintes('mr5-w', 'Edifier', 'MR5 blanches', 88, { neuf: 239.9 }, { look: 'blanc', facts: ['Monitoring', 'trois voies'], why: 'Presque un studio sur le bureau.' }),

  // Bureaux
  bureau('linnmon', 'Ikea', 'Linnmon et Adils 120 cm', 22, { occasion: 35 }, { look: 'blanc', query: 'bureau Ikea Linnmon 120', facts: ['120 x 60 cm', 'plateau blanc'], why: 'Le bureau d’occasion le plus simple à trouver.', shape: { width: 1.2 } }),
  bureau('acier', 'Vasagle', 'bureau acier 140 x 60', 36, { neufEstime: 79 }, { look: 'neutre', query: 'bureau 140x60 Vasagle', facts: ['140 x 60 cm', 'bois et acier'], why: 'Solide, large, monté en une heure.', shape: { width: 1.4, wood: true } }),
  bureau('bekant', 'Ikea', 'Bekant 160 cm', 48, { occasion: 110 }, { look: 'blanc', query: 'bureau Ikea Bekant 160', facts: ['160 x 80 cm', 'garanti longtemps'], why: 'Grand et increvable, souvent revendu.', shape: { width: 1.6 } }),
  bureau('fezibo', 'Fezibo', 'assis-debout 140 x 70 blanc', 66, { neufEstime: 139.99 }, { look: 'blanc', facts: ['140 x 70 cm', 'électrique', 'blanc'], why: 'Monte et descend tout seul, à petit prix.', shape: { width: 1.4, standing: true } }),
  bureau('vinsetto', 'Vinsetto', 'assis-debout 140 x 70', 62, { neufEstime: 166.9 }, { look: 'neutre', facts: ['140 x 70 cm', 'électrique', 'bois'], why: 'Électrique, plateau effet bois.', shape: { width: 1.4, standing: true, wood: true } }),
  bureau('flexi', 'Flexispot', 'double moteur 140 x 70 érable', 82, { neufEstime: 269.99 }, { look: 'blanc', query: 'Flexispot double moteur 140x70', facts: ['140 x 70 cm', 'deux moteurs', 'plateau érable'], why: 'Stable même debout, plateau chaleureux.', shape: { width: 1.4, standing: true, wood: true } }),
  bureau('flexipro', 'Flexispot', 'E7 Pro 160 x 80', 90, { neufEstime: 449 }, { look: 'blanc', query: 'Flexispot E7 Pro 160x80', facts: ['160 x 80 cm', 'deux moteurs', 'très stable'], why: 'Très grand, très stable, pour longtemps.', shape: { width: 1.6, standing: true, wood: true } }),

  // Chaises
  chaise('tempest', 'Tempest', 'AeroGamer', 28, { neuf: 79.33 }, { facts: ['Tissu respirant', 'style baquet'], why: 'La chaise de jeu la moins chère de la sélection.' }),
  chaise('markus', 'Ikea', 'Markus', 52, { occasion: 70 }, { query: 'chaise Ikea Markus', facts: ['Haut dossier', 'très répandue'], why: 'Un classique confortable, facile à trouver d’occasion.', shape: { mesh: true } }),
  chaise('aeroflex', 'Advance', 'Aeroflex', 50, { neuf: 149.99 }, { facts: ['Maille', 'accoudoirs réglables'], why: 'Respirante et réglable.', shape: { mesh: true } }),
  chaise('m57', 'Sihoo', 'M57', 68, { neufEstime: 199.99 }, { facts: ['Maille', 'soutien du dos', 'appui-tête'], why: 'Le meilleur dos pour deux cents euros.', shape: { mesh: true } }),
  chaise('rg400', 'Oraxeat', 'RG400', 62, { neuf: 269.99 }, { facts: ['Style baquet', 'mousse ferme'], why: 'Le style gamer, en solide.' }),
  chaise('raven', 'Spirit of Gamer', 'Raven', 46, { neuf: 179.99 }, { facts: ['Style baquet', 'simple'], why: 'Une chaise de jeu correcte à moins de deux cents euros.' }),
  chaise('epic-compact', 'Noblechairs', 'Epic Compact', 82, { neuf: 359.99 }, { facts: ['Style baquet', 'taille réduite'], why: 'Taillée pour les petits gabarits.' }),
  chaise('hero', 'Noblechairs', 'Hero', 90, { neuf: 399.95 }, { facts: ['Style baquet', 'réglages précis'], why: 'La référence des chaises de jeu.' }),
  chaise('ultim8', 'REKT', 'ULTIM8 Plus', 85, { neuf: 429.95 }, { facts: ['Style baquet', 'très réglable'], why: 'Solide et très réglable.' }),
  chaise('leap', 'Steelcase', 'Leap V2', 86, { occasion: 320 }, { query: 'Steelcase Leap V2', facts: ['Haut de gamme', 'reconditionnée'], why: 'Une chaise de bureau à mille euros, en seconde main.', shape: { mesh: false } }),
  chaise('c300', 'Sihoo', 'Doro C300 grise', 80, { neufEstime: 319.99 }, { look: 'blanc', facts: ['Maille', 'dossier qui suit', 'grise'], why: 'Le dossier accompagne tes mouvements.', shape: { mesh: true } }),
  chaise('tc500-w', 'Corsair', 'TC500 Luxe Frost', 78, { neuf: 369.99 }, { look: 'blanc', facts: ['Style baquet', 'claire', 'accoudoirs souples'], why: 'La plus belle des chaises claires.' }),
  chaise('aeron', 'Herman Miller', 'Aeron', 92, { occasion: 450 }, { query: 'Herman Miller Aeron', facts: ['Légendaire', 'maille', 'reconditionnée'], why: 'La référence mondiale, au tiers du prix neuf.', shape: { mesh: true } }),
  chaise('refine', 'Fractal Design', 'Refine Mesh', 88, { neuf: 499.95 }, { facts: ['Maille', 'très réglable'], why: 'Sobre, précise, faite pour durer.', shape: { mesh: true } }),

  // Bras d'écran
  bras('simple', 'Huanuo', 'bras simple 32 pouces', 46, { neufEstime: 19.54 }, { facts: ['Jusqu’à 32 pouces', '9 kg'], why: 'Libère le bureau pour vingt euros.', query: 'Huanuo bras ecran simple' }),
  bras('ali', 'Générique', 'bras à ressort 32 pouces', 50, { ali: 24 }, { look: 'blanc', query: 'monitor arm gas spring white', facts: ['Jusqu’à 32 pouces', 'blanc'], why: 'À ressort et blanc, sur AliExpress.' }),
  bras('mecha', 'Huanuo', 'FlowLift MechaSpring', 70, { neufEstime: 39.99 }, { facts: ['Jusqu’à 32 pouces', 'sans outil'], why: 'Bouge du bout des doigts.' }),
  bras('lourd', 'Huanuo', 'NitroGlide 40 pouces', 80, { neufEstime: 54.99 }, { facts: ['Jusqu’à 40 pouces', '12 kg'], why: 'Tient les écrans larges sans s’affaisser.' }),
  bras('large', 'Huanuo', 'ultra large 49 pouces', 84, { neufEstime: 72.99 }, { facts: ['Jusqu’à 49 pouces', '18 kg'], why: 'Pour les très grands écrans.' }),

  // Lumières
  lampe('ruban', 'Govee', 'ruban LED 5 m', 44, { ali: 16, neufEstime: 24 }, { rgb: true, facts: ['Derrière le bureau', 'couleurs'], why: 'L’ambiance la moins chère qui soit.', shape: { strip: true } }),
  lampe('barre-ali', 'Quntis', 'barre d’écran', 56, { ali: 28, neufEstime: 36 }, { facts: ['Sur l’écran', 'sans reflet'], why: 'Éclaire le bureau sans éblouir.', shape: { bar: true } }),
  lampe('barre-mi', 'Xiaomi', 'Mi barre d’écran', 66, { ali: 42, neufEstime: 49 }, { facts: ['Sur l’écran', 'télécommande'], why: 'Très jolie, réglable à la molette.', shape: { bar: true } }),
  lampe('barres', 'Govee', 'barres lumineuses RGB', 72, { neufEstime: 59 }, { rgb: true, facts: ['Derrière l’écran', 'suivent l’image'], why: 'La lumière suit ce qui se passe à l’écran.', shape: { strip: true } }),
  lampe('benq', 'BenQ', 'ScreenBar', 82, { neufEstime: 109 }, { facts: ['Sur l’écran', 'réglage automatique'], why: 'La plus confortable pour les yeux.', shape: { bar: true } }),
]

const BY_ID = new Map(GEAR.map((g) => [g.id, g]))
export const findGear = (id: string): Gear | undefined => BY_ID.get(id)
export const gearOf = (category: Category): Gear[] => GEAR.filter((g) => g.category === category)
