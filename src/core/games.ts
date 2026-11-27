import { localizeFields } from '../i18n'
import { GAME_EN } from '../i18n/content-en'
import type { Resolution } from './model'

export type Quality = 'bas' | 'moyen' | 'eleve' | 'ultra'
export type Genre = 'esport' | 'aventure' | 'bac-a-sable'
export type SceneKind = 'voxel' | 'city' | 'island' | 'arena' | 'neon' | 'ruins' | 'western' | 'map'

/** D'où vient un chiffre : un test publié, une fiche officielle. */
export interface Source {
  name: string
  url: string
  /** Date de lecture ou de publication, au format jj/mm/aaaa. */
  date: string
}

/** Une mesure publiée par un testeur : c'est le point d'appui des estimations. */
export interface Anchor {
  /** Identifiant de la carte graphique du catalogue la plus proche de celle testée. */
  gpu: string
  res: Resolution
  quality: Quality
  /** Images par seconde en moyenne, telles que publiées. */
  fps: number
  /** Processeur du banc d'essai, pour savoir si la mesure est limitée par lui. */
  cpu: string
  source: Source
  /** Précisions : ray tracing, DLSS, version du jeu. */
  note?: string
  /** Carte réellement testée quand elle diffère de celle du catalogue (mémoire non précisée, autre version). */
  proxy?: string
  /** Mesure prise avec l'upscaling (DLSS, FSR, TSR) actif. */
  upscaled?: boolean
  /** La mesure bute sur le processeur du banc ou sur la limite du jeu : elle ne dit rien de la carte. */
  cpuBound?: boolean
}

export interface GameSize {
  gb: number
  /** « officiel » : lu sur la fiche de l'éditeur ou de la boutique. « approx » : ordre de grandeur de la presse. */
  basis: 'officiel' | 'approx'
  source: string
  url?: string
}

export interface Game {
  id: string
  name: string
  genre: Genre
  /** Style du décor dans la mini-simulation. */
  scene: SceneKind
  accent: string
  /** Jouable sur PC aujourd'hui. */
  pc: boolean
  /** Une phrase pour dire ce qui pèse sur la machine dans ce jeu. */
  load: string
  size?: GameSize
  anchors: Anchor[]
  /** Figure dans la liste des images par seconde, même sans mesure (la ligne dit alors pourquoi). */
  inFpsList?: boolean
  /** Pourquoi on n'affiche aucun chiffre pour ce jeu. */
  noData?: string
  /** Gain d'images en baissant les réglages (ultra = 1), quand il est connu pour ce jeu. */
  quality?: Record<Quality, number>
  /** Jusqu'où on prolonge une mesure : au-delà de ce rapport de puissance, pas de chiffre. Par défaut 3,2. */
  reach?: number
  /** Ce qui rend les chiffres de ce jeu moins sûrs, dit à la personne. */
  caveat?: string
  /** Plafond d'images par seconde imposé par le jeu lui-même. */
  fpsCap?: number
  /** Le réglage ultra des mesures inclut le ray tracing. */
  rtUltra?: true
  /** Les mesures publiées montrent les cartes à 8 Go qui décrochent en réglages hauts : elles se comparent entre elles. */
  vram8?: true
  /** Ce que donne un processeur de référence quand la carte ne limite plus (jeux d'esport). */
  cpuCap?: { fps: number; cpu: string; source?: Source; /** Ordre de grandeur sans test publié. */ estimate?: true }
}

const NB_5060: Source = { name: 'Notebookcheck, test de la RTX 5060 (banc Ryzen 7 9800X3D)', url: 'https://www.notebookcheck.net/Asus-Prime-GeForce-RTX-5060-OC-review-Strong-price-performance-GPU-for-1080p-gaming.1039116.0.html', date: '18/06/2025' }
const NB_5060TI: Source = { name: 'Notebookcheck, test de la RTX 5060 Ti (banc Ryzen 7 9800X3D)', url: 'https://www.notebookcheck.net/PNY-GeForce-RTX-5060-Ti-OC-review-A-recommendation-for-Full-HD-not-always-for-WQHD.1320011.0.html', date: '2026' }
const NB_CS2: Source = { name: 'Notebookcheck, base de mesures Counter-Strike 2', url: 'https://www.notebookcheck.net/Counter-Strike-2-in-review-laptop-and-desktop-benchmarks.767018.0.html', date: '11/11/2023, base mise à jour le 05/10/2026' }
const TS_9800: Source = { name: 'TechSpot, Ryzen 7 9800X3D contre 7800X3D (1080p, RTX 4090)', url: 'https://www.techspot.com/review/2917-amd-ryzen-7-9800x3d-vs-7800x3d/', date: '2024, lu le 26/11/2026' }
const NB_ELDEN: Source = { name: 'Notebookcheck, base de mesures Elden Ring', url: 'https://www.notebookcheck.net/Elden-Ring-in-test-Notebook-and-desktop-benchmarks.609325.0.html', date: '21/03/2022, base mise à jour le 05/10/2026' }
const NB_RDR2: Source = { name: 'Notebookcheck, base de mesures Red Dead Redemption 2', url: 'https://www.notebookcheck.net/Red-Dead-Redemption-2-Notebook-and-PC-Benchmarks.446993.0.html', date: '09/12/2019, base mise à jour le 05/10/2026' }
const NB_BF6: Source = { name: 'Notebookcheck, test de Battlefield 6', url: 'https://www.notebookcheck.net/Battlefield-6-review-Laptop-gamers-get-their-money-s-worth-too.1138007.0.html', date: '14/10/2025, mis à jour le 01/11/2026' }
const NB_ARC: Source = { name: 'Notebookcheck, test d’ARC Raiders', url: 'https://www.notebookcheck.net/ARC-Raiders-review-A-contender-for-game-of-the-year.1156011.0.html', date: '06/11/2025, mis à jour le 05/10/2026' }
const NB_BO7: Source = { name: 'Notebookcheck, test de Call of Duty : Black Ops 7', url: 'https://www.notebookcheck.net/Call-of-Duty-Black-Ops-7-Review-A-question-of-getting-the-settings-right.1166675.0.html', date: '21/11/2025, mis à jour le 05/10/2026' }
const NB_MHW: Source = { name: 'Notebookcheck, test de Monster Hunter Wilds', url: 'https://www.notebookcheck.net/Monster-Hunter-Wilds-performance-review-Demanding-action-role-playing-game-hit-needs-a-dGPU-to-run-well.975933.0.html', date: '10/03/2025, mis à jour le 05/10/2026' }
const CB_FORTNITE: Source = { name: 'ComputerBase, benchmark Fortnite (banc Ryzen 9 7950X3D)', url: 'https://www.computerbase.de/2024-04/fortnite-benchmark-test-2024/', date: '19/04/2024' }
const CB_APEX: Source = { name: 'ComputerBase, benchmark Apex Legends', url: 'https://www.computerbase.de/2020-02/apex-legends-benchmark-test/', date: '02/2020' }
const NB_RL: Source = { name: 'Notebookcheck, base de mesures Rocket League', url: 'https://www.notebookcheck.net/Rocket-League-Notebook-and-Desktop-Benchmarks.226604.0.html', date: '09/06/2017, base mise à jour le 18/02/2026' }

type Row = [gpu: string, res: Resolution, quality: Quality, fps: number]
/** Mesures d'une même page, sur un même banc : plus sûr que de mélanger des sources. */
const rows = (list: Row[], cpu: string, source: Source, note?: string, flags: Pick<Anchor, 'upscaled'> = {}): Anchor[] =>
  list.map(([gpu, res, quality, fps]) => ({ gpu, res, quality, fps, cpu, source, ...(note ? { note } : {}), ...flags }))

/** Une colonne d'un tableau publié ; null pour une colonne qu'on ne reprend pas (720p, réglage à part). */
type Col = [Resolution, Quality] | null
/** Une ligne recopiée telle que publiée (null : case vide), avec les numéros des cases qui butent sur un plafond. */
type Line = [gpu: string, fps: (number | null)[], extra?: { cpuBound?: number[]; proxy?: string }]
/** Colonnes des tableaux Notebookcheck : bas, moyen, élevé et ultra en 1080p, puis ultra en 1440p et en 4K. */
const NB6: Col[] = [['1080p', 'bas'], ['1080p', 'moyen'], ['1080p', 'eleve'], ['1080p', 'ultra'], ['1440p', 'ultra'], ['4k', 'ultra']]
const table = (cols: Col[], lines: Line[], cpu: string, source: Source, note?: string): Anchor[] =>
  lines.flatMap(([gpu, values, extra = {}]) =>
    values.flatMap((fps, i) => {
      const col = cols[i]
      if (fps === null || !col) return []
      return [{ gpu, res: col[0], quality: col[1], fps, cpu, source, ...(note ? { note } : {}), ...(extra.proxy ? { proxy: extra.proxy } : {}), ...(extra.cpuBound?.includes(i) ? { cpuBound: true } : {}) }]
    }),
  )
/** Notebookcheck range la RTX 5060 Ti sans dire si elle a 8 ou 16 Go. */
const TI = { proxy: 'RTX 5060 Ti (8 ou 16 Go, non précisé)' }
/** Les mesures de la base Notebookcheck viennent de plusieurs PC de test. */
const NB_BENCH = 'variable (base Notebookcheck)'

const steam = (id: number) => `https://store.steampowered.com/api/appdetails?appids=${id}&l=french`
const READ = '25/11/2026'
const official = (gb: number, source: string, url?: string): GameSize => ({ gb, basis: 'officiel', source: `${source}, lu le ${READ}`, ...(url ? { url } : {}) })

export const GAMES: Game[] = [
  {
    id: 'bf6',
    name: 'Battlefield 6',
    genre: 'esport',
    scene: 'map',
    accent: '#ff7a1a',
    pc: true,
    load: 'Grandes cartes et destructions : la carte graphique travaille beaucoup, le processeur aussi dans les grosses parties.',
    inFpsList: true,
    // En 1440p Overkill, la RTX 5060 (8 Go) tombe à 37,3 quand la RTX 3060 (12 Go), plus lente, fait 40,6.
    vram8: true,
    // Rapports élevé, moyen et bas contre Overkill, lus en 1080p chez Notebookcheck (RTX 4060, 3060 Ti, 5070 Ti, RX 9060 XT 16 Go).
    quality: { ultra: 1, eleve: 1.45, moyen: 1.7, bas: 1.9 },
    anchors: table(
      NB6,
      [
        ['gpu-5090', [null, null, null, 224, 174.4, 106.9]],
        // 284 et 261 : la RTX 4090 ne fait que 290 sur la même base, c'est le processeur qui bloque.
        ['gpu-5080-palit', [284, 261, 228, 175.6, 129.1, 74.7], { cpuBound: [0, 1] }],
        ['gpu-5070ti', [254, 233, 202, 152.7, 111.8, 62.9]],
        ['gpu-9070xt', [260, 241, 208, 145.3, 109.6, 64.4]],
        ['gpu-9070', [250, 229, 195.9, 135.7, 101.2, 58.3]],
        ['gpu-5060ti-16', [172.4, 155.3, 131.4, 96.6, 66.9, 36.2], TI],
        ['gpu-9060-16', [169.2, 155.3, 129.5, 86.1, 61.6, 34.5]],
        ['gpu-5060-ventus', [157.5, 142.5, 120.8, 82.3, 37.3, null]],
        ['gpu-6700xt', [130.2, 117.4, 100.6, 68.4, 47.3, 25.1]],
        ['gpu-3060ti', [133.6, 119.9, 102.8, 72.7, 42.5, 23.2]],
        ['gpu-4060', [121.7, 110.3, 91.9, 62.9, 42.5, null]],
        ['gpu-b580', [113.1, 103.1, 89.3, 68.1, 49.4, 15.5]],
        ['gpu-3060', [102.9, 94.7, 80.5, 57.9, 40.6, 21.2]],
        ['gpu-6600', [98.2, 88, 71.5, 47.5, 25.4, null]],
        ['gpu-1660s', [72.4, 59.9, 42.2, 30.7, null, null]],
      ],
      NB_BENCH,
      NB_BF6,
      'Préréglages Low, Medium, High et Overkill (traduit en Ultra), anticrénelage TAA, sans upscaling.',
    ),
  },
  {
    id: 'arcraiders',
    name: 'ARC Raiders',
    genre: 'esport',
    scene: 'ruins',
    accent: '#e8d23a',
    pc: true,
    load: 'Bien optimisé en réglages bas et moyens ; le réglage le plus haut ajoute le ray tracing, qui coûte cher.',
    rtUltra: true,
    inFpsList: true,
    // Rapports lus en 1080p chez Notebookcheck (RTX 5060, RX 9060 XT 16 Go, RTX 3060 Ti) : Epic avec ray tracing coûte beaucoup.
    quality: { ultra: 1, eleve: 1.6, moyen: 2.05, bas: 3.2 },
    anchors: table(
      NB6,
      [
        ['gpu-5090', [null, null, null, 181.1, 148.4, 100.7]],
        // 367 et 371 en bas : la RTX 4090 plafonne à 403 sur la même base, le processeur compte déjà.
        ['gpu-5080-palit', [367, 268, 217, 148.6, 114, 70.1], { cpuBound: [0] }],
        ['gpu-5070ti', [354, 255, 207, 139.9, 102.9, 62.2]],
        ['gpu-9070xt', [371, 261, 203, 128.2, 96.4, 55.4], { cpuBound: [0] }],
        ['gpu-9070', [354, 239, 181.1, 112.4, 83.7, 47.5]],
        ['gpu-5060ti-16', [260, 171.2, 134.4, 88.5, 63.9, 35.9], TI],
        ['gpu-9060-16', [257, 168.9, 128.1, 78.3, 56.3, 31.2]],
        ['gpu-5060-ventus', [260, 162.1, 124.3, 78.6, 56.3, 32]],
        ['gpu-6700xt', [192.6, 123.4, 94.1, 56.1, 41, 23.7]],
        ['gpu-3060ti', [213, 133.7, 105, 65.1, 47.6, 26.4]],
        ['gpu-4060', [210, 120.3, 92.4, 62.5, 42.5, 23]],
        ['gpu-b580', [193.1, 106.1, 82.1, 54.2, 39.4, 22.3]],
        ['gpu-3060', [172.1, 103.4, 81.5, 46.3, 33.4, null]],
        ['gpu-6600', [139.1, 85.4, 65.4, 38.6, 27.5, null]],
        ['gpu-1660s', [124.5, 81.7, 66.1, null, null, null]],
      ],
      NB_BENCH,
      NB_ARC,
      'Préréglages Low, Medium, High, puis Epic avec ray tracing Epic (traduit en Ultra). Anticrénelage TSR à la définition native, sans upscaling.',
    ),
  },
  {
    id: 'bo7',
    name: 'Call of Duty : Black Ops 7',
    genre: 'esport',
    scene: 'map',
    accent: '#9be36a',
    pc: true,
    load: 'Rapide sans ray tracing ; avec, même les grosses cartes peinent. Warzone tourne sur le même moteur.',
    inFpsList: true,
    caveat: 'Mesures en 1080p seulement sans ray tracing : en 1440p et en 4K, les chiffres sont déduits.',
    // Rapports lus en 1080p (RX 9060 XT 16 Go, RTX 5060, RTX 3060 Ti, Arc B580) : Balanced 1,28, Minimum 1,44 contre Ultra.
    // Le jeu n'a pas de préréglage entre Balanced et Ultra : 1,12 pour « élevé » est une estimation.
    quality: { ultra: 1, eleve: 1.12, moyen: 1.28, bas: 1.44 },
    anchors: table(
      // On ne reprend pas les colonnes Extreme avec ray tracing : les cartes à 8 Go s'y effondrent (RX 6600 : 5 images/s).
      [['1080p', 'bas'], ['1080p', 'moyen'], ['1080p', 'ultra'], null, null, null],
      [
        // Les GeForce les plus fortes plafonnent vers 280 à 310 sur ce banc, en Minimum comme en Balanced.
        ['gpu-5080-palit', [312, 280, 224], { cpuBound: [0, 1, 2] }],
        ['gpu-5070ti', [286, 282, 223], { cpuBound: [0, 1] }],
        ['gpu-9070xt', [393, 345, 277]],
        ['gpu-9070', [325, 290, 234]],
        ['gpu-5060ti-16', [229, 203.5, 158.5], TI],
        ['gpu-9060-16', [248, 222, 173]],
        ['gpu-5060-ventus', [185, 165, 127]],
        ['gpu-6700xt', [193, 168, 129]],
        ['gpu-3060ti', [150, 132, 103]],
        ['gpu-4060', [null, 189, 143]],
        ['gpu-b580', [141, 125, 100]],
        ['gpu-3060', [null, 146, 115]],
        ['gpu-6600', [139, 119, 89]],
        ['gpu-1660s', [96, 85, 61]],
      ],
      NB_BENCH,
      NB_BO7,
      'Préréglages Minimum (Bas), Balanced (Moyen) et Ultra, en 1080p, sans ray tracing ni upscaling.',
    ),
  },
  {
    id: 'mhwilds',
    name: 'Monster Hunter Wilds',
    genre: 'aventure',
    scene: 'western',
    accent: '#d9a441',
    pc: true,
    load: 'Lourd pour la carte graphique comme pour le processeur : même un très gros PC plafonne vers 150 images par seconde.',
    rtUltra: true,
    inFpsList: true,
    // En ultra 1080p, la RTX 5060 (8 Go) fait 42,7 contre 71,8 pour la RX 9060 XT 16 Go, de puissance voisine.
    vram8: true,
    // Rapports lus chez Notebookcheck (RTX 5070 Ti, 4070, 3060, RX 9060 XT 16 Go, 6700 XT) : moyen 1,3, le plus bas 1,55.
    // Pas de colonne « élevé » publiée : 1,15 est une estimation.
    quality: { ultra: 1, eleve: 1.15, moyen: 1.3, bas: 1.55 },
    anchors: table(
      [['1080p', 'bas'], ['1080p', 'moyen'], null, ['1080p', 'ultra'], ['1440p', 'ultra'], ['4k', 'ultra']],
      [
        // En réglage le plus bas, les plus grosses cartes se tiennent entre 152 et 162 : c'est le processeur.
        ['gpu-5090', [161.7, 151.6, null, 130, 114.6, 82.8], { cpuBound: [0, 1] }],
        ['gpu-5080-palit', [152.9, 137, null, 113.6, 93.3, 60.7], { cpuBound: [0] }],
        ['gpu-5070ti', [136.2, 119.2, null, 98.6, 80.1, 51.7]],
        ['gpu-9070xt', [156.3, 143.6, null, 114.7, 92.1, 55.6], { cpuBound: [0] }],
        ['gpu-9070', [152.05, 134.65, null, 106.55, 82.5, 48.45], { cpuBound: [0] }],
        ['gpu-5070-pny', [120.4, 102.1, null, 81.9, 64.1, null]],
        ['gpu-5060ti-16', [97.3, 81.5, null, 66.3, 50.4, 30.1], TI],
        ['gpu-4070', [111.8, 94.2, null, 74.4, 57.2, 33.8]],
        ['gpu-9060-16', [113.9, 93.9, null, 71.8, 53.3, 30.5]],
        ['gpu-5060-ventus', [88.5, 73.6, null, 42.7, 25.9, null]],
        ['gpu-6700xt', [88.5, 72.9, null, 52.4, 38.1, 20.4]],
        ['gpu-3060ti', [77.9, 64.5, null, 42.1, 30.1, null]],
        ['gpu-4060', [74.8, 60.9, null, 39.5, 26.4, null]],
        ['gpu-3060', [61.7, 50.5, null, 38.4, 29.3, 17.3]],
        ['gpu-6600', [62, 49, null, 30.4, 21.7, null]],
        ['gpu-1660s', [40.8, 34.1, null, null, null, null]],
      ],
      NB_BENCH,
      NB_MHW,
      'Préréglages le plus bas et Moyen, puis Ultra avec ray tracing élevé (traduit en Ultra), sans upscaling.',
    ),
  },
  {
    id: 'minecraft',
    inFpsList: true,
    noData: 'Pas de test publié comparable sans ray tracing. Sans mods, le jeu dépend surtout du processeur et de la distance d’affichage.',
    name: 'Minecraft',
    genre: 'bac-a-sable',
    scene: 'voxel',
    accent: '#5fae3d',
    pc: true,
    load: 'Léger en réglages normaux : le processeur compte surtout avec des mods et de grandes distances.',
    size: { gb: 1, basis: 'approx', source: 'minimum indiqué par minecraft.net (sans les mondes ni les mods), non relu', url: 'https://www.minecraft.net/article/minecraft-java-edition-system-requirements' },
    anchors: [],
  },
  {
    id: 'fortnite',
    inFpsList: true,
    caveat: 'Mesures de 2024, toutes avec upscaling (DLSS ou TSR) et Lumen. Les réglages bas et ultra sont déduits, la limite du processeur est un ordre de grandeur.',
    quality: { ultra: 1, eleve: 1.25, moyen: 3.4, bas: 4.2 },
    cpuCap: { fps: 420, cpu: 'cpu-9800x3d', estimate: true },
    name: 'Fortnite',
    genre: 'esport',
    scene: 'island',
    accent: '#8a5cff',
    pc: true,
    load: 'Fluide sur presque tout en réglages bas ; les réglages très hauts avec ray tracing demandent une grosse carte.',
    size: { gb: 30, basis: 'approx', source: 'ordre de grandeur de la presse pour une installation de base (PC Gamer), non relu chez Epic', url: 'https://www.pcgamer.com/fortnite-size-reduction-patch' },
    anchors: rows(
      [
        ['gpu-4070s-w', '1080p', 'eleve', 147.9],
        ['gpu-4070', '1080p', 'eleve', 137.8],
        ['gpu-3070', '1080p', 'eleve', 109.3],
        ['gpu-4060', '1080p', 'eleve', 94.9],
        ['gpu-3060ti', '1080p', 'eleve', 98.9],
        ['gpu-3060', '1080p', 'eleve', 78.8],
        ['gpu-3080', '1080p', 'eleve', 125.5],
        ['gpu-3050', '1080p', 'eleve', 62.2],
        ['gpu-6800xt', '1080p', 'eleve', 140.2],
        ['gpu-7800xt', '1080p', 'eleve', 145.7],
        ['gpu-6700xt', '1080p', 'eleve', 112],
        ['gpu-6600', '1080p', 'eleve', 78],
        ['gpu-1660s', '1080p', 'eleve', 49.2],
        ['gpu-4070s-w', '1440p', 'eleve', 129.1],
        ['gpu-4070', '1440p', 'eleve', 116.1],
        ['gpu-3070', '1440p', 'eleve', 92.7],
        ['gpu-4060', '1440p', 'eleve', 77.8],
        ['gpu-3060ti', '1440p', 'eleve', 84],
        ['gpu-3060', '1440p', 'eleve', 66.7],
        ['gpu-3080', '1440p', 'eleve', 109],
        ['gpu-3050', '1440p', 'eleve', 51],
        ['gpu-6800xt', '1440p', 'eleve', 119.9],
        ['gpu-7800xt', '1440p', 'eleve', 127.8],
        ['gpu-6700xt', '1440p', 'eleve', 95.5],
        ['gpu-6600', '1440p', 'eleve', 64.3],
        ['gpu-4070s-w', '4k', 'eleve', 94.7],
        ['gpu-4070', '4k', 'eleve', 84.3],
        ['gpu-3070', '4k', 'eleve', 65.1],
        ['gpu-4060', '4k', 'eleve', 53.6],
        ['gpu-3060ti', '4k', 'eleve', 61.1],
        ['gpu-3060', '4k', 'eleve', 46.5],
        ['gpu-3080', '4k', 'eleve', 84.7],
        ['gpu-6800xt', '4k', 'eleve', 91],
        ['gpu-7800xt', '4k', 'eleve', 93.3],
        ['gpu-6700xt', '4k', 'eleve', 67.9],
        ['gpu-4060', '1080p', 'moyen', 269.2],
        ['gpu-3060', '1080p', 'moyen', 210.8],
        ['gpu-6600', '1080p', 'moyen', 190.9],
        ['gpu-3050', '1080p', 'moyen', 169.5],
        ['gpu-1660s', '1080p', 'moyen', 148],
      ],
      'Ryzen 9 7950X3D',
      CB_FORTNITE,
      'Réglage Hoch (Épique abaissé à Élevé) avec Lumen, upscaling DLSS ou TSR : Quality en 1080p, Balanced en 1440p, Performance en 4K. Mittel : Moyen.',
      { upscaled: true },
    ),
  },
  {
    id: 'cs2',
    name: 'Counter-Strike 2',
    genre: 'esport',
    scene: 'arena',
    accent: '#ffb347',
    pc: true,
    load: 'Limité par le processeur : une carte moyenne suffit, un bon processeur change tout.',
    size: official(85, 'Steam (minimum indiqué)', steam(730)),
    inFpsList: true,
    caveat: 'La limite du processeur vient d’un autre test (TechSpot) que les mesures des cartes (Notebookcheck) : ce n’est pas la même scène.',
    // TechSpot : 668 images/s pour le 9800X3D avec une RTX 4090 en 1080p, réglages non précisés dans le texte.
    cpuCap: { fps: 668, cpu: 'cpu-9800x3d', source: TS_9800 },
    anchors: table(
      NB6,
      [
        ['gpu-1660s', [285, 243, 136.1, 102.5, 67.2, 32.8]],
        // Les cases vers 330 à 355 butent sur le plafond de la base : la RTX 4090 n'y fait pas mieux (351 et 340).
        ['gpu-6600', [345, 303, 168.2, 123.1, 84.9, 39.6], { cpuBound: [0] }],
        ['gpu-3060ti', [344, 330, 267, 180.7, 145.5, 72.8], { cpuBound: [0, 1] }],
        ['gpu-6700xt', [349, 347, 250, 162, 126.4, 64.8], { cpuBound: [0, 1] }],
        ['gpu-3070', [null, 330, 288, 225, 166.9, 86.2], { cpuBound: [1] }],
        ['gpu-7800xt', [351, 355, 320, 245, 175.1, 83.1], { cpuBound: [0, 1, 2] }],
      ],
      NB_BENCH,
      NB_CS2,
      'Moyennes de plusieurs bancs d’essai. Préréglages Low, Medium, High et Very High (traduit en Ultra).',
    ),
  },
  {
    id: 'valorant',
    inFpsList: true,
    noData: 'Les seules mesures lisibles datent de 2020, avant le passage du jeu à Unreal Engine 5 en juillet 2025, et butent sur les processeurs de l’époque.',
    name: 'Valorant',
    genre: 'esport',
    scene: 'arena',
    accent: '#ff4655',
    pc: true,
    load: 'Très léger : même un petit PC dépasse largement 144 images par seconde.',
    size: { gb: 25, basis: 'approx', source: 'ordre de grandeur de la presse (Dot Esports : 24,6 Go), absent de la page Riot', url: 'https://dotesports.com/valorant/news/valorant-file-size-how-big-is-it-system-requirements-and-more' },
    anchors: [],
  },
  {
    id: 'apex',
    inFpsList: true,
    caveat: 'Une seule carte mesurée, en 2020. La limite du processeur est un ordre de grandeur, sans test publié.',
    reach: 8,
    quality: { ultra: 1, eleve: 1.15, moyen: 1.35, bas: 1.6 },
    cpuCap: { fps: 330, cpu: 'cpu-9800x3d', estimate: true },
    name: 'Apex Legends',
    genre: 'esport',
    scene: 'map',
    accent: '#ff5a36',
    pc: true,
    load: 'Équilibré entre carte et processeur ; les gros combats sollicitent le processeur.',
    size: official(75, 'Steam', steam(1172470)),
    anchors: rows([['gpu-1660s', '1080p', 'ultra', 120.7], ['gpu-1660s', '1440p', 'ultra', 85.3]], 'Ryzen 7 3700X', CB_APEX, 'Détails maximum. Course de 25 secondes sur la carte.'),
  },
  {
    id: 'warzone',
    name: 'Call of Duty : Warzone',
    genre: 'esport',
    scene: 'map',
    accent: '#8fe36a',
    pc: true,
    load: 'La grande carte pèse sur la carte graphique en haute résolution et sur le processeur en 1080p.',
    inFpsList: true,
    noData: 'Pas de test récent lisible : le seul date de Warzone 2.0 (2022), sur un moteur remplacé depuis. Black Ops 7 partage son moteur actuel.',
    anchors: [],
  },
  {
    id: 'cod',
    name: 'Call of Duty : Black Ops 6',
    genre: 'esport',
    scene: 'map',
    accent: '#7dd46a',
    pc: true,
    load: 'Très gourmand en mémoire graphique et en processeur.',
    // En 4K Extreme, la RTX 4060 (8 Go) fait 24 contre 30 pour la RTX 3060 (12 Go), pourtant plus lente.
    vram8: true,
    size: official(115, 'Steam (Call of Duty)', steam(1938090)),
    inFpsList: true,
    anchors: rows(
      [
        ['gpu-5070ti', '1080p', 'ultra', 168], ['gpu-5070ti', '1440p', 'ultra', 131], ['gpu-5070ti', '4k', 'ultra', 85],
        ['gpu-5070-pny', '1080p', 'ultra', 139], ['gpu-5070-pny', '1440p', 'ultra', 103],
        ['gpu-9070xt', '1080p', 'ultra', 187], ['gpu-9070xt', '1440p', 'ultra', 157], ['gpu-9070xt', '4k', 'ultra', 102],
        ['gpu-5060ti-16', '1080p', 'ultra', 111], ['gpu-5060ti-16', '1440p', 'ultra', 81], ['gpu-5060ti-16', '4k', 'ultra', 50],
        ['gpu-5060-ventus', '1080p', 'ultra', 105], ['gpu-5060-ventus', '1440p', 'ultra', 77], ['gpu-5060-ventus', '4k', 'ultra', 49],
        ['gpu-5060-ventus', '1080p', 'eleve', 113], ['gpu-5060-ventus', '1080p', 'moyen', 156], ['gpu-5060-ventus', '1080p', 'bas', 172],
        ['gpu-4060', '1080p', 'ultra', 68], ['gpu-4060', '1440p', 'ultra', 46], ['gpu-4060', '4k', 'ultra', 24],
        ['gpu-3060', '1080p', 'ultra', 66], ['gpu-3060', '1440p', 'ultra', 49], ['gpu-3060', '4k', 'ultra', 30],
        ['gpu-5090', '1440p', 'ultra', 196], ['gpu-5090', '4k', 'ultra', 145],
      ],
      'Ryzen 7 9800X3D',
      NB_5060,
      'Préréglage Extreme de Black Ops 6, traduit en Ultra. Résolution des réglages inférieurs non indiquée, supposée 1080p.',
    ),
  },
  {
    id: 'gta5',
    name: 'GTA V',
    genre: 'aventure',
    scene: 'city',
    accent: '#ff8a3c',
    pc: true,
    load: 'Ancien mais exigeant en réglages maximum : la ville pèse sur la carte graphique et le processeur.',
    size: official(105, 'Steam (version améliorée)', steam(3240220)),
    inFpsList: true,
    caveat: 'Une seule carte mesurée (RTX 5060, banc récent) : estimation plus large, et pas de chiffre pour les cartes très éloignées.',
    reach: 2,
    anchors: rows([['gpu-5060-ventus', '1080p', 'ultra', 171.2], ['gpu-5060-ventus', '1440p', 'ultra', 131.2]], 'Ryzen 7 9800X3D', NB_5060, 'Édition non précisée par le testeur, probablement la version d’origine. Ultra : réglages maximum avec anticrénelage 4x.'),
  },
  {
    id: 'gta6',
    inFpsList: true,
    noData: 'Sorti sur consoles le 19/11/2026. Pas de version PC annoncée, donc aucune mesure.',
    name: 'GTA VI',
    genre: 'aventure',
    scene: 'city',
    accent: '#ff4fa3',
    pc: false,
    load: 'Annoncé sur consoles : pas de version PC annoncée, donc aucune mesure publiée.',
    anchors: [],
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk 2077',
    genre: 'aventure',
    scene: 'neon',
    accent: '#ffe14a',
    pc: true,
    load: 'L’un des jeux qui demandent le plus à la carte graphique, surtout avec le ray tracing.',
    size: official(70, 'Steam', steam(1091500)),
    inFpsList: true,
    anchors: [
      ...rows(
        [
          ['gpu-5070ti', '1080p', 'ultra', 199], ['gpu-5070ti', '1440p', 'ultra', 129.8], ['gpu-5070ti', '4k', 'ultra', 57.3],
          ['gpu-5070-pny', '1080p', 'ultra', 170.3], ['gpu-5070-pny', '1440p', 'ultra', 111.8],
          ['gpu-9070xt', '1080p', 'ultra', 197.9], ['gpu-9070xt', '1440p', 'ultra', 134.6], ['gpu-9070xt', '4k', 'ultra', 63.6],
          ['gpu-5060ti-16', '1080p', 'ultra', 128], ['gpu-5060ti-16', '1440p', 'ultra', 80.9], ['gpu-5060ti-16', '4k', 'ultra', 34.7],
          ['gpu-5060-ventus', '1080p', 'ultra', 108.4], ['gpu-5060-ventus', '1440p', 'ultra', 68.2], ['gpu-5060-ventus', '4k', 'ultra', 28.4],
          ['gpu-5060-ventus', '1080p', 'eleve', 123.3], ['gpu-5060-ventus', '1080p', 'moyen', 147.2], ['gpu-5060-ventus', '1080p', 'bas', 185.9],
          ['gpu-4060', '1080p', 'ultra', 77.1], ['gpu-4060', '1440p', 'ultra', 43.1], ['gpu-4060', '4k', 'ultra', 18.4],
          ['gpu-3060', '1080p', 'ultra', 71.7], ['gpu-3060', '1440p', 'ultra', 42.6], ['gpu-3060', '4k', 'ultra', 18.1],
          ['gpu-5090', '1440p', 'ultra', 205], ['gpu-5090', '4k', 'ultra', 108.6],
          ['gpu-5080-palit', '1440p', 'ultra', 153.8], ['gpu-5080-palit', '4k', 'ultra', 71.5],
        ],
        'Ryzen 7 9800X3D',
        NB_5060,
        'Préréglage Ultra, sans DLSS ni FSR. Ray tracing non précisé par le testeur.',
      ),
      ...rows(
        [['gpu-5060ti-8', '1080p', 'bas', 208], ['gpu-5060ti-8', '1080p', 'moyen', 168.6], ['gpu-5060ti-8', '1080p', 'eleve', 141.7], ['gpu-5060ti-8', '1080p', 'ultra', 128]],
        'Ryzen 7 9800X3D',
        NB_5060TI,
        'Version 8 Go.',
      ),
    ],
  },
  {
    id: 'eldenring',
    name: 'Elden Ring',
    genre: 'aventure',
    scene: 'ruins',
    accent: '#f0c14b',
    pc: true,
    load: 'Plafonné à 60 images par seconde par le jeu lui-même, même sur un très gros PC.',
    size: official(60, 'Steam', steam(1245620)),
    inFpsList: true,
    caveat: 'Mesures prises surtout en 2022, sur des cartes d’entrée et de milieu de gamme. Le jeu plafonne à 60 images par seconde.',
    fpsCap: 60,
    anchors: table(
      NB6,
      [
        // Les cases à 58 et plus touchent le plafond de 60 du jeu : elles ne disent rien de la carte.
        ['gpu-3070', [null, 59.3, 58.8, 58.6, 58.5, 57.1], { cpuBound: [1, 2, 3, 4] }],
        ['gpu-6700xt', [60, 60, 60, 60, 60, 50.5], { cpuBound: [0, 1, 2, 3, 4] }],
        ['gpu-3060ti', [59.9, 59.4, 59.9, 59.9, 59.9, 49.5], { cpuBound: [0, 1, 2, 3, 4] }],
        ['gpu-3060', [60, 60, 60, 59.9, 56.8, 35.2], { cpuBound: [0, 1, 2, 3] }],
        ['gpu-6600', [60, 60, 60, 59.9, 58.2, 34], { cpuBound: [0, 1, 2, 3, 4] }],
        ['gpu-3050', [60, 60, 60, 60, 51.6, 31.1], { cpuBound: [0, 1, 2, 3], proxy: 'RTX 3050 8 Go' }],
        ['gpu-1660s', [59.9, 59.9, 59.8, 57.1, 47, 27.7], { cpuBound: [0, 1, 2] }],
      ],
      NB_BENCH,
      NB_ELDEN,
      'Préréglages Low, Medium, High et Maximum (traduit en Ultra). Le jeu plafonne à 60 images par seconde.',
    ),
  },
  {
    id: 'rdr2',
    name: 'Red Dead Redemption 2',
    genre: 'aventure',
    scene: 'western',
    accent: '#d9803a',
    pc: true,
    load: 'Très lourd en réglages élevés, surtout en 4K : un grand paysage à calculer.',
    size: official(150, 'Steam', steam(1174180)),
    inFpsList: true,
    caveat: 'Mesures prises depuis 2019, surtout sur des cartes anciennes ; le jeu a été mis à jour depuis.',
    anchors: table(
      [null, ['1080p', 'moyen'], ['1080p', 'eleve'], ['1080p', 'ultra'], ['1440p', 'ultra'], ['4k', 'ultra']],
      [
        ['gpu-5090', [null, null, null, null, null, 142.05]],
        ['gpu-3080', [159.55, 151.75, 138.45, 99.5, 83.7, 56.2]],
        // 197 en moyen, comme la RX 6900 XT plus forte (196) : le processeur du banc bloque.
        ['gpu-6800xt', [203, 197, 156, 102, 82.7, 52.9], { cpuBound: [1] }],
        ['gpu-3070', [168, 156, 118, 77.9, 63.4, 42.6]],
        ['gpu-3060ti', [170, 154, 108, 69.9, 57.3, 37.5]],
        ['gpu-1660s', [136, 77, 53.6, 33.2, 26.7, null]],
      ],
      NB_BENCH,
      NB_RDR2,
      'Réglages Medium, High et Maximum (traduit en Ultra).',
    ),
  },
  // Pour la jauge de stockage seulement : pas de mesures de FPS dans ce catalogue.
  { id: 'bg3', name: 'Baldur’s Gate 3', genre: 'aventure', scene: 'ruins', accent: '#c9a45c', pc: true, load: '', size: official(150, 'Steam', steam(1086940)), anchors: [] },
  { id: 'starfield', name: 'Starfield', genre: 'aventure', scene: 'ruins', accent: '#6ab0ff', pc: true, load: '', size: official(125, 'Steam', steam(1716740)), anchors: [] },
  { id: 'hogwarts', name: 'Hogwarts Legacy', genre: 'aventure', scene: 'ruins', accent: '#c9a45c', pc: true, load: '', size: official(85, 'Steam', steam(990080)), anchors: [] },
  {
    id: 'rocketleague',
    name: 'Rocket League',
    genre: 'esport',
    scene: 'arena',
    accent: '#3aa0ff',
    pc: true,
    load: 'Léger : le jeu plafonne à 250 images par seconde, la plupart des cartes y arrivent.',
    size: official(20, 'Steam', steam(252950)),
    inFpsList: true,
    caveat: 'Deux cartes anciennes mesurées (moyennes de la base Notebookcheck), mais le plafond de 250 images par seconde du jeu est connu.',
    reach: 12,
    fpsCap: 250,
    quality: { ultra: 1, eleve: 1.0, moyen: 1.15, bas: 1.3 },
    anchors: table(
      [null, ['1080p', 'moyen'], ['1080p', 'eleve'], ['1440p', 'eleve'], ['4k', 'eleve']],
      [
        // 249 et 232 en moyen touchent le plafond de 250 du jeu.
        ['gpu-1660s', [250, 249, 217, 162, 101], { cpuBound: [1] }],
        ['gpu-rx580', [249.9, 232.2, 172.6, null, 72.6], { cpuBound: [1] }],
      ],
      NB_BENCH,
      NB_RL,
      'Réglages Quality Medium (Moyen) et High Quality (Élevé), anticrénelage FXAA.',
    ),
  },
  { id: 'lol', name: 'League of Legends', genre: 'esport', scene: 'map', accent: '#c9a45c', pc: true, load: '', size: official(16, 'Riot (espace libre demandé)', 'https://support.riotgames.com/en-us/league-of-legends/performance/minimum-and-recommended-system-requirements-league-of-legends'), anchors: [] },
]

const BY_ID = new Map(GAMES.map((g) => [g.id, g]))

// Textes des jeux dans la langue de l'interface ; noms et sources restent tels que publiés.
for (const g of GAMES) localizeFields(g, GAME_EN[g.id])

export const findGame = (id: string): Game | undefined => BY_ID.get(id)

export function game(id: string): Game {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Jeu inconnu : ${id}`)
  return found
}

/** Les jeux dont on peut estimer les images par seconde : ceux qui ont au moins une mesure publiée. */
export const playable = () => GAMES.filter((g) => g.pc && g.anchors.length > 0)

/** Les jeux qu'on peut poser sur un disque. */
export const installable = () => GAMES.filter((g) => g.pc && g.size)
