import type { Board, Case, Cooler, Cpu, Gpu, Kind, Look, Offers, Part, PartOf, Psu, Ram, Ssd } from './model'

/**
 * Prix neufs : plus bas prix relevé le 25/11/2026 sur un comparateur français, tous marchands.
 * Occasion : ordre de grandeur des annonces quand il est écrit, sinon part du prix neuf habituellement demandée, arrondie à 5 €.
 * Un processeur ou une carte graphique récents n'ont pas ce calcul : sans prix écrit, pas d'offre d'occasion.
 * AliExpress : ordre de grandeur des fiches vues le même jour.
 */
const USED: Record<Kind, number> = { cpu: 0.68, cooler: 0.55, board: 0.6, ram: 0.75, gpu: 0.78, ssd: 0.68, psu: 0.55, case: 0.5 }
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5)

interface Price {
  neuf?: number
  /** Prix neuf sans relevé daté : annoncé comme estimé. */
  neufEstime?: number
  ali?: number
  occasion?: number
  /** Modèle récent : son prix d'occasion ne se déduit pas du neuf. */
  recent?: boolean
}

/** Ryzen 9000 et 7500X3D, Core Ultra ; puces RTX 50, RX 9000 et Arc B. */
export const RECENT_CPU = /\b9\d{3}|7500X3D|Core Ultra/
export const RECENT_GPU = /RTX 50|RX 90|Arc B/

function offers(kind: Kind, p: Price): Offers {
  const out: Offers = {}
  if (p.neuf !== undefined) out.amazon = { price: p.neuf, basis: 'releve' }
  if (p.neufEstime !== undefined) out.amazon = { price: p.neufEstime, basis: 'estime' }
  if (p.ali !== undefined) out.aliexpress = { price: p.ali, basis: 'estime' }
  // Une pièce vendue seulement sur AliExpress se trouve rarement d'occasion en France.
  const base = p.neuf ?? p.neufEstime
  const used = p.occasion ?? (base === undefined || p.recent ? undefined : round5(base * USED[kind]))
  if (used !== undefined) out.leboncoin = { price: used, basis: 'estime' }
  return out
}

type Extra = { look?: Look; rgb?: boolean; query?: string; why: string }
const base = (kind: Kind, id: string, brand: string, name: string, price: Price, x: Extra) => ({
  id,
  brand,
  name,
  look: x.look ?? ('noir' as Look),
  rgb: x.rgb ?? false,
  query: x.query ?? `${brand} ${name}`,
  why: x.why,
  offers: offers(kind, price),
})

const cpu = (
  id: string,
  vendor: 'amd' | 'intel',
  name: string,
  socket: Cpu['socket'],
  [watts, cores, game, work]: [number, number, number, number],
  price: Price,
  x: Extra & { igpu?: boolean; boxedCooler?: boolean },
): Cpu => ({
  kind: 'cpu',
  ...base('cpu', id, vendor === 'amd' ? 'AMD' : 'Intel', name, { ...price, recent: RECENT_CPU.test(name) }, { look: 'neutre', ...x }),
  vendor,
  socket,
  watts,
  cores,
  game,
  work,
  igpu: x.igpu ?? false,
  boxedCooler: x.boxedCooler ?? false,
})

// Relevés du 26/11/2026 : prix Amazon.fr notés par Pause Hardware (offres Black Friday) quand il y en a,
// sinon plus bas prix du classement LaBonneConfig (relevé de 22 h, marchand non précisé).
const CPUS: Cpu[] = [
  cpu('cpu-3600', 'amd', 'Ryzen 5 3600', 'AM4', [65, 6, 48, 34], { occasion: 70, ali: 60 }, { why: 'Le plus petit prix pour jouer, surtout en occasion.' }),
  cpu('cpu-4500', 'amd', 'Ryzen 5 4500', 'AM4', [65, 6, 45, 35], { neuf: 70 }, { boxedCooler: true, why: 'Vendu avec son refroidisseur, pour démarrer.' }),
  cpu('cpu-5500', 'amd', 'Ryzen 5 5500', 'AM4', [65, 6, 56, 42], { neuf: 94.99, ali: 78 }, { boxedCooler: true, why: 'Six cœurs et un refroidisseur fourni : le bon départ.' }),
  cpu('cpu-5600', 'amd', 'Ryzen 5 5600', 'AM4', [65, 6, 64, 46], { neuf: 123.72, ali: 110, occasion: 100 }, { boxedCooler: true, why: 'Rapide en jeu, avec une mémoire moins chère.' }),
  cpu('cpu-5700x', 'amd', 'Ryzen 7 5700X', 'AM4', [65, 8, 68, 62], { neuf: 142.57, ali: 140 }, { why: 'Huit cœurs sur la plateforme économique.' }),
  // Vendu en boîte avec un Wraith Stealth (guide AMD des Ryzen 8000F).
  cpu('cpu-8400f', 'amd', 'Ryzen 5 8400F', 'AM5', [65, 6, 64, 52], { neuf: 104.71, ali: 112 }, { boxedCooler: true, why: 'Le ticket d’entrée de la plateforme récente, refroidisseur fourni.' }),
  // 8600G : puce Radeon 760M, Wraith Stealth en boîte.
  cpu('cpu-8600g', 'amd', 'Ryzen 5 8600G', 'AM5', [65, 6, 66, 54], { neuf: 176.81 }, { igpu: true, boxedCooler: true, why: 'Affiche l’image sans carte graphique, et joue un peu.' }),
  // 7600 en boîte : 185,91 € sur Amazon.fr le 14/11/2026 (comparateur-gamer.fr). Wraith Stealth fourni.
  cpu('cpu-7600', 'amd', 'Ryzen 5 7600', 'AM5', [65, 6, 76, 58], { neuf: 185.91 }, { igpu: true, boxedCooler: true, why: 'Six cœurs rapides et un refroidisseur dans la boîte.' }),
  cpu('cpu-7500f', 'amd', 'Ryzen 5 7500F', 'AM5', [65, 6, 74, 56], { neuf: 123, ali: 125 }, { why: 'Très bon en jeu, souvent bradé sans boîte.' }),
  cpu('cpu-9600x', 'amd', 'Ryzen 5 9600X', 'AM5', [65, 6, 82, 62], { neuf: 149, ali: 152 }, { igpu: true, why: 'Le meilleur rapport puissance et prix du moment.' }),
  // Puce graphique Radeon 2 cœurs, selon la fiche produit AMD.
  cpu('cpu-7500x3d', 'amd', 'Ryzen 5 7500X3D', 'AM5', [65, 6, 88, 56], { neuf: 234 }, { igpu: true, why: 'Sa grosse mémoire interne aide beaucoup les jeux.' }),
  cpu('cpu-9700x', 'amd', 'Ryzen 7 9700X', 'AM5', [65, 8, 85, 82], { neuf: 244.99 }, { igpu: true, why: 'Polyvalent : jeux, stream et montage.' }),
  cpu('cpu-7800x3d', 'amd', 'Ryzen 7 7800X3D', 'AM5', [120, 8, 95, 70], { neuf: 283.99, ali: 270 }, { igpu: true, why: 'Une référence en jeu, sobre et facile à refroidir.' }),
  cpu('cpu-9800x3d', 'amd', 'Ryzen 7 9800X3D', 'AM5', [120, 8, 100, 84], { neuf: 359 }, { igpu: true, why: 'Ce qui se fait de mieux pour jouer, ou presque.' }),
  cpu('cpu-9850x3d', 'amd', 'Ryzen 7 9850X3D', 'AM5', [120, 8, 102, 85], { neuf: 394.99 }, { igpu: true, why: 'Le plus rapide en jeu de ce catalogue.' }),
  cpu('cpu-9900x', 'amd', 'Ryzen 9 9900X', 'AM5', [120, 12, 84, 100], { neuf: 339 }, { igpu: true, why: 'Douze cœurs pour le montage et le rendu.' }),
  cpu('cpu-7700x', 'amd', 'Ryzen 7 7700X', 'AM5', [105, 8, 80, 76], { neuf: 224.6 }, { igpu: true, why: 'Huit cœurs pour jouer et monter des vidéos.' }),
  cpu('cpu-5800x', 'amd', 'Ryzen 7 5800X', 'AM4', [105, 8, 70, 64], { neuf: 189.9 }, { why: 'Le haut de la plateforme AM4, pour garder sa carte mère.' }),
  cpu('cpu-7900x', 'amd', 'Ryzen 9 7900X', 'AM5', [170, 12, 82, 96], { neuf: 299 }, { igpu: true, why: 'Douze cœurs, très à l’aise en rendu.' }),
  cpu('cpu-9900x3d', 'amd', 'Ryzen 9 9900X3D', 'AM5', [120, 12, 98, 102], { neuf: 479 }, { igpu: true, why: 'Douze cœurs et la grosse mémoire interne des jeux.' }),
  cpu('cpu-9950x', 'amd', 'Ryzen 9 9950X', 'AM5', [170, 16, 86, 128], { neuf: 509 }, { igpu: true, why: 'Seize cœurs : une station de travail.' }),
  cpu('cpu-9950x3d', 'amd', 'Ryzen 9 9950X3D', 'AM5', [170, 16, 101, 130], { neuf: 589.99 }, { igpu: true, why: 'Le haut du panier, en jeu comme au travail.' }),
  // Cache 3D sur les deux puces, 200 W (fiche AMD). En jeu : 211,3 contre 209,6 images/s pour le 9950X3D (Tom's Hardware) ;
  // en calcul : environ 4 % de plus (Pause Hardware). 789 € au classement LaBonneConfig du 26/11/2026.
  cpu('cpu-9950x3d2', 'amd', 'Ryzen 9 9950X3D2', 'AM5', [200, 16, 102, 135], { neuf: 789 }, { igpu: true, why: 'Seize cœurs et le cache 3D partout : pour qui joue et crée beaucoup.' }),
  // 5600G : 159,95 € chez LDLC, relevé non daté. Même puce que le 5500, avec sa partie graphique et un Wraith Stealth.
  cpu('cpu-5600g', 'amd', 'Ryzen 5 5600G', 'AM4', [65, 6, 58, 44], { neufEstime: 160 }, { igpu: true, boxedCooler: true, why: 'Affiche l’image sans carte graphique, sur la plateforme économique.' }),
  cpu('cpu-12100', 'intel', 'Core i3-12100', 'LGA1700', [60, 4, 52, 36], { neuf: 98.93, occasion: 70 }, { igpu: true, boxedCooler: true, why: 'Affiche l’image sans carte graphique : idéal bureautique.' }),
  cpu('cpu-14100f', 'intel', 'Core i3-14100F', 'LGA1700', [58, 4, 58, 40], { neuf: 99.99 }, { boxedCooler: true, why: 'Petit prix Intel, refroidisseur fourni.' }),
  cpu('cpu-12400f', 'intel', 'Core i5-12400F', 'LGA1700', [65, 6, 62, 50], { neuf: 137.86, ali: 105, occasion: 85 }, { boxedCooler: true, why: 'Une valeur sûre, très répandue en occasion.' }),
  cpu('cpu-14400f', 'intel', 'Core i5-14400F', 'LGA1700', [65, 10, 70, 62], { neuf: 158.05 }, { boxedCooler: true, why: 'Dix cœurs Intel et un refroidisseur fourni.' }),
  cpu('cpu-14600kf', 'intel', 'Core i5-14600KF', 'LGA1700', [125, 14, 80, 84], { neuf: 207.96 }, { why: 'Solide en jeu et en montage, il lui faut un bon refroidisseur.' }),
  cpu('cpu-245k', 'intel', 'Core Ultra 5 245K', 'LGA1851', [125, 14, 76, 86], { neuf: 169.99 }, { igpu: true, why: 'La plateforme Intel récente, sobre et à l’aise en montage.' }),
  // Arrow Lake Refresh, sorti le 26/03/2026.
  // Jeu : au niveau du 9600X (TechPowerUp, Tom's Hardware). Calcul : +25 % sur le 245K en Cinebench 2024 (Tom's Hardware).
  cpu('cpu-250kp', 'intel', 'Core Ultra 5 250K Plus', 'LGA1851', [125, 18, 82, 107], { neuf: 212.92 }, { igpu: true, why: 'Dix-huit cœurs pour le prix d’un six cœurs : très fort en montage.' }),
  // Jeu : 20 % sous le 9800X3D (Hardware Unboxed, 14 jeux). Calcul : à peu près celui du 285K (Dropreference).
  cpu('cpu-270kp', 'intel', 'Core Ultra 7 270K Plus', 'LGA1851', [125, 24, 83, 124], { neuf: 279.9 }, { igpu: true, why: 'Presque un Core Ultra 9 en calcul, pour bien moins cher.' }),
  // Même puce que le 250K Plus, sans partie graphique : 159,90 € sur Amazon.fr le 26/11/2026 (Pause Hardware).
  cpu('cpu-250kfp', 'intel', 'Core Ultra 5 250KF Plus', 'LGA1851', [125, 18, 82, 107], { neuf: 159.9 }, { why: 'Dix-huit cœurs à prix de six cœurs, sans puce graphique.' }),
  // 20 cœurs (8 performants, 12 efficaces), 125 W (fiche Intel). Indices estimés entre le 245K et le 285K.
  cpu('cpu-265k', 'intel', 'Core Ultra 7 265K', 'LGA1851', [125, 20, 82, 112], { neuf: 269 }, { igpu: true, why: 'Vingt cœurs Intel pour monter et jouer, bien moins cher que le Core Ultra 9.' }),
  cpu('cpu-285k', 'intel', 'Core Ultra 9 285K', 'LGA1851', [160, 24, 85, 126], { neuf: 524.99 }, { igpu: true, why: 'Le plus puissant d’Intel pour la création.' }),
]

/**
 * Génération de chaque puce, lue le 27/11/2026 : fiches Nvidia, AMD et Intel, tests Tom's Hardware (RTX 5050, GB207 Blackwell),
 * KitGuru et StorageReview (RX 9070 GRE, Navi 48 RDNA 4), TechPowerUp et HotHardware (Arc B570 et B580, Xe2 Battlemage).
 * Une puce absente d'ici n'affiche pas de génération plutôt qu'une supposée.
 */
const ARCH: Record<string, string> = {
  'RX 580': 'Polaris',
  'GTX 1660 Super': 'Turing',
  'RTX 3050': 'Ampere',
  'RTX 3060': 'Ampere',
  'RTX 3060 Ti': 'Ampere',
  'RTX 3070': 'Ampere',
  'RTX 3080': 'Ampere',
  'RTX 3090': 'Ampere',
  'RX 6600': 'RDNA 2',
  'RX 6700 XT': 'RDNA 2',
  'RX 6800 XT': 'RDNA 2',
  'RX 7800 XT': 'RDNA 3',
  'RX 7900 XTX': 'RDNA 3',
  'RTX 4060': 'Ada Lovelace',
  'RTX 4070': 'Ada Lovelace',
  'RTX 4070 Super': 'Ada Lovelace',
  'RTX 5050': 'Blackwell',
  'RTX 5060': 'Blackwell',
  'RTX 5060 Ti': 'Blackwell',
  'RTX 5070': 'Blackwell',
  'RTX 5070 Ti': 'Blackwell',
  'RTX 5080': 'Blackwell',
  'RTX 5090': 'Blackwell',
  'Arc B570': 'Battlemage',
  'Arc B580': 'Battlemage',
  'RX 9060 XT': 'RDNA 4',
  'RX 9070 GRE': 'RDNA 4',
  'RX 9070': 'RDNA 4',
  'RX 9070 XT': 'RDNA 4',
}

const gpu = (
  id: string,
  vendor: Gpu['vendor'],
  brand: string,
  chip: string,
  model: string,
  [game, work, vram, watts, length, fans]: [number, number, number, number, number, 0 | 2 | 3],
  price: Price,
  x: Extra,
): Gpu => ({
  kind: 'gpu',
  ...base('gpu', id, brand, `${chip} ${model}`.trim(), { ...price, recent: RECENT_GPU.test(chip) }, { query: `${chip} ${vram} Go`, ...x }),
  vendor,
  chip,
  game,
  work,
  vram,
  watts,
  length,
  fans,
  ...(ARCH[chip] ? { arch: ARCH[chip] } : {}),
})

const GPUS: Gpu[] = [
  {
    kind: 'gpu',
    id: 'gpu-none',
    brand: 'Intégrée',
    name: 'Puce graphique du processeur',
    look: 'neutre',
    rgb: false,
    query: 'puce graphique intégrée',
    why: 'Le processeur affiche l’image lui-même : rien à acheter.',
    offers: { amazon: { price: 0, basis: 'releve' }, leboncoin: { price: 0, basis: 'estime' }, aliexpress: { price: 0, basis: 'estime' } },
    vendor: 'integre',
    chip: 'Intégrée',
    game: 5,
    work: 5,
    vram: 0,
    watts: 0,
    length: 0,
    fans: 0,
  },
  gpu('gpu-rx580', 'amd', 'Sapphire', 'RX 580', '8 Go', [9, 7, 8, 185, 240, 2], { occasion: 80, ali: 95 }, { why: 'Vieille mais jouable en 1080p pour presque rien.' }),
  gpu('gpu-1660s', 'nvidia', 'MSI', 'GTX 1660 Super', '6 Go', [14, 10, 6, 125, 235, 2], { occasion: 125 }, { why: 'Les jeux en ligne en 1080p, sobre et discrète.' }),
  gpu('gpu-3050', 'nvidia', 'MSI', 'RTX 3050', 'Ventus 2X 6 Go', [13, 11, 6, 70, 190, 2], { neuf: 299.99, occasion: 140 }, { why: 'Se contente du courant de la carte mère.' }),
  gpu('gpu-6600', 'amd', 'PowerColor', 'RX 6600', 'Fighter 8 Go', [20, 14, 8, 132, 200, 2], { occasion: 170, ali: 205 }, { why: 'Le classique de l’occasion pour le 1080p.' }),
  gpu('gpu-3060', 'nvidia', 'Gigabyte', 'RTX 3060', 'Eagle 12 Go', [21, 22, 12, 170, 245, 2], { occasion: 250, ali: 265 }, { why: '12 Go de mémoire et le DLSS de Nvidia, en occasion.' }),
  gpu('gpu-3060ti', 'nvidia', 'MSI', 'RTX 3060 Ti', 'Ventus 8 Go', [27, 26, 8, 200, 245, 2], { occasion: 255 }, { why: 'Passe le 1080p au maximum.' }),
  gpu('gpu-6700xt', 'amd', 'Sapphire', 'RX 6700 XT', 'Pulse 12 Go', [28, 20, 12, 230, 260, 2], { occasion: 275 }, { why: '12 Go et du 1440p à prix d’occasion.' }),
  gpu('gpu-4060', 'nvidia', 'Zotac', 'RTX 4060', 'Twin Edge 8 Go', [28, 30, 8, 115, 230, 2], { occasion: 320, ali: 350 }, { why: 'Sobre, récente, génération d’images incluse.' }),
  gpu('gpu-4060-w', 'nvidia', 'Gigabyte', 'RTX 4060', 'Aero OC 8 Go blanche', [28, 30, 8, 115, 281, 3], { occasion: 340 }, { look: 'blanc', query: 'RTX 4060 Aero blanche', why: 'Sobre, récente et blanche, pour un PC clair.' }),
  gpu('gpu-3070', 'nvidia', 'Gigabyte', 'RTX 3070', 'Gaming OC 8 Go', [31, 31, 8, 220, 286, 3], { occasion: 280 }, { why: 'Beaucoup de puissance par euro en occasion.' }),
  gpu('gpu-3070-w', 'nvidia', 'Gigabyte', 'RTX 3070', 'Vision OC 8 Go blanche', [31, 31, 8, 220, 286, 3], { occasion: 310 }, { look: 'blanc', query: 'RTX 3070 Vision blanche', why: 'La version blanche, recherchée, donc un peu plus chère.' }),
  gpu('gpu-3080', 'nvidia', 'MSI', 'RTX 3080', 'Ventus 10 Go', [40, 40, 10, 320, 305, 3], { occasion: 410 }, { why: 'Du 1440p confortable, gourmande en courant.' }),
  gpu('gpu-6800xt', 'amd', 'Sapphire', 'RX 6800 XT', 'Nitro 16 Go', [41, 27, 16, 300, 310, 3], { occasion: 410 }, { why: '16 Go pour voir venir, en occasion.' }),
  gpu('gpu-7800xt', 'amd', 'Sapphire', 'RX 7800 XT', 'Pulse 16 Go', [43, 30, 16, 263, 280, 2], { occasion: 480 }, { why: 'Le 1440p sans compter la mémoire.' }),
  gpu('gpu-4070', 'nvidia', 'MSI', 'RTX 4070', 'Ventus 2X 12 Go', [42, 45, 12, 200, 242, 2], { occasion: 510 }, { why: 'Sobre et très à l’aise en 1440p.' }),
  gpu('gpu-4070s-w', 'nvidia', 'Gigabyte', 'RTX 4070 Super', 'Aero 12 Go blanche', [48, 52, 12, 220, 300, 3], { occasion: 690 }, { look: 'blanc', query: 'RTX 4070 Super Aero blanche', why: 'Puissante et blanche, en seconde main.' }),
  gpu('gpu-5050', 'nvidia', 'Gigabyte', 'RTX 5050', 'Windforce OC 8 Go', [23, 25, 8, 130, 215, 2], { neuf: 459.97, occasion: 300 }, { why: 'La Nvidia récente la moins chère en neuf.' }),
  gpu('gpu-5050-w', 'nvidia', 'Zotac', 'RTX 5050', 'Twin Edge OC White 8 Go', [23, 25, 8, 130, 225, 2], { neuf: 499.99, occasion: 320 }, { look: 'blanc', query: 'RTX 5050 Twin Edge White', why: 'La plus abordable des cartes blanches neuves.' }),
  // B570 : 316 à 340 € en France début octobre 2026 (tech-insider.org), 270 € en juillet (gpuprix.com).
  gpu('gpu-b570', 'intel', 'ASRock', 'Arc B570', 'Challenger OC 10 Go', [26, 23, 10, 150, 250, 2], { neufEstime: 320 }, { why: 'La moins chère des cartes neuves qui jouent bien en 1080p.' }),
  gpu('gpu-b580', 'intel', 'ASRock', 'Arc B580', 'Challenger 12 Go', [29, 26, 12, 190, 250, 2], { neuf: 499.99, occasion: 270 }, { why: '12 Go chez Intel, à l’aise en 1440p léger.' }),
  gpu('gpu-5060-ventus', 'nvidia', 'MSI', 'RTX 5060', 'Ventus 2X OC 8 Go', [32, 33, 8, 145, 235, 2], { neuf: 499.99, occasion: 360 }, { why: 'Le 1080p au maximum, avec les outils Nvidia.' }),
  gpu('gpu-5060-max', 'nvidia', 'Maxsun', 'RTX 5060', 'Terminator W 8 Go blanche', [32, 33, 8, 145, 260, 2], { ali: 475, occasion: 365 }, { look: 'blanc', query: 'Maxsun RTX 5060 Terminator white', why: 'Une RTX 5060 blanche vendue sur AliExpress.' }),
  gpu('gpu-9060-8', 'amd', 'Sapphire', 'RX 9060 XT', 'Pulse 8 Go', [33, 25, 8, 150, 245, 2], { neuf: 539.99, occasion: 360 }, { why: 'Le 1080p à fond, chez AMD.' }),
  gpu('gpu-9060-16', 'amd', 'Gigabyte', 'RX 9060 XT', 'Gaming OC 16 Go', [35, 27, 16, 160, 285, 3], { neuf: 649.99, occasion: 450 }, { why: '16 Go : la plus tranquille pour les années à venir.' }),
  gpu('gpu-9060-16-w', 'amd', 'XFX', 'RX 9060 XT', 'Swift OC 16 Go White', [35, 27, 16, 160, 290, 3], { neuf: 879.99, occasion: 560 }, { look: 'blanc', query: 'RX 9060 XT Swift White 16 Go', why: 'La version blanche à 16 Go.' }),
  gpu('gpu-5060ti-8', 'nvidia', 'Gigabyte', 'RTX 5060 Ti', 'Eagle OC 8 Go', [36, 38, 8, 180, 215, 2], { neuf: 579, occasion: 420 }, { why: 'Le 1080p à fond, et un peu de 1440p.' }),
  gpu('gpu-5060ti-ice', 'nvidia', 'Gigabyte', 'RTX 5060 Ti', 'Eagle OC Ice 8 Go blanche', [36, 38, 8, 180, 215, 2], { neuf: 599.99, occasion: 435 }, { look: 'blanc', query: 'RTX 5060 Ti Eagle OC Ice', why: 'Le bon plan des PC clairs.' }),
  // Relevés Cowcotland du 14/11/2026 (plus bas prix de la puce en France), repris par Pro-Gamer.
  gpu('gpu-5060ti-16', 'nvidia', 'Gigabyte', 'RTX 5060 Ti', 'Eagle OC 16 Go', [38, 42, 16, 180, 215, 2], { neuf: 799.9, occasion: 560 }, { why: '16 Go chez Nvidia, utile pour l’IA.' }),
  gpu('gpu-5070-pny', 'nvidia', 'PNY', 'RTX 5070', 'ARGB OC 12 Go', [50, 54, 12, 250, 305, 3], { neuf: 919.99, occasion: 690 }, { rgb: true, why: 'Le 1440p à fond, lumières comprises.' }),
  gpu('gpu-5070-aero', 'nvidia', 'Gigabyte', 'RTX 5070', 'Aero OC 12 Go blanche', [50, 54, 12, 250, 330, 3], { neuf: 939.99, occasion: 715 }, { look: 'blanc', query: 'RTX 5070 Aero OC', why: 'La plus belle des RTX 5070, en blanc argenté.' }),
  gpu('gpu-9070', 'amd', 'Gigabyte', 'RX 9070', 'Gaming OC 16 Go', [53, 38, 16, 220, 288, 3], { neuf: 819.9, occasion: 640 }, { why: '16 Go et une consommation contenue.' }),
  // 729,99 € sur Amazon.fr le 26/11/2026 (Pause Hardware). 12 Go, 220 W (fiche AMD). Puissance estimée entre RX 7800 XT et RX 9070,
  // longueur reprise de la Prime RX 9070 XT, même refroidisseur.
  gpu('gpu-9070gre', 'amd', 'Asus', 'RX 9070 GRE', 'Prime OC 12 Go', [48, 34, 12, 220, 312, 3], { neuf: 729.99 }, { why: 'Presque une RX 9070, pour une centaine d’euros de moins.' }),
  gpu('gpu-9070xt', 'amd', 'Asus', 'RX 9070 XT', 'Prime OC 16 Go', [60, 42, 16, 304, 312, 3], { neuf: 932.41, occasion: 720 }, { why: 'La plus grosse puissance de jeu avant les cartes hors de prix.' }),
  gpu('gpu-9070xt-ice', 'amd', 'Gigabyte', 'RX 9070 XT', 'Gaming OC Ice 16 Go blanche', [60, 42, 16, 304, 288, 3], { neuf: 1081.99, occasion: 800 }, { look: 'blanc', rgb: true, query: 'RX 9070 XT Gaming OC Ice', why: 'Très puissante, habillée de blanc.' }),
  gpu('gpu-5060ti-16-w', 'nvidia', 'MSI', 'RTX 5060 Ti', 'Gaming Trio OC White 16 Go', [38, 42, 16, 180, 303, 3], { neuf: 909.99 }, { look: 'blanc', query: 'RTX 5060 Ti Gaming Trio White', why: '16 Go, trois ventilateurs et une belle robe blanche.' }),
  gpu('gpu-5070-zotac-w', 'nvidia', 'Zotac', 'RTX 5070', 'Twin Edge OC White 12 Go', [50, 54, 12, 250, 231, 2], { neuf: 1029.99 }, { look: 'blanc', query: 'RTX 5070 Twin Edge White', why: 'Une RTX 5070 blanche et courte, qui tient partout.' }),
  gpu('gpu-9070-xfx-w', 'amd', 'XFX', 'RX 9070', 'Swift White 16 Go', [53, 38, 16, 220, 340, 3], { neuf: 1109.99 }, { look: 'blanc', query: 'RX 9070 Swift White', why: '16 Go en blanc, pour un PC clair et puissant.' }),
  gpu('gpu-9070xt-xfx-w', 'amd', 'XFX', 'RX 9070 XT', 'Swift White 16 Go', [60, 42, 16, 304, 340, 3], { neuf: 1124.98 }, { look: 'blanc', query: 'RX 9070 XT Swift White', why: 'Très puissante, entièrement blanche.' }),
  gpu('gpu-5070ti', 'nvidia', 'MSI', 'RTX 5070 Ti', 'Ventus 3X OC 16 Go', [61, 68, 16, 300, 305, 3], { neuf: 1349.99, occasion: 950 }, { why: '16 Go et tous les outils Nvidia, jusqu’au 4K.' }),
  gpu('gpu-5070ti-aero', 'nvidia', 'Gigabyte', 'RTX 5070 Ti', 'Aero OC 16 Go blanche', [61, 68, 16, 300, 340, 3], { neuf: 1649.99, occasion: 1080 }, { look: 'blanc', query: 'RTX 5070 Ti Aero OC', why: 'Le haut de gamme en blanc.' }),
  // Plus bas prix de la puce au relevé Cowcotland du 21/11/2026 : 1899,90 € la semaine d'avant, moins 170 €.
  gpu('gpu-5080-palit', 'nvidia', 'Palit', 'RTX 5080', 'GamingPro 16 Go', [70, 80, 16, 360, 332, 3], { neuf: 1729.9, occasion: 1350 }, { why: 'Le 4K en réglages élevés.' }),
  gpu('gpu-5080-astral', 'nvidia', 'Asus', 'RTX 5080', 'Astral White 16 Go', [70, 80, 16, 360, 357, 3], { neuf: 2429.99, occasion: 1700 }, { look: 'blanc', rgb: true, query: 'RTX 5080 Astral White', why: 'Une vitrine blanche et très puissante.' }),
  // Occasion seulement : annonces Leboncoin vues entre 740 et 1000 € (3090), 550 et 900 € (7900 XTX), automne 2026.
  gpu('gpu-3090', 'nvidia', 'Nvidia', 'RTX 3090', 'Founders Edition 24 Go', [45, 46, 24, 350, 313, 2], { occasion: 800 }, { why: '24 Go de mémoire : de quoi faire tourner de gros modèles d’IA.' }),
  gpu('gpu-7900xtx', 'amd', 'Sapphire', 'RX 7900 XTX', 'Pulse 24 Go', [60, 42, 24, 355, 313, 3], { occasion: 700 }, { why: '24 Go et la puissance d’une RX 9070 XT, en occasion.' }),
  // 7899,90 € au relevé Cowcotland du 21/11/2026.
  gpu('gpu-5090', 'nvidia', 'Gigabyte', 'RTX 5090', 'Gaming OC 32 Go', [100, 120, 32, 575, 342, 3], { neuf: 7899.9, occasion: 4200 }, { rgb: true, why: 'Sans compromis, et hors de prix en ce moment.' }),
]

const board = (
  id: string,
  brand: string,
  name: string,
  socket: Board['socket'],
  ram: Board['ram'],
  size: Board['size'],
  wifi: boolean,
  tier: Board['tier'],
  price: Price,
  x: Extra,
): Board => ({ kind: 'board', ...base('board', id, brand, name, price, x), socket, ram, size, wifi, tier })

const BOARDS: Board[] = [
  board('board-a520m', 'MSI', 'A520M-A Pro', 'AM4', 'DDR4', 'mATX', false, 1, { neuf: 54.99, occasion: 35 }, { why: 'L’essentiel, au prix le plus bas.' }),
  board('board-b550m-p', 'MSI', 'Pro B550M-P', 'AM4', 'DDR4', 'mATX', false, 2, { neuf: 95.99 }, { why: 'Compacte et fiable, sans fioritures.' }),
  board('board-b550m-wifi', 'Gigabyte', 'B550M Gaming X WiFi 6', 'AM4', 'DDR4', 'mATX', true, 2, { neuf: 106.28 }, { why: 'Wifi intégré dans un petit format.' }),
  board('board-b550-tuf', 'Asus', 'TUF Gaming B550-Plus WiFi II', 'AM4', 'DDR4', 'ATX', true, 3, { neuf: 109.99 }, { why: 'Bien équipée, wifi compris, pour quelques euros de plus.' }),
  board('board-jgy-b550', 'Jginyue', 'B550M', 'AM4', 'DDR4', 'mATX', false, 1, { ali: 62 }, { why: 'Le choix AliExpress pour processeur AM4.' }),
  board('board-a620', 'MSI', 'Pro A620AM-B Evo', 'AM5', 'DDR5', 'mATX', false, 1, { neuf: 79.99 }, { why: 'La porte d’entrée de la plateforme AM5.' }),
  // 134,95 € chez LDLC, relevé non daté.
  board('board-b650m-wifi', 'Gigabyte', 'B650M Gaming WiFi6E', 'AM5', 'DDR5', 'mATX', true, 2, { neufEstime: 135 }, { why: 'Compacte, avec le wifi et de quoi tenir un Ryzen 7.' }),
  board('board-b650-eagle', 'Gigabyte', 'B650 Eagle', 'AM5', 'DDR5', 'ATX', false, 2, { neuf: 104.12 }, { why: 'Grand format, plus de place pour évoluer.' }),
  board('board-b650-eagle-ax', 'Gigabyte', 'B650 Eagle AX', 'AM5', 'DDR5', 'ATX', true, 2, { neuf: 134.99 }, { why: 'Grand format, wifi intégré, sans superflu.' }),
  board('board-b840m-prime', 'Asus', 'Prime B840M-A WiFi', 'AM5', 'DDR5', 'mATX', true, 2, { neuf: 152.96 }, { look: 'blanc', why: 'Compacte, wifi, radiateurs clairs.' }),
  board('board-b850s', 'MSI', 'Pro B850-S WiFi 6E', 'AM5', 'DDR5', 'ATX', true, 2, { neuf: 149.99 }, { look: 'blanc', why: 'Claire, récente, wifi rapide : la base d’un PC blanc.' }),
  board('board-b850-gw', 'Gigabyte', 'B850 Gaming WiFi 6', 'AM5', 'DDR5', 'ATX', true, 3, { neuf: 169.99 }, { why: 'Bonne alimentation du processeur, wifi.' }),
  board('board-b650a', 'Asus', 'ROG Strix B650-A Gaming WiFi', 'AM5', 'DDR5', 'ATX', true, 3, { neuf: 208.21 }, { look: 'blanc', rgb: true, why: 'Argent et blanc, très complète.' }),
  board('board-b850-edge', 'MSI', 'MPG B850 Edge Ti WiFi', 'AM5', 'DDR5', 'ATX', true, 3, { neuf: 219.99 }, { look: 'blanc', why: 'Toute en blanc argenté, haut de gamme.' }),
  board('board-x870-ice', 'Gigabyte', 'X870 Aorus Elite WiFi 7 Ice', 'AM5', 'DDR5', 'ATX', true, 4, { neuf: 224.9 }, { look: 'blanc', rgb: true, why: 'Le blanc le plus complet, wifi 7.' }),
  board('board-x870-tuf', 'Asus', 'TUF Gaming X870-Plus WiFi', 'AM5', 'DDR5', 'ATX', true, 4, { neuf: 217.99 }, { why: 'Solide, bien refroidie, pensée pour les gros processeurs.' }),
  board('board-b850f-rog', 'Asus', 'ROG Strix B850-F Gaming WiFi', 'AM5', 'DDR5', 'ATX', true, 4, { neuf: 289.99 }, { rgb: true, why: 'Très bien équipée et lumineuse.' }),
  board('board-jgy-b650', 'Jginyue', 'B650M', 'AM5', 'DDR5', 'mATX', false, 1, { ali: 88 }, { why: 'Le choix AliExpress pour processeur AM5.' }),
  board('board-max-b650w', 'Maxsun', 'B650M WiFi Ice', 'AM5', 'DDR5', 'mATX', true, 2, { ali: 119 }, { look: 'blanc', why: 'Blanche et wifi, vendue sur AliExpress.' }),
  board('board-h610-d4', 'MSI', 'Pro H610M-E DDR4', 'LGA1700', 'DDR4', 'mATX', false, 1, { neuf: 62.44 }, { why: 'Simple et peu chère, en DDR4.' }),
  board('board-b760m-d4', 'MSI', 'Pro B760M-P DDR4', 'LGA1700', 'DDR4', 'mATX', false, 2, { neuf: 99.9 }, { why: 'Garde la mémoire DDR4, moins chère.' }),
  board('board-b760m-d4w', 'Asus', 'Prime B760M-A WiFi DDR4', 'LGA1700', 'DDR4', 'mATX', true, 2, { neuf: 125.69 }, { look: 'blanc', why: 'DDR4, wifi et tons clairs.' }),
  board('board-b760m-d5w', 'MSI', 'B760M Gaming Plus WiFi', 'LGA1700', 'DDR5', 'mATX', true, 3, { neuf: 114.99 }, { why: 'Wifi et DDR5 pour Intel 12e à 14e génération.' }),
  board('board-max-b760', 'Maxsun', 'Terminator B760M D4', 'LGA1700', 'DDR4', 'mATX', false, 2, { ali: 78 }, { look: 'blanc', why: 'Le choix AliExpress pour Intel.' }),
  // De 119,99 à 129,91 € selon les marchands, relevés de juillet 2026 (achatmoinscher, comparateur-gamer.fr).
  board('board-b860m-d3hp', 'Gigabyte', 'B860M D3HP', 'LGA1851', 'DDR5', 'mATX', false, 2, { neufEstime: 125 }, { why: 'La carte Core Ultra la moins chère qui tient un K.' }),
  board('board-b860-prime', 'Asus', 'Prime B860-Plus WiFi', 'LGA1851', 'DDR5', 'ATX', true, 3, { neuf: 163.94 }, { why: 'Grand format et wifi pour Core Ultra.' }),
  board('board-z890s', 'MSI', 'Pro Z890-S WiFi 6E', 'LGA1851', 'DDR5', 'ATX', true, 4, { neuf: 239.99 }, { look: 'blanc', why: 'Claire et taillée pour les gros Core Ultra.' }),
]

const ram = (
  id: string,
  brand: string,
  name: string,
  type: Ram['type'],
  gb: Ram['gb'],
  mhz: number,
  price: Price,
  x: Extra,
): Ram => ({
  kind: 'ram',
  ...base('ram', id, brand, `${name} ${gb} Go ${type} ${mhz}`, price, { query: `${brand} ${name} ${gb} Go ${type}`, ...x }),
  type,
  gb,
  mhz,
  sticks: 2,
})

const RAMS: Ram[] = [
  ram('ram-used-16-d4', 'Corsair', 'Vengeance LPX', 'DDR4', 16, 3200, { neuf: 193.7, occasion: 80 }, { why: 'Le kit que tout le monde revend : facile à trouver.' }),
  ram('ram-aegis-16-d4', 'G.Skill', 'Aegis', 'DDR4', 16, 3200, { neuf: 140.99, occasion: 85 }, { why: 'La DDR4 neuve la moins chère d’une grande marque.' }),
  ram('ram-juhor-16-d4', 'Juhor', 'kit', 'DDR4', 16, 3200, { ali: 98 }, { why: 'Le kit AliExpress le plus courant.' }),
  ram('ram-rgb-16-d4', 'Corsair', 'Vengeance RGB RS', 'DDR4', 16, 3200, { neuf: 171.57, occasion: 100 }, { rgb: true, why: 'Une DDR4 fiable, avec de la lumière.' }),
  ram('ram-rgb-32-d4', 'Corsair', 'Vengeance RGB RS', 'DDR4', 32, 3200, { neuf: 289.99, occasion: 195 }, { rgb: true, why: '32 Go à prix encore raisonnable.' }),
  ram('ram-juhor-32-d4', 'Juhor', 'kit', 'DDR4', 32, 3200, { ali: 190 }, { why: '32 Go en DDR4 depuis AliExpress.' }),
  ram('ram-vengeance-16-d5', 'Corsair', 'Vengeance', 'DDR5', 16, 5200, { neuf: 299.99, occasion: 215 }, { why: 'Le minimum confortable en DDR5.' }),
  ram('ram-fury-16-d5', 'Kingston', 'Fury Beast', 'DDR5', 16, 5600, { neuf: 368.72, occasion: 230 }, { why: 'Un peu plus rapide, bonne garantie.' }),
  ram('ram-kb-16-d5', 'KingBank', 'Heatsink', 'DDR5', 16, 6000, { ali: 238 }, { look: 'blanc', why: 'DDR5 blanche vendue sur AliExpress.' }),
  ram('ram-vengeance-32-d5', 'Corsair', 'Vengeance', 'DDR5', 32, 6000, { neuf: 609, occasion: 440 }, { why: 'La vitesse idéale pour un Ryzen récent.' }),
  ram('ram-fury-32-d5', 'Kingston', 'Fury Beast RGB', 'DDR5', 32, 5600, { neuf: 609, occasion: 445 }, { rgb: true, why: 'Rapide, avec de la lumière.' }),
  ram('ram-z5neo-32-d5', 'G.Skill', 'Trident Z5 Neo RGB', 'DDR5', 32, 6000, { neuf: 654, occasion: 470 }, { rgb: true, why: 'Belle et réglée pour AMD.' }),
  ram('ram-m5-32-w', 'G.Skill', 'Ripjaws M5 Neo RGB White', 'DDR5', 32, 6000, { neuf: 712.95, occasion: 500 }, { look: 'blanc', rgb: true, why: 'Blanche et lumineuse, la plus abordable en blanc.' }),
  ram('ram-kb-32-d5', 'KingBank', 'Heatsink', 'DDR5', 32, 6000, { ali: 520 }, { look: 'blanc', why: '32 Go blancs depuis AliExpress.' }),
  // Kit 6000 CL30, le réglage conseillé pour les Ryzen : 589,95 € chez LDLC, relevé non daté.
  ram('ram-fury-32-d5-cl30', 'Kingston', 'Fury Beast CL30', 'DDR5', 32, 6000, { neufEstime: 590 }, { why: 'La vitesse idéale pour un Ryzen, en latence basse.' }),
  ram('ram-fury-64-d5', 'Kingston', 'Fury Beast', 'DDR5', 64, 5600, { neuf: 1329.99, occasion: 950 }, { why: 'Pour le montage 4K, la 3D et l’IA.' }),
]

const ssd = (id: string, brand: string, name: string, gb: Ssd['gb'], gen: Ssd['gen'], price: Price, x: Extra): Ssd => ({
  kind: 'ssd',
  ...base('ssd', id, brand, `${name} ${gb === 500 ? '500 Go' : `${gb / 1000} To`}`, price, { look: 'neutre', ...x }),
  gb,
  gen,
})

const SSDS: Ssd[] = [
  ssd('ssd-cs1030-500', 'PNY', 'CS1030', 500, 3, { neuf: 89.99 }, { why: 'Le strict nécessaire pour Windows et deux gros jeux.' }),
  ssd('ssd-nv3-500', 'Kingston', 'NV3', 500, 4, { neuf: 99.99 }, { why: 'Rapide et peu cher, pour Windows et quelques jeux.' }),
  ssd('ssd-fanxiang-500', 'Fanxiang', 'S500 Pro', 500, 3, { ali: 72 }, { why: 'Le SSD AliExpress le mieux connu.' }),
  ssd('ssd-cs1030-1t', 'PNY', 'CS1030', 1000, 3, { neuf: 139.99 }, { why: '1 To au prix le plus bas.' }),
  ssd('ssd-nv3-1t', 'Kingston', 'NV3', 1000, 4, { neuf: 149.95 }, { why: 'Le bon équilibre vitesse et prix.' }),
  ssd('ssd-990-1t', 'Samsung', '990', 1000, 4, { neuf: 153.99 }, { why: 'Rapide, d’une grande marque.' }),
  ssd('ssd-9100-1t', 'Samsung', '9100 Pro', 1000, 5, { neuf: 194.98 }, { why: 'Très rapide, utile en montage vidéo.' }),
  ssd('ssd-fanxiang-1t', 'Fanxiang', 'S660', 1000, 4, { ali: 125 }, { why: '1 To rapide depuis AliExpress.' }),
  ssd('ssd-nv3-2t', 'Kingston', 'NV3', 2000, 4, { neuf: 269.08 }, { why: '2 To sans exploser le budget.' }),
  ssd('ssd-990evo-2t', 'Samsung', '990 Evo Plus', 2000, 4, { neuf: 361.99 }, { why: '2 To rapides et endurants.' }),
  ssd('ssd-990pro-2t', 'Samsung', '990 Pro', 2000, 4, { neuf: 381.52 }, { why: 'Le choix des monteurs vidéo.' }),
  ssd('ssd-sn3000-2t', 'WD', 'Green SN3000', 2000, 4, { neuf: 280 }, { why: '2 To au meilleur prix, pour y mettre toute sa bibliothèque.' }),
  ssd('ssd-nq780-2t', 'Lexar', 'NQ780', 2000, 4, { neuf: 299.99 }, { why: '2 To rapides, très bon prix.' }),
  ssd('ssd-990pro-1t', 'Samsung', '990 Pro', 1000, 4, { neuf: 217.99 }, { why: 'Le 1 To rapide des monteurs vidéo.' }),
  // Dès 229,99 € sur leDénicheur (format 2280), relevé non daté.
  ssd('ssd-p310-2t', 'Crucial', 'P310', 2000, 4, { neufEstime: 230 }, { why: '2 To rapides au prix le plus bas d’une grande marque.' }),
  // 4 To : dès 545,04 € (SN850X) et 437,44 € (NM790) sur leDénicheur, relevés non datés.
  ssd('ssd-nm790-4t', 'Lexar', 'NM790', 4000, 4, { neufEstime: 437 }, { why: '4 To rapides : toute une bibliothèque de jeux installée.' }),
  ssd('ssd-sn850x-4t', 'WD', 'Black SN850X', 4000, 4, { neufEstime: 545 }, { why: '4 To parmi les plus rapides en jeu.' }),
  ssd('ssd-fanxiang-2t', 'Fanxiang', 'S660', 2000, 4, { ali: 238 }, { why: '2 To depuis AliExpress.' }),
]

const psu = (id: string, brand: string, name: string, watts: number, tier: Psu['tier'], modular: boolean, price: Price, x: Extra): Psu => ({
  kind: 'psu',
  ...base('psu', id, brand, name, price, x),
  watts,
  tier,
  modular,
})

const PSUS: Psu[] = [
  psu('psu-cx550', 'Corsair', 'CX550 550 W', 550, 1, false, { neuf: 54.99 }, { why: 'Fiable, suffisante pour une petite config.' }),
  psu('psu-cx650', 'Corsair', 'CX650 650 W', 650, 1, false, { neuf: 58 }, { why: 'Fiable, avec un peu de marge.' }),
  psu('psu-cx750', 'Corsair', 'CX750 750 W', 750, 1, false, { neuf: 64.99 }, { why: 'De la marge à petit prix.' }),
  psu('psu-mwe750', 'Cooler Master', 'MWE GX III 750 W Gold', 750, 2, true, { neuf: 76.99 }, { why: 'Câbles détachables et bon rendement.' }),
  psu('psu-rm750e-w', 'Corsair', 'RM750e White 750 W Gold', 750, 2, true, { neuf: 108.3 }, { look: 'blanc', why: 'Blanche, câbles compris.' }),
  psu('psu-a850gl', 'MSI', 'MAG A850GL 850 W Gold', 850, 2, true, { neuf: 84.99 }, { why: 'Prête pour les cartes graphiques récentes.' }),
  psu('psu-rm850x', 'Corsair', 'RM850x 850 W Gold', 850, 3, true, { neuf: 99.99 }, { why: 'Silencieuse et solide.' }),
  // 139,90 € sur Amazon.fr le 19/11/2026 (comparateur-gamer.fr).
  psu('psu-rm1000x', 'Corsair', 'RM1000x 1000 W Gold', 1000, 3, true, { neuf: 139.9 }, { why: 'Pour les cartes graphiques les plus gourmandes.' }),
  psu('psu-rm1200e', 'Corsair', 'RM1200e 1200 W Gold', 1200, 3, true, { neuf: 184.49 }, { why: 'Assez pour une RTX 5090 avec un processeur de 170 W.' }),
  // 119,95 € en promotion, relevé non daté. ATX 3.1, 80 Plus Gold (fiche be quiet!).
  psu('psu-pp13m-1000', 'be quiet!', 'Pure Power 13 M 1000 W Gold', 1000, 2, true, { neufEstime: 120 }, { why: '1000 W modulaires sans se ruiner.' }),
  psu('psu-tr650', 'Thermalright', 'TG-650 650 W Gold', 650, 2, true, { ali: 62 }, { why: 'La marque sérieuse parmi les alimentations AliExpress.' }),
  psu('psu-tr850w', 'Thermalright', 'TG-850 White 850 W Gold', 850, 2, true, { ali: 88 }, { look: 'blanc', why: 'Blanche, modulaire, sur AliExpress.' }),
  psu('psu-tr1200', 'Thermalright', 'TR-1200 1200 W Gold', 1200, 2, true, { ali: 150 }, { why: 'Grosse puissance depuis AliExpress.' }),
]

const pcCase = (
  id: string,
  brand: string,
  name: string,
  size: 'mATX' | 'ATX',
  [gpuMax, coolerMax, radMax, fans]: [number, number, 240 | 280 | 360, number],
  style: Case['style'],
  price: Price,
  x: Extra & { chamber?: boolean },
): Case => ({
  kind: 'case',
  ...base('case', id, brand, name, price, x),
  fits: size === 'mATX' ? ['mATX'] : ['ATX', 'mATX'],
  gpuMax,
  coolerMax,
  radMax,
  fans,
  style,
  ...(x.chamber ? { chamber: true } : {}),
})

const CASES: Case[] = [
  pcCase('case-forge-m100', 'MSI', 'MAG Forge M100R', 'mATX', [300, 160, 240, 4], 'vitre', { neuf: 54.99 }, { rgb: true, why: 'Petit, quatre ventilateurs fournis, très bon prix.' }),
  // Chambre arrière : compartiment séparé pour l'alimentation (fiche MSI du Pano M100R PZ), câbles cachés à l'arrière
  // (Corsair Air 5400), double chambre (Lian Li O11 Dynamic Evo XL).
  pcCase('case-pano-m100-w', 'MSI', 'MAG Pano M100R PZ blanc', 'mATX', [390, 165, 360, 4], 'panoramique', { neuf: 74.99 }, { look: 'blanc', rgb: true, why: 'Compact, blanc, vitré sur deux faces.', chamber: true }),
  pcCase('case-a3-w', 'Lian Li', 'A3-mATX blanc et bois', 'mATX', [415, 165, 360, 0], 'bois', { neuf: 89.99 }, { look: 'blanc', why: 'Façade bois, minuscule et très soigné.' }),
  pcCase('case-pb600', 'be quiet!', 'Pure Base 600 Window', 'ATX', [425, 165, 360, 2], 'silence', { neuf: 69.95 }, { why: 'Sobre et discret, portes insonorisées.' }),
  pcCase('case-v100r', 'Lian Li', 'Vector V100R', 'ATX', [370, 165, 360, 4], 'vitre', { neuf: 74.26 }, { rgb: true, why: 'Vitré, ventilé et lumineux.' }),
  pcCase('case-3000d-w', 'Corsair', '3000D Airflow blanc', 'ATX', [360, 170, 360, 2], 'vitre', { neuf: 69.9 }, { look: 'blanc', why: 'Blanc, aéré, simple à monter.' }),
  pcCase('case-h5flow-w', 'NZXT', 'H5 Flow blanc', 'ATX', [410, 165, 360, 2], 'vitre', { neuf: 74.99 }, { look: 'blanc', why: 'La ligne la plus épurée à ce prix.' }),
  pcCase('case-pb501', 'be quiet!', 'Pure Base 501 Airflow', 'ATX', [368, 180, 360, 2], 'vitre', { neuf: 79.95 }, { why: 'Bien ventilé et calme.' }),
  pcCase('case-3500x', 'Corsair', '3500X RS-R ARGB', 'ATX', [400, 170, 360, 3], 'panoramique', { neuf: 79.99 }, { rgb: true, why: 'Deux vitres qui se rejoignent sans montant.' }),
  pcCase('case-frame4000', 'Corsair', 'Frame 4000D RS ARGB', 'ATX', [430, 170, 360, 3], 'vitre', { neuf: 93.99 }, { rgb: true, why: 'Spacieux, modulable, trois ventilateurs lumineux.' }),
  pcCase('case-air5400-w', 'Corsair', 'Air 5400 RS-R ARGB blanc', 'ATX', [430, 180, 360, 3], 'panoramique', { neuf: 135.95 }, { look: 'blanc', rgb: true, why: 'Une vitrine blanche, câbles cachés à l’arrière.', chamber: true }),
  pcCase('case-north-w', 'Fractal Design', 'North XL blanc', 'ATX', [413, 185, 360, 3], 'bois', { neuf: 151.9 }, { look: 'blanc', why: 'Façade en bois clair, l’élégance d’un meuble.' }),
  pcCase('case-sb802', 'be quiet!', 'Silent Base 802', 'ATX', [432, 185, 360, 3], 'silence', { neuf: 159.95 }, { why: 'Le plus silencieux de la sélection.' }),
  // Dès 252 € sur leDénicheur, relevé non daté. Sans ventilateur fourni (fiche Lian Li).
  pcCase('case-o11-xl', 'Lian Li', 'O11 Dynamic Evo XL', 'ATX', [460, 167, 360, 0], 'panoramique', { neufEstime: 252 }, { why: 'Le grand aquarium des PC de vitrine, place pour tout.', chamber: true }),
  pcCase('case-ali-b', 'Aigo', 'DarkFlash vitré', 'ATX', [360, 165, 360, 0], 'vitre', { ali: 62 }, { query: 'darkflash case atx', why: 'Un boîtier vitré expédié d’Europe par AliExpress.' }),
  pcCase('case-ali-w', 'Aigo', 'DarkFlash panoramique blanc', 'ATX', [380, 165, 360, 0], 'panoramique', { ali: 78 }, { look: 'blanc', query: 'darkflash white case', why: 'Style aquarium blanc, sur AliExpress.' }),
  pcCase('case-ali-m', 'Aigo', 'DarkFlash compact blanc', 'mATX', [340, 165, 240, 0], 'vitre', { ali: 52 }, { look: 'blanc', query: 'darkflash micro atx white', why: 'Petit et blanc, sur AliExpress.' }),
]

const cooler = (
  id: string,
  brand: string,
  name: string,
  type: Cooler['type'],
  [height, rad, tdp, quiet]: [number, Cooler['rad'], number, Cooler['quiet']],
  price: Price,
  x: Extra & { lcd?: boolean; dual?: boolean },
): Cooler => ({
  kind: 'cooler',
  ...base('cooler', id, brand, name, price, x),
  type,
  height,
  rad,
  tdp,
  quiet,
  ...(x.lcd ? { lcd: true } : {}),
  ...(x.dual ? { dual: true } : {}),
})

const COOLERS: Cooler[] = [
  {
    kind: 'cooler',
    id: 'cooler-stock',
    brand: 'Fourni',
    name: 'Refroidisseur vendu avec le processeur',
    look: 'noir',
    rgb: false,
    query: 'ventirad fourni',
    why: 'Déjà dans la boîte du processeur : rien à acheter.',
    // Pas d'offre AliExpress : les processeurs y sont vendus sans boîte.
    offers: { amazon: { price: 0, basis: 'releve' }, leboncoin: { price: 0, basis: 'estime' } },
    type: 'fourni',
    height: 70,
    rad: 0,
    tdp: 65,
    quiet: 0,
  },
  cooler('cooler-slim3', 'be quiet!', 'Pure Rock Slim 3', 'air', [125, 0, 125, 1], { neuf: 17.99 }, { why: 'Petit prix et plutôt calme.' }),
  cooler('cooler-purerock3', 'be quiet!', 'Pure Rock 3', 'air', [154, 0, 180, 2], { neuf: 22.99 }, { why: 'Frais et discret pour le prix d’un repas.' }),
  cooler('cooler-freezer36', 'Arctic', 'Freezer 36', 'air', [159, 0, 200, 2], { neuf: 28.66 }, { dual: true, why: 'Deux ventilateurs, excellent rapport efficacité et prix.' }),
  cooler('cooler-purerockpro3', 'be quiet!', 'Pure Rock Pro 3', 'air', [155, 0, 230, 3], { neuf: 39.99 }, { dual: true, why: 'Double tour très silencieuse.' }),
  cooler('cooler-pa120', 'Thermalright', 'Peerless Assassin 120 SE', 'air', [155, 0, 220, 2], { neuf: 44.95, ali: 33 }, { dual: true, why: 'La double tour que tout le monde recommande.' }),
  cooler('cooler-pa120-w', 'Thermalright', 'Peerless Assassin 120 SE blanc', 'air', [155, 0, 220, 2], { ali: 36, neufEstime: 46 }, { look: 'blanc', rgb: true, dual: true, why: 'La double tour que tout le monde recommande, en blanc.' }),
  cooler('cooler-darkrockpro5', 'be quiet!', 'Dark Rock Pro 5', 'air', [168, 0, 270, 3], { neuf: 69.99 }, { dual: true, why: 'Presque inaudible, même en pleine charge.' }),
  cooler('cooler-nhd15', 'Noctua', 'NH-D15 G2', 'air', [168, 0, 300, 3], { neuf: 154.99 }, { dual: true, why: 'Ce qui se fait de mieux sans eau.' }),
  cooler('cooler-a13-240', 'MSI', 'MAG Coreliquid A13 240', 'aio', [60, 240, 220, 1], { neuf: 51.49 }, { rgb: true, why: 'Refroidissement liquide, sans entretien.' }),
  cooler('cooler-a13-240-w', 'MSI', 'MAG Coreliquid A13 240 blanc', 'aio', [60, 240, 220, 1], { neuf: 54.99 }, { look: 'blanc', rgb: true, why: 'Liquide et blanc, au plus petit prix.' }),
  cooler('cooler-a13-360', 'MSI', 'MAG Coreliquid A13 360', 'aio', [60, 360, 290, 2], { neuf: 64.99 }, { rgb: true, why: 'Grand radiateur pour les gros processeurs.' }),
  cooler('cooler-a13-360-w', 'MSI', 'MAG Coreliquid A13 360 blanc', 'aio', [60, 360, 290, 2], { neuf: 61.49 }, { look: 'blanc', rgb: true, why: 'Grand radiateur blanc, à petit prix.' }),
  cooler('cooler-pureloop-280', 'be quiet!', 'Pure Loop 3 280', 'aio', [60, 280, 260, 3], { neuf: 64.99 }, { why: 'Liquide, sobre et très calme.' }),
  cooler('cooler-nautilus-360-w', 'Corsair', 'Nautilus 360 RS ARGB blanc', 'aio', [60, 360, 300, 2], { neuf: 74.99 }, { look: 'blanc', rgb: true, why: 'Blanc, lumineux, montage simple.' }),
  cooler('cooler-phantom120', 'Thermalright', 'Phantom Spirit 120', 'air', [155, 0, 250, 2], { neuf: 59.99 }, { dual: true, why: 'Double tour très efficace, plus fine que la moyenne.' }),
  cooler('cooler-nautilus-240-w', 'Corsair', 'Nautilus 240 RS ARGB blanc', 'aio', [60, 240, 230, 2], { neuf: 64.99 }, { look: 'blanc', rgb: true, why: 'Un petit liquide blanc, simple à monter.' }),
  cooler('cooler-kraken-plus-240-w', 'NZXT', 'Kraken Plus 240 RGB blanc', 'aio', [60, 240, 240, 2], { neuf: 69 }, { look: 'blanc', rgb: true, why: 'Pompe lumineuse, blanc très net.' }),
  cooler('cooler-kraken-240-w', 'NZXT', 'Kraken Elite 240 RGB blanc', 'aio', [60, 240, 250, 2], { neuf: 99.99 }, { look: 'blanc', rgb: true, lcd: true, why: 'Un petit écran sur la pompe affiche la température.' }),
  // De 81 à 100 € selon les marchands (Grosbill 89,99 €), relevés non datés.
  cooler('cooler-lf3pro-360', 'Arctic', 'Liquid Freezer III Pro 360', 'aio', [60, 360, 320, 3], { neufEstime: 90 }, { why: 'Le plus efficace des grands liquides à ce prix, et calme.' }),
  cooler('cooler-titan-360', 'Corsair', 'iCUE Link Titan 360 RX LCD', 'aio', [60, 360, 320, 3], { neuf: 159.99 }, { rgb: true, lcd: true, why: 'Écran, lumière et gros débit d’air.' }),
  // Écran LCD sur la pompe. Frozen Warframe 360 SE ARGB V2 noir : 99,95 € chez LDLC ; Frozen Warframe PRO 360 ARGB blanc :
  // 121,49 € chez TopAchat ; relevés non datés, lus le 27/11/2026. Capacité estimée comme les autres 360 mm du catalogue.
  cooler('cooler-warframe-360', 'Thermalright', 'Frozen Warframe 360 SE ARGB V2', 'aio', [60, 360, 290, 2], { neufEstime: 99.95 }, { rgb: true, lcd: true, why: 'Un écran sur la pompe et de la lumière, pour une centaine d’euros.' }),
  cooler('cooler-warframe-pro-360-w', 'Thermalright', 'Frozen Warframe PRO 360 ARGB blanc', 'aio', [60, 360, 290, 2], { neufEstime: 121.49 }, { look: 'blanc', rgb: true, lcd: true, why: 'Grand liquide blanc avec un écran sur la pompe.' }),
  cooler('cooler-frozen-360-w', 'Thermalright', 'Frozen Notte 360 blanc', 'aio', [60, 360, 290, 2], { ali: 56 }, { look: 'blanc', rgb: true, why: 'Grand liquide blanc depuis AliExpress.' }),
]

export const PARTS: Part[] = [...CPUS, ...COOLERS, ...BOARDS, ...RAMS, ...GPUS, ...SSDS, ...PSUS, ...CASES]

const BY_ID = new Map(PARTS.map((p) => [p.id, p]))
export const findPart = (id: string): Part | undefined => BY_ID.get(id)

export const partsOf = <K extends Kind>(kind: K): PartOf<K>[] => PARTS.filter((p): p is PartOf<K> => p.kind === kind)

export function part<K extends Kind>(id: string, kind: K): PartOf<K> {
  const found = BY_ID.get(id)
  if (!found || found.kind !== kind) throw new Error(`Pièce inconnue : ${kind} ${id}`)
  return found as PartOf<K>
}
