import { bilingual, t } from '../i18n'
import { GEAR_LESSONS_EN, LESSONS_EN } from '../i18n/content-en'
import type { BuildParts, Category, Kind } from './model'

export interface Lesson {
  title: string
  /** À quoi ça sert, en une phrase. */
  role: string
  /** Une image pour s'en souvenir. */
  image: string
  /** Ce qu'on regarde quand on choisit. */
  look: string
}

const LESSONS_FR: Record<Kind, Lesson> = {
  cpu: {
    title: 'Processeur',
    role: 'Il fait tous les calculs : Windows, les jeux, les logiciels.',
    image: 'C’est le chef en cuisine : il décide et lance chaque plat.',
    look: 'Le nombre de cœurs pour travailler, la vitesse de chaque cœur pour jouer.',
  },
  cooler: {
    title: 'Refroidissement',
    role: 'Il évacue la chaleur du processeur, sinon celui-ci ralentit.',
    image: 'La hotte au-dessus des fourneaux.',
    look: 'Assez de capacité pour ton processeur, et peu de bruit.',
  },
  board: {
    title: 'Carte mère',
    role: 'Elle relie toutes les pièces et leur distribue le courant.',
    image: 'Le plan de travail où tout se branche.',
    look: 'Établi vérifie qu’elle accepte ton processeur. À toi de voir pour le wifi.',
  },
  ram: {
    title: 'Mémoire vive',
    role: 'Elle garde sous la main ce que tu utilises en ce moment.',
    image: 'La place libre sur le plan de travail : plus il y en a, plus tu fais de choses à la fois.',
    look: '16 Go pour jouer, 32 Go pour être tranquille, 64 Go pour créer.',
  },
  gpu: {
    title: 'Carte graphique',
    role: 'Elle dessine les images, surtout dans les jeux.',
    image: 'L’artiste qui peint chaque image, des dizaines de fois par seconde.',
    look: 'Sa puissance pour ton écran, et sa mémoire pour les jeux récents.',
  },
  ssd: {
    title: 'SSD',
    role: 'Il garde Windows, tes jeux et tes fichiers, même éteint.',
    image: 'Le garde-manger : grand pour tout ranger, rapide pour tout sortir.',
    look: '1 To pour commencer, 2 To si tu gardes beaucoup de jeux.',
  },
  psu: {
    title: 'Alimentation',
    role: 'Elle transforme le courant de la prise et nourrit chaque pièce.',
    image: 'Le compteur électrique de la maison.',
    look: 'Assez de watts, une marque sérieuse : c’est elle qui protège le reste.',
  },
  case: {
    title: 'Boîtier',
    role: 'Il tient les pièces, les protège et laisse passer l’air.',
    image: 'Les murs et les fenêtres de la cuisine.',
    look: 'La place pour ta carte graphique, l’air qui circule, et le style.',
  },
}

const GEAR_LESSONS_FR: Record<Category, Lesson> = {
  ecran: {
    title: 'Écran',
    role: 'Il affiche l’image. C’est ce que tu regardes toute la journée.',
    image: 'La fenêtre du PC.',
    look: 'La taille, la netteté, et le nombre d’images par seconde.',
  },
  clavier: {
    title: 'Clavier',
    role: 'Il sert à écrire et à commander les jeux.',
    image: 'Le piano du PC : le toucher change tout.',
    look: 'Le toucher, la taille, et une disposition AZERTY.',
  },
  souris: {
    title: 'Souris',
    role: 'Elle pointe et clique. En jeu, elle vise.',
    image: 'Ton stylo.',
    look: 'Le poids, la forme dans ta main, le fil ou non.',
  },
  tapis: {
    title: 'Tapis',
    role: 'Il donne à la souris une surface régulière.',
    image: 'La nappe sur la table.',
    look: 'La taille : assez grand pour le clavier et la souris.',
  },
  casque: {
    title: 'Casque',
    role: 'Il donne le son du jeu et souvent un micro.',
    image: 'Ta bulle.',
    look: 'Le confort sur plusieurs heures, puis le son.',
  },
  micro: {
    title: 'Micro',
    role: 'Il capte ta voix, plus proprement qu’un casque.',
    image: 'Ta voix à la radio.',
    look: 'Qu’il entende ta voix et pas ton clavier.',
  },
  webcam: {
    title: 'Webcam',
    role: 'Elle te filme pour les appels et le stream.',
    image: 'Un petit œil sur l’écran.',
    look: 'La netteté, et l’image quand il fait sombre.',
  },
  enceintes: {
    title: 'Enceintes',
    role: 'Elles donnent le son dans la pièce.',
    image: 'La chaîne hi-fi du bureau.',
    look: 'La taille sur le bureau, les basses, le Bluetooth.',
  },
  bureau: {
    title: 'Bureau',
    role: 'Il porte tout le reste.',
    image: 'Le sol de ton setup.',
    look: 'La largeur, la stabilité, et la hauteur réglable si possible.',
  },
  chaise: {
    title: 'Chaise',
    role: 'Elle tient ton dos pendant des heures.',
    image: 'Le siège d’un long voyage.',
    look: 'Le soutien du bas du dos et des accoudoirs réglables.',
  },
  bras: {
    title: 'Bras d’écran',
    role: 'Il tient l’écran en l’air et libère le bureau.',
    image: 'Un bras qui tend l’écran à la bonne hauteur.',
    look: 'La taille et le poids d’écran acceptés.',
  },
  lampe: {
    title: 'Lumière',
    role: 'Elle éclaire le bureau ou crée l’ambiance.',
    image: 'La veilleuse du setup.',
    look: 'Pas de reflet sur l’écran, une lumière réglable.',
  },
}

/** Leçons dans la langue de l'interface. */
export const LESSONS: Record<Kind, Lesson> = bilingual(LESSONS_FR, LESSONS_EN)
export const GEAR_LESSONS: Record<Category, Lesson> = bilingual(GEAR_LESSONS_FR, GEAR_LESSONS_EN)

const size = (gb: number) => (gb === 500 ? t('unit.gb', { n: 500 }) : t('unit.tb', { n: gb / 1000 }))

/** Trois ou quatre faits concrets sur la pièce choisie. */
export function partFacts(parts: BuildParts, kind: Kind): string[] {
  switch (kind) {
    case 'cpu':
      return [t('fact.cores', { n: parts.cpu.cores }), `${parts.cpu.watts} W`]
    case 'cooler': {
      const c = parts.cooler
      if (c.type === 'fourni') return [t('fact.boxed')]
      return [c.type === 'aio' ? t('fact.aio', { rad: c.rad }) : c.dual ? t('fact.airDual') : t('fact.air'), c.quiet >= 2 ? t('fact.quiet') : t('fact.noise')]
    }
    case 'board':
      return [parts.board.size === 'ATX' ? t('fact.full') : t('fact.compactBoard'), parts.board.wifi ? t('fact.wifi') : t('fact.noWifi')]
    case 'ram':
      return [t('unit.gb', { n: parts.ram.gb }), t('fact.sticks', { n: parts.ram.sticks })]
    case 'gpu':
      return parts.gpu.vendor === 'integre'
        ? [t('fact.igpu'), t('fact.office')]
        : [t('fact.vram', { n: parts.gpu.vram }), `${parts.gpu.watts} W`, t('fact.length', { n: Math.round(parts.gpu.length / 10) })]
    case 'ssd':
      return [size(parts.ssd.gb), parts.ssd.gen >= 5 ? t('fact.veryFast') : parts.ssd.gen === 4 ? t('fact.fast') : t('fact.decent')]
    case 'psu':
      return [`${parts.psu.watts} W`, parts.psu.modular ? t('fact.modular') : t('fact.fixed')]
    case 'case':
      return [parts.case.fits.length > 1 ? t('fact.full') : t('fact.compact'), parts.case.fans ? t('fact.fans', { n: parts.case.fans }) : t('fact.noFans')]
  }
}

/** Électricité par an, en euros : trois heures par jour, 0,25 € le kWh. */
export const yearlyPower = (parts: BuildParts): number => {
  const watts = parts.cpu.watts * 0.5 + parts.gpu.watts * 0.75 + 55
  return Math.round(((watts * 3 * 365) / 1000) * 0.25)
}

/** Ce que la carte graphique permet, en mots. Les chiffres d'images par seconde, eux, viennent de fps.ts et de mesures publiées. */
export function gamingTarget(parts: BuildParts): string {
  const g = parts.gpu.game
  if (parts.gpu.vendor === 'integre') return t('target.igpu')
  if (g >= 66) return t('target.4k')
  if (g >= 48) return t('target.1440max')
  if (g >= 36) return t('target.1440')
  if (g >= 26) return t('target.1080max')
  if (g >= 18) return t('target.1080')
  return t('target.1080mid')
}
