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
  /** Ce que donne un processeur de référence quand la carte ne limite plus (jeux d'esport). */
  cpuCap?: { fps: number; cpu: string; source?: Source }
}

const NB_5060: Source = { name: 'Notebookcheck, test de la RTX 5060 (banc Ryzen 7 9800X3D)', url: 'https://www.notebookcheck.net/Asus-Prime-GeForce-RTX-5060-OC-review-Strong-price-performance-GPU-for-1080p-gaming.1039116.0.html', date: '18/06/2025' }
const NB_5060TI: Source = { name: 'Notebookcheck, test de la RTX 5060 Ti (banc Ryzen 7 9800X3D)', url: 'https://www.notebookcheck.net/PNY-GeForce-RTX-5060-Ti-OC-review-A-recommendation-for-Full-HD-not-always-for-WQHD.1320011.0.html', date: '2026' }
const NB_CS2: Source = { name: 'Notebookcheck, base de mesures Counter-Strike 2', url: 'https://www.notebookcheck.net/Counter-Strike-2-in-review-laptop-and-desktop-benchmarks.767018.0.html', date: '11/11/2023, base mise à jour le 05/10/2026' }
const TS_5070: Source = { name: 'TechSpot, RTX 5070 contre RX 9070', url: 'https://www.techspot.com/review/3168-geforce-rtx-5070-vs-radeon-rx-9070-xt/', date: '2026' }
const TS_9800: Source = { name: 'TechSpot, Ryzen 7 9800X3D en 4K', url: 'https://www.techspot.com/article/2918-amd-9800x3d-4k-gaming-cpu-test/', date: '11/2024' }
const NB_ELDEN: Source = { name: 'Notebookcheck, base de mesures Elden Ring', url: 'https://www.notebookcheck.net/Elden-Ring-in-test-Notebook-and-desktop-benchmarks.609325.0.html', date: '21/03/2022' }
const NB_RDR2: Source = { name: 'Notebookcheck, base de mesures Red Dead Redemption 2', url: 'https://www.notebookcheck.net/Red-Dead-Redemption-2-Notebook-and-PC-Benchmarks.446993.0.html', date: '09/12/2019' }

type Row = [gpu: string, res: Resolution, quality: Quality, fps: number]
/** Mesures d'une même page, sur un même banc : plus sûr que de mélanger des sources. */
const rows = (list: Row[], cpu: string, source: Source, note?: string): Anchor[] => list.map(([gpu, res, quality, fps]) => ({ gpu, res, quality, fps, cpu, source, ...(note ? { note } : {}) }))

const CB_FORTNITE: Source = { name: 'ComputerBase, benchmark Fortnite (banc Ryzen 9 7950X3D)', url: 'https://www.computerbase.de/2024-04/fortnite-benchmark-test-2024/', date: '19/04/2024' }
const NB_VALORANT: Source = { name: 'Notebookcheck, base de mesures Valorant', url: 'https://www.notebookcheck.net/Valorant-laptop-and-desktop-benchmarks.492863.0.html', date: '14/09/2020, base mise à jour le 05/10/2026' }
const CB_APEX: Source = { name: 'ComputerBase, benchmark Apex Legends', url: 'https://www.computerbase.de/2020-02/apex-legends-benchmark-test/', date: '02/2020' }
const NB_RL: Source = { name: 'Notebookcheck, base de mesures Rocket League', url: 'https://www.notebookcheck.net/Rocket-League-Notebook-and-Desktop-Benchmarks.226604.0.html', date: '18/02/2026' }
const TS_WZ2: Source = { name: 'TechSpot, benchmark Warzone 2.0', url: 'https://www.techspot.com/article/2579-cod-warzone-2-benchmark/', date: '12/2022' }
const TOMS_MC: Source = { name: 'Tom’s Hardware, Minecraft RTX', url: 'https://www.tomshardware.com/news/minecraft-rtx-gpus-benchmarked', date: '2023' }

const steam = (id: number) => `https://store.steampowered.com/api/appdetails?appids=${id}&l=french`
const READ = '25/11/2026'
const official = (gb: number, source: string, url?: string): GameSize => ({ gb, basis: 'officiel', source: `${source}, lu le ${READ}`, ...(url ? { url } : {}) })

export const GAMES: Game[] = [
  {
    id: 'minecraft',
    inFpsList: true,
    caveat: 'Une seule mesure, avec ray tracing (Bedrock, 2023, RTX 4090 assimilée à une RTX 5080). Sans ray tracing, le jeu est surtout limité par le processeur : estimation très large.',
    reach: 6,
    quality: { ultra: 1, eleve: 2.4, moyen: 3, bas: 3.6 },
    cpuCap: { fps: 600, cpu: 'cpu-9800x3d' },
    name: 'Minecraft',
    genre: 'bac-a-sable',
    scene: 'voxel',
    accent: '#5fae3d',
    pc: true,
    load: 'Léger en réglages normaux : le processeur compte surtout avec des mods et de grandes distances.',
    size: { gb: 1, basis: 'approx', source: 'minimum indiqué par minecraft.net (sans les mondes ni les mods), non relu', url: 'https://www.minecraft.net/article/minecraft-java-edition-system-requirements' },
    anchors: rows([['gpu-5080-palit', '1440p', 'ultra', 102]], 'non indiqué', TOMS_MC, 'Minecraft RTX (Bedrock) en ray tracing, sans DLSS. RTX 4090 dans l’article, assimilée à une RTX 5080. Résolution non indiquée : 1440p supposé. Ultra veut dire ray tracing.'),
  },
  {
    id: 'fortnite',
    inFpsList: true,
    caveat: 'Mesures de 2024 avec upscaling (DLSS ou TSR) et Lumen. Les réglages bas et ultra sont déduits, le plafond du processeur est posé par Établi.',
    quality: { ultra: 1, eleve: 1.25, moyen: 3.4, bas: 4.2 },
    cpuCap: { fps: 420, cpu: 'cpu-9800x3d' },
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
    cpuCap: { fps: 626, cpu: 'cpu-9800x3d', source: TS_9800 },
    anchors: [
      ...rows(
        [
          ['gpu-6600', '1080p', 'bas', 345], ['gpu-6600', '1080p', 'moyen', 303], ['gpu-6600', '1080p', 'eleve', 168.2], ['gpu-6600', '1080p', 'ultra', 123.1], ['gpu-6600', '1440p', 'ultra', 84.9], ['gpu-6600', '4k', 'ultra', 39.6],
          ['gpu-1660s', '1080p', 'bas', 285], ['gpu-1660s', '1080p', 'moyen', 243], ['gpu-1660s', '1080p', 'eleve', 136.1], ['gpu-1660s', '1080p', 'ultra', 102.5], ['gpu-1660s', '1440p', 'ultra', 67.2], ['gpu-1660s', '4k', 'ultra', 32.8],
        ],
        'variable (moyenne de la base)',
        NB_CS2,
        'Moyennes de plusieurs bancs d’essai. Very High traduit en Ultra.',
      ),
      ...rows([['gpu-5070-pny', '4k', 'ultra', 158]], 'non précisé', TS_5070, 'Extrait de l’article : réglage Very High, 4K.'),
    ],
  },
  {
    id: 'valorant',
    inFpsList: true,
    caveat: 'Une seule carte mesurée, en 2020, avant le passage à Unreal Engine 5. Le plafond du processeur est posé par Établi.',
    reach: 12,
    quality: { ultra: 1, eleve: 1.12, moyen: 1.25, bas: 1.4 },
    cpuCap: { fps: 560, cpu: 'cpu-9800x3d' },
    name: 'Valorant',
    genre: 'esport',
    scene: 'arena',
    accent: '#ff4655',
    pc: true,
    load: 'Très léger : même un petit PC dépasse largement 144 images par seconde.',
    size: { gb: 25, basis: 'approx', source: 'ordre de grandeur de la presse (Dot Esports : 24,6 Go), absent de la page Riot', url: 'https://dotesports.com/valorant/news/valorant-file-size-how-big-is-it-system-requirements-and-more' },
    anchors: rows(
      [['gpu-1660s', '1080p', 'moyen', 320.7], ['gpu-1660s', '1080p', 'eleve', 289.8], ['gpu-1660s', '1440p', 'eleve', 262.4], ['gpu-1660s', '4k', 'eleve', 131.9]],
      'Ryzen 9 3900X',
      NB_VALORANT,
      'Moyen et Élevé de Notebookcheck.',
    ),
  },
  {
    id: 'apex',
    inFpsList: true,
    caveat: 'Une seule carte mesurée, en 2020. Le plafond du processeur est posé par Établi.',
    reach: 8,
    quality: { ultra: 1, eleve: 1.15, moyen: 1.35, bas: 1.6 },
    cpuCap: { fps: 330, cpu: 'cpu-9800x3d' },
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
    caveat: 'Une seule mesure exploitable (Warzone 2.0, 2022, sur une RTX 4090 que nous assimilons à une RTX 5080). Estimation large.',
    reach: 4,
    cpuCap: { fps: 242, cpu: 'cpu-9800x3d', source: TS_WZ2 },
    anchors: rows([['gpu-5080-palit', '4k', 'ultra', 145]], 'Core i9-13900K (probable)', TS_WZ2, 'RTX 4090 dans l’article, assimilée à une RTX 5080 du catalogue. Moyenne 145, 1 % bas environ 78.'),
  },
  {
    id: 'cod',
    name: 'Call of Duty : Black Ops 6',
    genre: 'esport',
    scene: 'map',
    accent: '#7dd46a',
    pc: true,
    load: 'Très gourmand en mémoire graphique et en processeur. Mesures faites sur Black Ops 6, pas sur Warzone, qui pèse un peu plus.',
    size: official(115, 'Steam (Call of Duty)', steam(1938090)),
    inFpsList: true,
    anchors: [
      ...rows(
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
    ],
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
    caveat: 'Une seule carte mesurée (RTX 5060, banc récent) : estimation plus large pour les autres cartes.',
    cpuCap: { fps: 188, cpu: 'cpu-9800x3d', source: NB_5060 },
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
    cpuCap: { fps: 230, cpu: 'cpu-9800x3d', source: NB_5060 },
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
    caveat: 'Mesures de 2022 sur trois cartes d’entrée de gamme. Le jeu plafonne à 60 images par seconde.',
    fpsCap: 60,
    anchors: [
      ...rows(
        [
          ['gpu-3060', '1440p', 'ultra', 56.8], ['gpu-3060', '4k', 'ultra', 35.2],
          ['gpu-6600', '1440p', 'ultra', 58.2], ['gpu-6600', '4k', 'ultra', 34],
          ['gpu-1660s', '1080p', 'ultra', 57.1], ['gpu-1660s', '1440p', 'ultra', 47], ['gpu-1660s', '4k', 'ultra', 27],
        ],
        'variable (moyenne de la base)',
        NB_ELDEN,
        'Mesures de 2022 sur la version de l’époque. Le jeu plafonne à 60 images par seconde.',
      ),
    ],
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
    caveat: 'Mesures de 2019 sur une seule carte : estimation large, et pas de chiffre pour les cartes très au-dessus.',
    anchors: rows(
      [['gpu-1660s', '1080p', 'moyen', 77], ['gpu-1660s', '1080p', 'eleve', 53.6], ['gpu-1660s', '1080p', 'ultra', 33.2], ['gpu-1660s', '1440p', 'ultra', 26.7]],
      'variable (moyenne de la base)',
      NB_RDR2,
      'Mesures de 2019 : le jeu a reçu des mises à jour depuis. Maximum traduit en Ultra.',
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
    caveat: 'Une seule carte mesurée (moyenne de la base Notebookcheck), mais le plafond de 250 images par seconde du jeu est connu.',
    reach: 12,
    fpsCap: 250,
    quality: { ultra: 1, eleve: 1.0, moyen: 1.15, bas: 1.3 },
    anchors: rows(
      [['gpu-1660s', '1080p', 'moyen', 249], ['gpu-1660s', '1080p', 'eleve', 217], ['gpu-1660s', '1440p', 'eleve', 162], ['gpu-1660s', '4k', 'eleve', 101]],
      'variable (moyenne de la base)',
      NB_RL,
      'Les valeurs proches de 250 sont le plafond du jeu, pas la limite de la carte.',
    ),
  },
  { id: 'lol', name: 'League of Legends', genre: 'esport', scene: 'map', accent: '#c9a45c', pc: true, load: '', size: official(16, 'Riot (espace libre demandé)', 'https://support.riotgames.com/en-us/league-of-legends/performance/minimum-and-recommended-system-requirements-league-of-legends'), anchors: [] },
]

const BY_ID = new Map(GAMES.map((g) => [g.id, g]))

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
