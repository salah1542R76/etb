import { DEFAULT_PREFS, STORES, type Prefs } from './model'

export interface Preset {
  id: string
  label: string
  hint: string
  prefs: Partial<Prefs>
}

const fresh: Partial<Prefs> = {
  ...DEFAULT_PREFS,
  stores: [...STORES],
}

/** Points de départ en un geste. Chacun repart de zéro pour tenir sa promesse. */
export const PRESETS: Preset[] = [
  // Par usage. Les budgets viennent d'un balayage du catalogue : là où la puissance par euro est la meilleure.
  { id: 'malin', label: 'Petit prix malin', hint: '850 €, 1080p, occasion', prefs: { ...fresh, budget: 850, gearBudget: 450, resolution: '1080p' } },
  { id: 'rapport', label: 'Meilleur rapport', hint: '1300 €, 1440p, neuf', prefs: { ...fresh, budget: 1300, gearBudget: 700, resolution: '1440p', stores: ['amazon'] } },
  { id: 'esport', label: 'Esport', hint: '1000 €, images au maximum', prefs: { ...fresh, budget: 1000, gearBudget: 700, resolution: '1080p', usage: 'esport' } },
  { id: 'uhd', label: 'Jeux en 4K', hint: '2200 €, très net', prefs: { ...fresh, budget: 2200, gearBudget: 1200, resolution: '4k' } },
  { id: 'rendu', label: 'Rendu 3D', hint: '2400 €, 32 Go', prefs: { ...fresh, budget: 2400, gearBudget: 1300, usage: 'rendu3d', minRam: 32, minStorage: 2000 } },
  { id: 'premier', label: 'Premier PC', hint: '800 €, tous magasins', prefs: { ...fresh, budget: 800, gearBudget: 400, resolution: '1080p' } },
  { id: 'neuf', label: 'Tout neuf', hint: '1400 €, Amazon', prefs: { ...fresh, budget: 1400, gearBudget: 700, resolution: '1080p', stores: ['amazon'] } },
  { id: 'equilibre', label: 'Équilibré', hint: '1600 €, 1440p', prefs: { ...fresh, budget: 1600, gearBudget: 900 } },
  { id: 'blanc', label: 'Tout blanc', hint: '2200 €, lumières', prefs: { ...fresh, budget: 2200, gearBudget: 1500, color: 'blanc', rgb: 'oui', gpuBrand: 'nvidia' } },
  { id: 'calme', label: 'Silencieux', hint: '1900 €, discret', prefs: { ...fresh, budget: 1900, gearBudget: 900, quiet: true, rgb: 'non', color: 'noir' } },
  { id: 'stream', label: 'Stream', hint: '2300 €, Nvidia', prefs: { ...fresh, budget: 2300, gearBudget: 1400, usage: 'stream', gpuBrand: 'nvidia', wifi: true } },
  { id: 'creation', label: 'Création', hint: '2800 €, 2 To', prefs: { ...fresh, budget: 2800, gearBudget: 1500, usage: 'creation', minRam: 32, minStorage: 2000 } },
  { id: 'bureau', label: 'Études', hint: '600 €, simple', prefs: { ...fresh, budget: 600, gearBudget: 400, usage: 'bureau', minStorage: 500 } },
]
