import { lang, t } from '../i18n'
import { assemblyStepsEn } from '../i18n/assembly-en'
import type { BuildParts } from './model'

/**
 * Les douze étapes du montage en 3D, écrites d'après la config : format de la carte mère, socket, nombre de barrettes,
 * type de refroidissement, carte graphique, alimentation. Ce qui change d'un modèle à l'autre reste dit de façon générale,
 * avec un renvoi au manuel.
 *
 * Vérifié le 27/11/2026 :
 * - vis de carte mère (ATX 9, microATX 6 à 8, Mini-ITX 4) : https://www.asus.com/support/faq/1056516/ et https://streacom.com/?p=11373
 * - deux barrettes en A2 et B2 sur la plupart des cartes à 4 emplacements, à vérifier dans le manuel :
 *   https://www.manualslib.com/manual/548772/Asus-Z87-A.html?page=31 et https://forum.asrock.com/topic1404.html
 * - processeur : triangle aligné, posé sans forcer, levier refermé, cache plastique qui saute :
 *   https://www.asus.com/support/faq/1047659/ et https://asrock.com/microsite/PCInstallationGuide/CPU.html
 * - alimentation ventilateur vers le bas si le fond est ajouré et filtré : https://www.corsair.com/explorer/diy-builder/power-supply-units/psu-fan-up-or-down-how-to-mount-your-psu/
 * - 12V-2x6 enfoncé jusqu'au clic, pas de pliure près de la prise (Corsair conseille environ 30 mm droits) :
 *   https://www.corsair.com/explorer/diy-builder/power-supply-units/is-bending-a-12v-2x6-cable-bad/ et https://knowledge.seasonic.com/article/72-psu-recommendations-for-nvidia-rtx-4000-cards
 * - ARGB 5 V à 3 broches et RGB 12 V à 4 broches à ne jamais intervertir : https://nzxt.com/fr-intl/blogs/news/5v-argb-vs-12v-rgb
 */

export type AssemblyStepId = 'boitier' | 'cpu' | 'ram' | 'ssd' | 'refroidissement' | 'carte' | 'alim' | 'gpu' | 'cables' | 'facade' | 'rangement' | 'verifs'

/** Le geste animé de l'étape. */
export type AssemblyAction = 'visser' | 'inserer' | 'clipser' | 'brancher' | 'ranger' | 'verifier'

export interface AssemblyStep {
  id: AssemblyStepId
  title: string
  action: AssemblyAction
  /** Où ça se passe, et comment reconnaître le bon endroit. */
  where: string
  /** Les gestes, dans l'ordre. */
  how: string[]
  /** Vis : lesquelles, combien. */
  screws?: string
  /** Branchements de l'étape. */
  plugs?: string[]
  mistakes: string[]
  /** Pour ne rien abîmer, ni soi ni les pièces. */
  safety: string[]
}

export const ASSEMBLY_STEPS = 12

/** Vis de la carte mère selon son format. */
export const boardScrews = (size: BuildParts['board']['size']) => (size === 'ATX' ? { shown: 9, text: '9 vis' } : { shown: 6, text: '6 à 8 vis selon le modèle' })

/** Prises 8 broches PCIe minimales : 75 W par le port, 150 W par prise (norme PCI Express CEM). Même calcul que la scène. */
const plugsFor = (watts: number) => Math.max(0, Math.ceil((watts - 75) / 150))

const ESD = 'Avant de toucher une pièce, touche une partie métallique non peinte du boîtier pour décharger l’électricité statique. Travaille sur une table, pas sur un tapis.'

/** Les étapes de cette config, dans l'ordre où on les fait. */
export function assemblySteps(parts: BuildParts): AssemblyStep[] {
  // Version anglaise : mêmes étapes, même ordre, mêmes gestes (vérifié par les tests).
  if (lang() === 'en') return assemblyStepsEn(parts)
  const { board, cpu, ram, ssd, cooler, gpu, psu } = parts
  const box = parts.case
  const screws = boardScrews(board.size)
  const aio = cooler.type === 'aio'
  const discrete = gpu.vendor !== 'integre'
  const intel = cpu.vendor === 'intel'
  const pga = cpu.socket === 'AM4'
  const plugs = plugsFor(gpu.watts)
  const glow = box.rgb || cooler.rgb || ram.rgb || board.rgb

  const boitier: AssemblyStep = {
    id: 'boitier',
    title: 'Préparer le boîtier',
    action: 'visser',
    where: `Couche le boîtier ${box.brand} ${box.name} sur le flanc, côté vitre vers le haut. Retire la vitre et le panneau arrière, puis sors le sachet de vis rangé à l’intérieur. Les entretoises sont les petits plots dorés qui tiennent la carte mère à quelques millimètres du métal.`,
    how: [
      `Repère les trous du fond qui correspondent à une carte ${board.size} : beaucoup de boîtiers ont déjà leurs entretoises vissées, souvent marquées d’une lettre ou du format.`,
      `Pose la carte mère à vide au-dessus du fond pour comparer : il faut une entretoise sous chaque trou de la carte (${screws.text}), et aucune ailleurs.`,
      'Visse les entretoises qui manquent à la main, puis un quart de tour avec un tournevis ou la douille fournie. Pas plus : le filetage du boîtier est fin.',
      'Range les vis par sachet ou dans une coupelle : vis de carte mère, vis d’alimentation et vis de SSD ne sont pas les mêmes.',
    ],
    screws: `Une entretoise par trou de la carte : ${screws.text} pour une carte ${board.size}.`,
    mistakes: ['Une entretoise en trop sous une zone sans trou : elle touche le dos de la carte et peut provoquer un court-circuit.', 'Oublier une entretoise : la carte plie quand on branche la mémoire ou la carte graphique.'],
    safety: ['Débranche tout : rien n’est encore sous tension, garde-le comme ça jusqu’à la dernière étape.', ESD],
  }

  const socket: AssemblyStep = {
    id: 'cpu',
    title: 'Le processeur dans son socket',
    action: 'inserer',
    where: `Pose la carte mère ${board.brand} ${board.name} à plat sur sa boîte en carton, jamais sur le sachet argenté. Le socket ${cpu.socket} est le grand carré près du haut de la carte. Le processeur ${cpu.brand} ${cpu.name} a un petit triangle doré dans un coin ; le socket a le même repère sur un de ses coins.`,
    how: pga
      ? [
          'Lève le levier du socket jusqu’à ce qu’il soit à la verticale.',
          'Tiens le processeur par les bords. Ses broches sont dessous : ne les touche pas.',
          'Aligne le triangle du processeur avec celui du socket, puis laisse-le descendre tout seul : il tombe dans les trous sans qu’on appuie.',
          'Rabaisse le levier jusqu’à son crochet. Une petite résistance est normale.',
        ]
      : [
          intel
            ? 'Appuie sur le levier et écarte-le pour le libérer, puis relève-le : la plaque de maintien se soulève avec lui.'
            : 'Appuie sur le levier et écarte-le pour le libérer : la plaque métallique se soulève.',
          'Laisse le cache plastique noir en place pour l’instant : il saute tout seul en refermant.',
          `Tiens le processeur par les bords. Aligne le triangle doré avec le repère du socket${intel ? ' et les deux encoches sur les ergots' : ''} : il n’y a qu’un sens possible.`,
          'Pose-le à plat, sans le faire glisser ni appuyer. Il doit reposer tout seul, bien à plat.',
          'Rabaisse la plaque, puis le levier sous son crochet. Ça demande un peu de force, c’est normal. Garde le cache plastique : on le remet si on renvoie la carte.',
        ],
    mistakes: [
      pga ? 'Processeur posé dans le mauvais sens et poussé : les broches du processeur se tordent.' : 'Processeur posé de travers puis la plaque refermée dessus : les broches du socket se tordent, et la carte mère part en réparation.',
      'Toucher les contacts ou laisser tomber le processeur dans le socket.',
    ],
    safety: [ESD, 'Aucune force sur le processeur lui-même : si ça coince, ressors-le et vérifie le triangle.'],
  }

  const slots = ram.sticks === 2 ? 'A2 et B2' : 'les 4 emplacements'
  const memory: AssemblyStep = {
    id: 'ram',
    title: 'La mémoire',
    action: 'clipser',
    where:
      ram.sticks === 2
        ? `Deux barrettes ${ram.type} : sur la plupart des cartes à 4 emplacements, elles vont en A2 et B2, le deuxième et le quatrième en partant du processeur. Le nom est écrit sur la carte, à côté de chaque emplacement ; le tableau du manuel fait foi.`
        : `Quatre barrettes ${ram.type} : elles remplissent les 4 emplacements, à droite du socket.`,
    how: [
      'Ouvre les loquets des emplacements choisis (d’un seul côté sur beaucoup de cartes, des deux côtés sur d’autres).',
      `Regarde l’encoche sous la barrette : elle n’est pas au milieu. Tourne la barrette pour qu’elle tombe face à l’ergot de l’emplacement. Une barrette ${ram.type} ne rentre que dans une carte ${ram.type}.`,
      'Pose-la droite, puis appuie fermement avec les deux pouces sur les deux bouts en même temps.',
      'Le loquet se referme tout seul avec un clic. S’il reste ouvert, la barrette n’est pas au fond.',
    ],
    mistakes: [`Deux barrettes côte à côte (A1 et A2) : elles tournent sur un seul canal, plus lentement. Utilise ${slots}.`, 'Barrette à moitié enfoncée : le PC ne démarre pas, ou ne voit que la moitié de la mémoire.'],
    safety: ['Tiens les barrettes par les côtés, sans toucher les contacts dorés.', 'Si ça résiste, vérifie le sens de l’encoche au lieu de forcer.'],
  }

  const drive: AssemblyStep = {
    id: 'ssd',
    title: 'Le SSD M.2',
    action: 'inserer',
    where: `L’emplacement M.2 est une petite prise horizontale entre le socket et la prise de la carte graphique, souvent sous un radiateur plat vissé. Le premier, le plus proche du processeur, est en général le plus rapide : c’est là que va le ${ssd.brand} ${ssd.name}.`,
    how: [
      'Dévisse le radiateur M.2 s’il y en a un. Il a souvent un film plastique sur son coussin thermique : retire-le.',
      'Présente le SSD incliné d’environ 30 degrés, étiquette vers le haut, encoche face à l’ergot de la prise.',
      'Glisse-le dans la prise jusqu’au bout : les contacts dorés ne doivent presque plus se voir.',
      'Rabaisse-le à plat contre son plot, puis fixe-le : petite vis, ou loquet qui pivote sur beaucoup de cartes récentes.',
      'Revisse le radiateur par-dessus.',
    ],
    screws: 'Une petite vis M.2 (souvent déjà sur la carte, ou dans le sachet de la carte mère), ou aucune avec un loquet.',
    mistakes: ['Oublier le film plastique du coussin thermique : le SSD chauffe et ralentit.', 'Serrer fort la petite vis : elle s’abîme vite. Elle doit seulement tenir le SSD à plat.'],
    safety: ['Ne plie pas le SSD pour le mettre à plat : il descend tout seul une fois au fond de la prise.'],
  }

  const coolingHow: string[] =
    cooler.type === 'fourni'
      ? [
          'Retourne le ventirad : la pâte thermique est déjà appliquée dessous (la couche grise). N’en rajoute pas.',
          'Retire le film de protection s’il y en a un.',
          'Pose-le bien à plat sur le processeur, puis fixe-le comme le dit sa notice (clips, vis sur la plaque arrière ou poussoirs). Serre les vis en croix, un peu à la fois.',
        ]
      : aio
        ? [
            `Fixe d’abord le radiateur de ${cooler.rad} mm et ses ventilateurs au boîtier (ici sous le toit), tuyaux vers le haut ou sur le côté, jamais avec la pompe plus haut que le radiateur.`,
            'Monte la fixation fournie pour ton socket autour du processeur, comme le dit la notice.',
            'Regarde sous la pompe : si la pâte thermique est déjà appliquée (couche grise), retire seulement le film. Sinon, mets une noisette de pâte de la taille d’un petit pois au centre du processeur.',
            'Pose la pompe à plat, puis serre ses vis en croix, un peu à la fois, jusqu’en butée.',
          ]
        : [
            'Monte la fixation fournie pour ton socket (plaque arrière, entretoises, barrettes) comme le dit la notice.',
            'Regarde sous le ventirad : si la pâte thermique est déjà appliquée (couche grise), n’en rajoute pas. Sinon, mets une noisette de la taille d’un petit pois au centre du processeur ; la pression l’étale.',
            'Retire le film plastique sous la base. On l’oublie souvent : il empêche la chaleur de passer.',
            'Pose le ventirad à plat, puis serre ses deux vis en alternant, un peu à la fois, jusqu’en butée.',
            'Clipse le ventilateur sur les ailettes, l’air soufflant vers l’arrière du boîtier.',
          ]
  const cooling: AssemblyStep = {
    id: 'refroidissement',
    title: aio ? 'Le watercooling' : 'Le refroidissement du processeur',
    action: 'visser',
    where: aio
      ? `Le watercooling ${cooler.brand} ${cooler.name} se pose une fois la carte mère dans le boîtier : le radiateur se visse au boîtier, la pompe sur le processeur.`
      : `${cooler.type === 'fourni' ? `Le ventirad fourni avec ton ${cpu.brand} ${cpu.name}` : `Le ${cooler.brand} ${cooler.name}`} se pose sur le processeur, carte mère encore sur sa boîte : on voit mieux les fixations.${cooler.type === 'air' ? ` Il fait ${cooler.height} mm de haut, le boîtier en accepte ${box.coolerMax} : ${cooler.height <= box.coolerMax ? 'ça passe.' : 'il ne rentrera pas, change l’un des deux avant d’acheter.'}` : ''}`,
    how: coolingHow,
    screws: aio ? 'Les vis du radiateur et de la pompe sont dans la boîte du watercooling, pas dans celle du boîtier.' : 'Les vis de fixation sont dans la boîte du refroidissement.',
    plugs: aio
      ? ['Pompe sur la prise AIO_PUMP (ou PUMP_FAN) de la carte mère, ou sur l’alimentation par une prise SATA si la notice le dit.', 'Ventilateurs du radiateur sur CPU_FAN, ou CPU_OPT avec un câble en Y.']
      : ['Câble du ventilateur sur la prise CPU_FAN, en haut de la carte près du socket. Sans elle, beaucoup de cartes refusent de démarrer ou affichent une alerte.'],
    mistakes: ['Laisser le film plastique sous la base.', 'Trop de pâte : elle déborde sur les bords du socket. Un petit pois suffit.', 'Serrer une vis à fond avant l’autre : la base se pose de travers.'],
    safety: ['Ne tourne pas le ventirad une fois posé : la pâte se déplace. S’il faut le reposer, nettoie et remets de la pâte.'],
  }

  const fitting: AssemblyStep = {
    id: 'carte',
    title: 'La carte mère dans le boîtier',
    action: 'visser',
    where: `Elle se pose sur les entretoises, ses prises arrière (USB, réseau, son) face à l’ouverture rectangulaire au dos du boîtier.`,
    how: [
      'Si la carte n’a pas son cache arrière déjà fixé, clipse d’abord la plaque métallique fournie dans l’ouverture du boîtier, de l’intérieur, dans le bon sens (les trous suivent les prises).',
      'Tiens la carte par le ventirad et un bord, inclinée, les prises arrière en premier, puis pose-la à plat sur les entretoises.',
      'Fais-la glisser vers l’arrière pour que les prises sortent bien par les trous, et que chaque trou de la carte tombe sur une entretoise.',
      'Visse en croix : d’abord deux vis opposées sans serrer, puis toutes les autres, puis serre à la main, sans forcer.',
    ],
    screws: `${screws.text} pour une carte ${board.size}, une par entretoise. Ce sont les vis à tête large du sachet du boîtier.`,
    mistakes: ['Une languette du cache arrière qui rentre dans une prise USB ou réseau : la prise ne marche plus. Regarde par l’arrière avant de visser.', 'Serrer trop fort : la carte se déforme.'],
    safety: ['Ne pose pas la carte en appuyant sur le ventirad pour la faire glisser.'],
  }

  const power: AssemblyStep = {
    id: 'alim',
    title: 'L’alimentation',
    action: 'visser',
    where: `L’alimentation ${psu.brand} ${psu.name} (${psu.watts} W) va en bas, à l’arrière, sous le cache prévu pour elle. Sa prise secteur et son interrupteur sortent par l’ouverture du dos.`,
    how: [
      'Regarde le dessous du boîtier : s’il est ajouré, avec un filtre et des pieds, ventilateur de l’alimentation vers le bas. S’il est plein, ou si le PC est posé sur la moquette, ventilateur vers le haut.',
      psu.modular ? 'Alimentation modulaire : branche d’abord sur elle les seuls câbles utiles (carte mère, processeur, carte graphique), c’est plus simple avant de la glisser.' : 'Ses câbles sont fixés : fais-les passer vers l’avant, sous le cache.',
      'Glisse-la jusqu’au dos du boîtier.',
      'Visse-la par l’arrière, un coin après l’autre.',
    ],
    screws: '4 vis à pas large (gros filetage), au dos du boîtier.',
    mistakes: ['Ventilateur collé à un fond plein : l’alimentation chauffe.', 'Interrupteur en position I pendant le montage : laisse-le sur O.'],
    safety: ['N’ouvre jamais une alimentation : ses condensateurs gardent une charge dangereuse même débranchée.'],
  }

  const graphics: AssemblyStep = discrete
    ? {
        id: 'gpu',
        title: 'La carte graphique',
        action: 'clipser',
        where: `La ${gpu.brand} ${gpu.name} (${gpu.length} mm) va dans la prise PCI Express x16 la plus haute, la longue prise renforcée sous le processeur.`,
        how: [
          'Au dos du boîtier, retire les caches métalliques en face de cette prise : autant que la carte prend d’emplacements, souvent 2 ou 3 selon son épaisseur.',
          'Ouvre le loquet au bout de la prise (on le pousse vers le bas ou sur le côté selon les cartes).',
          'Présente la carte à l’horizontale, plaque métallique contre le dos du boîtier, contacts au-dessus de la prise.',
          'Appuie bien à plat jusqu’au clic du loquet.',
          'Visse la plaque au boîtier.',
        ],
        screws: 'Une vis par emplacement pris, souvent 2 ou 3, à l’arrière (les vis des caches retirés).',
        mistakes: ['Carte posée dans la deuxième prise, plus lente sur beaucoup de cartes mères.', 'Loquet resté ouvert : la carte ressort à moitié et l’image ne vient pas.'],
        safety: ['Pour la ressortir plus tard : ouvre d’abord le loquet, jamais en tirant.', gpu.length >= 300 ? 'Carte longue et lourde : si un support est fourni, monte-le pour qu’elle ne penche pas.' : 'Tiens la carte par les bords, pas par le ventilateur.'],
      }
    : {
        id: 'gpu',
        title: 'Pas de carte graphique',
        action: 'verifier',
        where: `Ton processeur ${cpu.name} affiche l’image lui-même : la prise PCI Express x16 reste libre, pour une carte graphique plus tard.`,
        how: ['Laisse les caches métalliques à l’arrière du boîtier.', 'L’écran se branchera sur la sortie vidéo de la carte mère (HDMI ou DisplayPort), au dos.'],
        mistakes: ['Brancher l’écran ailleurs que sur la carte mère : il n’y a pas d’autre sortie vidéo.'],
        safety: ['Rien à forcer ici.'],
      }

  const gpuPlug = plugs === 0 ? 'Elle ne demande pas de câble en plus : le port PCI Express lui suffit.' : `Branche-la : au moins ${plugs} prise${plugs > 1 ? 's' : ''} PCIe 8 broches (6+2), ou une seule prise 12V-2x6 sur certaines cartes récentes. Utilise un câble par prise, pas le même câble en Y pour deux, et enfonce jusqu’au clic.`
  const cables: AssemblyStep = {
    id: 'cables',
    title: 'Les câbles d’alimentation',
    action: 'brancher',
    where: 'Trois prises : la large prise 24 broches au bord droit de la carte mère, la prise 8 broches du processeur en haut à gauche, et celles de la carte graphique.',
    how: [
      'Passe les câbles par les trous à joint caoutchouc du fond, depuis l’arrière.',
      'Prise 24 broches : son crochet face au crochet de la prise. Enfonce jusqu’au clic, en tenant la carte de l’autre main.',
      'Prise processeur 8 broches (souvent deux morceaux de 4 marqués CPU) : à faire avant la carte graphique ou le ventirad si la place manque. Si la carte a une deuxième prise processeur, elle n’est utile qu’aux gros processeurs : regarde le manuel.',
      discrete ? gpuPlug : 'Pas de carte graphique : pas de câble PCIe.',
    ],
    plugs: [
      'ATX 24 broches : carte mère.',
      'EPS 8 broches (4+4), marqué CPU : processeur. À ne pas confondre avec le PCIe 8 broches (6+2) de la carte graphique, qui a une autre forme.',
      ...(discrete && plugs > 0 ? ['PCIe 8 broches ou 12V-2x6 : carte graphique. Pas d’espace entre la prise et la carte, pas de pliure serrée près de la prise (garde environ 3 cm droits).'] : []),
    ],
    mistakes: ['Prise à moitié enfoncée : le PC s’éteint, ou la prise chauffe. Pour la 12V-2x6, aucun jour ne doit rester.', 'Câble PCIe mis dans la prise processeur, ou l’inverse : ils se ressemblent. Lis ce qui est écrit dessus.'],
    safety: ['Tout reste débranché du secteur pendant ce temps.', 'Utilise seulement les câbles de ton alimentation : ceux d’une autre marque peuvent avoir un autre câblage côté alimentation.'],
  }

  const front: AssemblyStep = {
    id: 'facade',
    title: 'Ventilateurs et façade',
    action: 'brancher',
    where: 'Le long du bord bas de la carte mère : la façade (bouton, voyants), l’USB, le son. Les ventilateurs du boîtier vont sur les prises CHA_FAN ou SYS_FAN.',
    how: [
      `Ventilateurs du boîtier (${box.fans} fournis) : chacun sur une prise CHA_FAN ou SYS_FAN, ou sur le petit hub du boîtier s’il en a un.`,
      'Façade (F_PANEL ou JFP1) : les petits fils POWER SW, RESET SW, POWER LED et HDD LED suivent le schéma du manuel. Les boutons marchent dans les deux sens ; les voyants ont un + et un -.',
      'USB 3 : la grosse prise à 19 broches, avec son détrompeur. USB-C de façade : la petite prise plate, très fragile, à enfoncer bien droite.',
      'Son de façade : prise HD_AUDIO, dans le coin en bas à gauche.',
    ],
    plugs: [
      'Lumières : ARGB 5 V a 3 fils dans une prise à 4 places dont une bouchée (ARGB, ADD_HEADER, JRAINBOW). RGB 12 V a 4 broches en ligne (RGB, JRGB). Ne les intervertis jamais : ça peut griller les lumières ou la carte mère.',
      ...(glow ? ['Ta config a des lumières : regarde l’étiquette de chaque câble avant de le brancher.'] : []),
    ],
    mistakes: ['Prise USB 3 enfoncée de travers : les broches se tordent.', 'Voyant branché à l’envers : il ne s’allume pas, mais rien ne casse. Retourne la prise.'],
    safety: ['Les prises de façade sont petites : branche-les avec la lampe du téléphone, sans forcer.'],
  }

  const tidy: AssemblyStep = {
    id: 'rangement',
    title: 'Ranger les câbles',
    action: 'ranger',
    where: 'Derrière le fond de la carte mère, entre lui et le panneau plein. Le boîtier est masqué pour qu’on voie cet espace.',
    how: [
      'Regroupe les câbles par trajet et attache-les aux points d’ancrage avec des colliers ou des bandes scratch.',
      psu.modular ? 'Les câbles modulaires inutiles restent dans leur sachet.' : 'Les câbles inutilisés se rangent sous le cache de l’alimentation.',
      'Laisse un peu de mou près de chaque prise : un câble tendu tire sur la prise.',
      'Vérifie que le panneau arrière se referme sans forcer.',
    ],
    mistakes: ['Un câble qui touche un ventilateur : bruit, puis pale cassée.', 'Collier serré au point d’écraser les câbles : coupe-le et remets-le plus lâche.'],
    safety: ['Coupe les bouts des colliers ras, sans entailler les câbles.'],
  }

  const checks: AssemblyStep = {
    id: 'verifs',
    title: 'Vérifications avant le premier démarrage',
    action: 'verifier',
    where: 'Tout le PC, vitre remise. Le premier démarrage peut être long : la carte mère teste la mémoire, parfois plusieurs minutes avec la DDR5, écran noir compris.',
    how: [
      'Prise 24 broches et prise processeur enfoncées jusqu’au clic.',
      discrete && plugs > 0 ? 'Câbles de la carte graphique au fond, sans jour.' : 'Rien branché sur la prise PCI Express vide.',
      'Barrettes au fond, loquets fermés.',
      'Film plastique retiré sous le refroidissement, ventilateur ou pompe branché.',
      discrete ? 'Câble de l’écran sur la carte graphique, pas sur les prises vidéo de la carte mère.' : 'Câble de l’écran sur la sortie vidéo de la carte mère.',
      'Cordon secteur branché, interrupteur de l’alimentation sur I, puis bouton de façade.',
    ],
    mistakes: ['Écran branché sur la carte mère alors qu’il y a une carte graphique : écran noir alors que tout marche.', 'Débrancher pendant le long premier démarrage : laisse-le finir.'],
    safety: ['Si rien ne s’allume, coupe l’interrupteur, débranche, puis revérifie les prises une à une. Beaucoup de cartes ont des voyants (CPU, DRAM, VGA, BOOT) qui montrent où ça bloque.'],
  }

  // Le radiateur d'un watercooling se visse au boîtier : la carte mère y entre avant lui.
  return aio ? [boitier, socket, memory, drive, fitting, cooling, power, graphics, cables, front, tidy, checks] : [boitier, socket, memory, drive, cooling, fitting, power, graphics, cables, front, tidy, checks]
}

/** « Étape 3 sur 12, 9 restantes. » */
export const progressText = (index: number, total = ASSEMBLY_STEPS) => {
  const left = total - index - 1
  return left === 0 ? t('asm.progressLast', { i: index + 1, total }) : t('asm.progressLeft', { i: index + 1, total, n: left })
}
