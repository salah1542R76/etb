import type { Section } from '../core/credits'
import type { Game } from '../core/games'
import type { Lesson } from '../core/lessons'
import type { Category, Kind, Store, Style } from '../core/model'

/**
 * English versions of the long, structured texts whose French lives next to the code that uses them.
 * Each map is typed on the French shape: a missing entry fails `tsc`.
 */

export const LESSONS_EN: Record<Kind, Lesson> = {
  cpu: {
    title: 'Processor',
    role: 'It does all the computing: Windows, games, software.',
    image: 'It is the head chef: it decides and starts every dish.',
    look: 'The number of cores for work, the speed of each core for gaming.',
  },
  cooler: {
    title: 'Cooling',
    role: 'It carries the heat away from the processor, otherwise the processor slows down.',
    image: 'The extractor hood above the stove.',
    look: 'Enough capacity for your processor, and little noise.',
  },
  board: {
    title: 'Motherboard',
    role: 'It connects every part and hands out the power.',
    image: 'The countertop where everything plugs in.',
    look: 'Établi checks that it takes your processor. Wi-Fi is up to you.',
  },
  ram: {
    title: 'Memory',
    role: 'It keeps at hand what you are using right now.',
    image: 'The free space on the countertop: the more there is, the more you can do at once.',
    look: '16 GB for gaming, 32 GB to be comfortable, 64 GB for creative work.',
  },
  gpu: {
    title: 'Graphics card',
    role: 'It draws the images, especially in games.',
    image: 'The artist who paints every frame, dozens of times per second.',
    look: 'Its power for your screen, and its memory for recent games.',
  },
  ssd: {
    title: 'SSD',
    role: 'It stores Windows, your games and your files, even when switched off.',
    image: 'The pantry: big enough to store everything, fast to get everything out.',
    look: '1 TB to start, 2 TB if you keep a lot of games.',
  },
  psu: {
    title: 'Power supply',
    role: 'It converts the power from the wall socket and feeds every part.',
    image: 'The electricity meter of the house.',
    look: 'Enough watts and a reputable brand: it is what protects everything else.',
  },
  case: {
    title: 'Case',
    role: 'It holds the parts, protects them and lets the air through.',
    image: 'The walls and windows of the kitchen.',
    look: 'Room for your graphics card, good airflow, and the style.',
  },
}

export const GEAR_LESSONS_EN: Record<Category, Lesson> = {
  ecran: {
    title: 'Monitor',
    role: 'It shows the picture. It is what you look at all day.',
    image: 'The window of the PC.',
    look: 'The size, the sharpness, and the number of frames per second.',
  },
  clavier: {
    title: 'Keyboard',
    role: 'It is for typing and for controlling games.',
    image: 'The piano of the PC: the feel changes everything.',
    look: 'The feel, the size, and a French AZERTY layout.',
  },
  souris: {
    title: 'Mouse',
    role: 'It points and clicks. In games, it aims.',
    image: 'Your pen.',
    look: 'The weight, the shape in your hand, wired or not.',
  },
  tapis: {
    title: 'Mouse pad',
    role: 'It gives the mouse an even surface.',
    image: 'The tablecloth on the table.',
    look: 'The size: large enough for the keyboard and the mouse.',
  },
  casque: {
    title: 'Headset',
    role: 'It plays the game sound and often has a microphone.',
    image: 'Your bubble.',
    look: 'Comfort over several hours first, then the sound.',
  },
  micro: {
    title: 'Microphone',
    role: 'It picks up your voice more cleanly than a headset.',
    image: 'Your voice on the radio.',
    look: 'That it hears your voice and not your keyboard.',
  },
  webcam: {
    title: 'Webcam',
    role: 'It films you for calls and streams.',
    image: 'A small eye on top of the screen.',
    look: 'The sharpness, and the picture in low light.',
  },
  enceintes: {
    title: 'Speakers',
    role: 'They fill the room with sound.',
    image: 'The hi-fi system of the desk.',
    look: 'The size on the desk, the bass, Bluetooth.',
  },
  bureau: {
    title: 'Desk',
    role: 'It carries everything else.',
    image: 'The floor of your setup.',
    look: 'The width, the stability, and adjustable height if possible.',
  },
  chaise: {
    title: 'Chair',
    role: 'It supports your back for hours.',
    image: 'The seat for a long journey.',
    look: 'Lower back support and adjustable armrests.',
  },
  bras: {
    title: 'Monitor arm',
    role: 'It holds the screen up and frees the desk.',
    image: 'An arm that holds the screen at the right height.',
    look: 'The screen size and weight it accepts.',
  },
  lampe: {
    title: 'Light',
    role: 'It lights the desk or sets the mood.',
    image: 'The night light of the setup.',
    look: 'No glare on the screen, and adjustable light.',
  },
}

export const STORE_EN: Record<Store, { kind: string; advice: string }> = {
  amazon: { kind: 'New', advice: 'Pick “Ships from and sold by Amazon”: returns are simpler.' },
  leboncoin: { kind: 'Used', advice: 'Ask for a photo of the part running, pay through the site or in person, never by bank transfer.' },
  aliexpress: { kind: 'New, imported', advice: 'Check the delivery time, the seller rating and whether taxes are included. The warranty is often shorter.' },
}

export const STYLE_EN: Record<Style, string> = { noir: 'Black', blanc: 'White', rgb: 'Full RGB', sobre: 'Clean and minimal', gaming: 'Aggressive gaming', premium: 'Premium' }

export const PANEL_EN = { ips: 'IPS', va: 'VA', tn: 'TN', oled: 'OLED or QD-OLED', miniled: 'Mini-LED' } as const

export const SECTION_EN: Record<Section, string> = { pc: 'The PC', peripheriques: 'Monitor and peripherals', confort: 'Desk and comfort' }

/** Preset names and hints, by preset id. */
export const PRESET_EN: Record<string, { label: string; hint: string }> = {
  fortnite: { label: 'Competitive Fortnite PC, 240 FPS', hint: '€1,100, 1080p, 240 Hz screen' },
  cs2: { label: 'Competitive CS2 PC', hint: '€1,200, 1080p, 240 Hz screen' },
  valorant: { label: 'Competitive Valorant PC', hint: '€900, 1080p, 240 Hz screen' },
  fhd: { label: '1080p gaming PC', hint: '€900, 1080p' },
  qhd: { label: '1440p gaming PC', hint: '€1,400, 1440p' },
  uhd: { label: '4K gaming PC', hint: '€2,200, 4K' },
  stream: { label: 'Streaming PC', hint: '€1,800, Nvidia, 1080p' },
  look: { label: 'Gaming PC, looks first', hint: '€1,800, all white, 1440p' },
  top: { label: 'High-end PC', hint: '€3,000, 4K, 32 GB, 2 TB' },
  malin: { label: 'Smart budget', hint: '€850, 1080p, used parts' },
  calme: { label: 'Quiet', hint: '€1,900, discreet' },
  rendu: { label: '3D rendering', hint: '€2,400, 32 GB' },
  creation: { label: 'Creative work', hint: '€2,800, 2 TB' },
  bureau: { label: 'Studies', hint: '€500, simple' },
}

/** What weighs on the machine in each game, why there is no figure, and what makes the figures less certain. */
export const GAME_EN: Record<string, Partial<Pick<Game, 'load' | 'caveat' | 'noData'>>> = {
  bf6: { load: 'Large maps and destruction: the graphics card works hard, and so does the processor in big matches.' },
  arcraiders: { load: 'Well optimized at low and medium settings; the highest setting adds ray tracing, which is expensive.' },
  bo7: {
    load: 'Fast without ray tracing; with it, even big cards struggle. Warzone runs on the same engine.',
    caveat: 'Measurements at 1080p only, without ray tracing: at 1440p and 4K the figures are derived.',
  },
  mhwilds: { load: 'Heavy on the graphics card and on the processor: even a very powerful PC tops out around 150 frames per second.' },
  minecraft: {
    noData: 'No comparable published test without ray tracing. Without mods, the game depends mostly on the processor and the render distance.',
    load: 'Light at normal settings: the processor matters mostly with mods and long render distances.',
  },
  fortnite: {
    caveat: 'Measurements from 2024, all with upscaling (DLSS or TSR) and Lumen. The low and ultra settings are derived, and the processor limit is a rough estimate.',
    load: 'Smooth on almost anything at low settings; the very high settings with ray tracing need a big card.',
  },
  cs2: {
    load: 'Limited by the processor: a mid-range card is enough, a good processor changes everything.',
    caveat: 'The processor limit comes from a different test (TechSpot) than the card measurements (Notebookcheck): it is not the same scene.',
  },
  valorant: {
    noData: 'The only readable measurements date from 2020, before the game moved to Unreal Engine 5 in July 2025, and they hit the limits of the processors of the time.',
    load: 'Very light: even a small PC goes well beyond 144 frames per second.',
  },
  apex: {
    load: 'Balanced between card and processor; big fights load the processor.',
    caveat: 'Only one card measured, in 2020. The processor limit is a rough estimate, with no published test.',
  },
  warzone: {
    load: 'The large map weighs on the graphics card at high resolution and on the processor at 1080p.',
    noData: 'No recent readable test: the only one dates from Warzone 2.0 (2022), on an engine replaced since. Black Ops 7 shares its current engine.',
  },
  cod: { load: 'Very demanding on graphics memory and on the processor.' },
  gta5: {
    load: 'Old but demanding at maximum settings: the city weighs on the graphics card and the processor.',
    caveat: 'Only one card measured (RTX 5060, recent test bench): a wider estimate, and no figure for cards that are very different.',
  },
  gta6: {
    noData: 'Released on consoles on 19/11/2026. No PC version announced, so no measurement.',
    load: 'Announced on consoles: no PC version announced, so no published measurement.',
  },
  cyberpunk: { load: 'One of the games that asks the most of the graphics card, especially with ray tracing.' },
  eldenring: {
    load: 'Capped at 60 frames per second by the game itself, even on a very powerful PC.',
    caveat: 'Measurements taken mostly in 2022, on entry-level and mid-range cards. The game is capped at 60 frames per second.',
  },
  rdr2: {
    load: 'Very heavy at high settings, especially in 4K: a vast landscape to compute.',
    caveat: 'Measurements taken since 2019, mostly on older cards; the game has been updated since.',
  },
  rocketleague: {
    load: 'Light: the game is capped at 250 frames per second, and most cards reach it.',
    caveat: 'Two older cards measured (averages from the Notebookcheck database), but the game’s 250 frames per second cap is well known.',
  },
}
