import type { AssemblyStep } from '../core/assembly'
import type { BuildParts } from '../core/model'

/**
 * English version of the twelve assembly steps (French source: src/core/assembly.ts, same sources and checks).
 * Same ids, actions, order and number of gestures as the French; tests/i18n.test.ts compares both for many builds.
 */

const boardScrewsEn = (size: BuildParts['board']['size']) => (size === 'ATX' ? '9 screws' : '6 to 8 screws depending on the model')

/** Minimum 8-pin PCIe plugs: 75 W from the slot, 150 W per plug (PCI Express CEM spec). Same formula as the French and the scene. */
const plugsFor = (watts: number) => Math.max(0, Math.ceil((watts - 75) / 150))

const ESD = 'Before touching a part, touch an unpainted metal part of the case to discharge static electricity. Work on a table, not on a carpet.'

export function assemblyStepsEn(parts: BuildParts): AssemblyStep[] {
  const { board, cpu, ram, ssd, cooler, gpu, psu } = parts
  const box = parts.case
  const screws = boardScrewsEn(board.size)
  const aio = cooler.type === 'aio'
  const discrete = gpu.vendor !== 'integre'
  const intel = cpu.vendor === 'intel'
  const pga = cpu.socket === 'AM4'
  const plugs = plugsFor(gpu.watts)
  const glow = box.rgb || cooler.rgb || ram.rgb || board.rgb

  const boitier: AssemblyStep = {
    id: 'boitier',
    title: 'Prepare the case',
    action: 'visser',
    where: `Lay the ${box.brand} ${box.name} case on its side, glass side up. Remove the glass and the back panel, then take out the bag of screws stored inside. The standoffs are the small brass posts that hold the motherboard a few millimeters above the metal.`,
    how: [
      `Find the holes in the tray that match an ${board.size} board: many cases already have their standoffs screwed in, often marked with a letter or the form factor.`,
      `Hold the bare motherboard over the tray to compare: you need a standoff under every hole of the board (${screws}), and none anywhere else.`,
      'Screw in the missing standoffs by hand, then a quarter turn with a screwdriver or the supplied socket. No more: the thread in the case is fine.',
      'Sort the screws by bag or in a small bowl: motherboard screws, power supply screws and SSD screws are not the same.',
    ],
    screws: `One standoff per hole in the board: ${screws} for an ${board.size} board.`,
    mistakes: ['An extra standoff under an area with no hole: it touches the back of the board and can cause a short circuit.', 'A missing standoff: the board bends when you plug in the memory or the graphics card.'],
    safety: ['Unplug everything: nothing is powered yet, keep it that way until the last step.', ESD],
  }

  const socket: AssemblyStep = {
    id: 'cpu',
    title: 'The processor in its socket',
    action: 'inserer',
    where: `Lay the ${board.brand} ${board.name} motherboard flat on its cardboard box, never on the silver anti-static bag. The ${cpu.socket} socket is the large square near the top of the board. The ${cpu.brand} ${cpu.name} processor has a small gold triangle in one corner; the socket has the same mark on one of its corners.`,
    how: pga
      ? [
          'Raise the socket lever until it is vertical.',
          'Hold the processor by its edges. Its pins are underneath: do not touch them.',
          'Line up the triangle on the processor with the one on the socket, then let it drop in on its own: it falls into the holes without any pressing.',
          'Lower the lever back under its hook. A little resistance is normal.',
        ]
      : [
          intel
            ? 'Press the lever and push it sideways to release it, then lift it: the retention plate rises with it.'
            : 'Press the lever and push it sideways to release it: the metal plate lifts up.',
          'Leave the black plastic cover in place for now: it pops off by itself when you close the plate.',
          `Hold the processor by its edges. Line up the gold triangle with the mark on the socket${intel ? ' and the two notches with the keys' : ''}: it only fits one way.`,
          'Set it down flat, without sliding it or pressing. It should sit flat on its own.',
          'Lower the plate, then the lever under its hook. It takes a bit of force, that is normal. Keep the plastic cover: it goes back on if you ever return the board.',
        ],
    mistakes: [
      pga ? 'Processor placed the wrong way round and pushed in: the processor pins bend.' : 'Processor placed crooked, then the plate closed on it: the socket pins bend, and the motherboard goes in for repair.',
      'Touching the contacts, or dropping the processor into the socket.',
    ],
    safety: [ESD, 'No force on the processor itself: if it catches, take it out and check the triangle.'],
  }

  const slots = ram.sticks === 2 ? 'A2 and B2' : 'all 4 slots'
  const memory: AssemblyStep = {
    id: 'ram',
    title: 'The memory',
    action: 'clipser',
    where:
      ram.sticks === 2
        ? `Two ${ram.type} sticks: on most boards with 4 slots, they go in A2 and B2, the second and fourth slots counting from the processor. The name is printed on the board next to each slot; the table in the manual has the final say.`
        : `Four ${ram.type} sticks: they fill all 4 slots, to the right of the socket.`,
    how: [
      'Open the latches of the chosen slots (on one side only on many boards, on both sides on others).',
      `Look at the notch under the stick: it is not in the middle. Turn the stick so it lines up with the key in the slot. A ${ram.type} stick only fits a ${ram.type} board.`,
      'Set it straight, then press firmly with both thumbs on both ends at the same time.',
      'The latch closes by itself with a click. If it stays open, the stick is not fully seated.',
    ],
    mistakes: [`Two sticks side by side (A1 and A2): they run on a single channel, more slowly. Use ${slots}.`, 'A half-seated stick: the PC does not boot, or only sees half of the memory.'],
    safety: ['Hold the sticks by their sides, without touching the gold contacts.', 'If it resists, check which way the notch faces instead of forcing it.'],
  }

  const drive: AssemblyStep = {
    id: 'ssd',
    title: 'The M.2 SSD',
    action: 'inserer',
    where: `The M.2 slot is a small horizontal connector between the socket and the graphics card slot, often under a flat screwed-on heatsink. The first one, closest to the processor, is usually the fastest: that is where the ${ssd.brand} ${ssd.name} goes.`,
    how: [
      'Unscrew the M.2 heatsink if there is one. Its thermal pad often has a plastic film on it: peel it off.',
      'Hold the SSD at an angle of about 30 degrees, label up, notch facing the key in the connector.',
      'Slide it into the connector all the way: the gold contacts should be almost hidden.',
      'Press it down flat against its post, then secure it: a small screw, or a latch that turns on many recent boards.',
      'Screw the heatsink back on top.',
    ],
    screws: 'One small M.2 screw (often already on the board, or in the motherboard bag), or none with a latch.',
    mistakes: ['Forgetting the plastic film on the thermal pad: the SSD overheats and slows down.', 'Overtightening the small screw: it strips easily. It only needs to hold the SSD flat.'],
    safety: ['Do not bend the SSD to lay it flat: it goes down by itself once fully in the connector.'],
  }

  const coolingHow: string[] =
    cooler.type === 'fourni'
      ? [
          'Turn the cooler over: the thermal paste is already applied underneath (the gray layer). Do not add more.',
          'Remove the protective film if there is one.',
          'Set it flat on the processor, then fasten it as its instructions say (clips, screws into the backplate or push pins). Tighten the screws in a cross pattern, a little at a time.',
        ]
      : aio
        ? [
            `First fasten the ${cooler.rad} mm radiator and its fans to the case (here under the top panel), tubes up or to the side, never with the pump higher than the radiator.`,
            'Fit the mounting hardware supplied for your socket around the processor, as the instructions say.',
            'Look under the pump: if the thermal paste is already applied (gray layer), just remove the film. Otherwise, put a pea-sized dot of paste in the center of the processor.',
            'Set the pump flat, then tighten its screws in a cross pattern, a little at a time, until they stop.',
          ]
        : [
            'Fit the mounting hardware supplied for your socket (backplate, standoffs, brackets) as the instructions say.',
            'Look under the cooler: if the thermal paste is already applied (gray layer), do not add more. Otherwise, put a pea-sized dot in the center of the processor; the pressure spreads it.',
            'Remove the plastic film under the base. It is often forgotten: it stops the heat from getting through.',
            'Set the cooler flat, then tighten its two screws alternately, a little at a time, until they stop.',
            'Clip the fan onto the fins, blowing toward the back of the case.',
          ]
  const cooling: AssemblyStep = {
    id: 'refroidissement',
    title: aio ? 'The AIO liquid cooler' : 'The processor cooler',
    action: 'visser',
    where: aio
      ? `The ${cooler.brand} ${cooler.name} AIO goes in once the motherboard is in the case: the radiator screws to the case, the pump onto the processor.`
      : `${cooler.type === 'fourni' ? `The cooler that comes with your ${cpu.brand} ${cpu.name}` : `The ${cooler.brand} ${cooler.name}`} mounts on the processor while the motherboard is still on its box: the mounting points are easier to see.${cooler.type === 'air' ? ` It is ${cooler.height} mm tall and the case takes up to ${box.coolerMax} mm: ${cooler.height <= box.coolerMax ? 'it fits.' : 'it will not fit, change one of the two before buying.'}` : ''}`,
    how: coolingHow,
    screws: aio ? 'The radiator and pump screws are in the AIO box, not in the case box.' : 'The mounting screws are in the cooler box.',
    plugs: aio
      ? ['Pump on the AIO_PUMP (or PUMP_FAN) header of the motherboard, or on the power supply through a SATA plug if the instructions say so.', 'Radiator fans on CPU_FAN, or on CPU_OPT with a Y-splitter cable.']
      : ['Fan cable on the CPU_FAN header, at the top of the board near the socket. Without it, many boards refuse to boot or show a warning.'],
    mistakes: ['Leaving the plastic film under the base.', 'Too much paste: it spills over the edges of the socket. A pea is enough.', 'Tightening one screw all the way before the other: the base sits crooked.'],
    safety: ['Do not twist the cooler once it is seated: the paste moves. If you have to reseat it, clean it and apply fresh paste.'],
  }

  const fitting: AssemblyStep = {
    id: 'carte',
    title: 'The motherboard in the case',
    action: 'visser',
    where: 'It sits on the standoffs, with its rear connectors (USB, network, audio) facing the rectangular opening at the back of the case.',
    how: [
      'If the board does not have its I/O shield already attached, first clip the supplied metal plate into the case opening, from the inside, the right way round (the holes follow the connectors).',
      'Hold the board by the cooler and one edge, tilted, rear connectors first, then lay it flat on the standoffs.',
      'Slide it toward the back so the connectors come out through the holes and every hole in the board lines up with a standoff.',
      'Screw in a cross pattern: first two opposite screws without tightening, then all the others, then tighten by hand, without forcing.',
    ],
    screws: `${screws} for an ${board.size} board, one per standoff. They are the wide-head screws from the case bag.`,
    mistakes: ['A tab of the I/O shield slipping into a USB or network port: the port stops working. Look from the back before screwing.', 'Overtightening: the board warps.'],
    safety: ['Do not press on the cooler to slide the board into place.'],
  }

  const power: AssemblyStep = {
    id: 'alim',
    title: 'The power supply',
    action: 'visser',
    where: `The ${psu.brand} ${psu.name} power supply (${psu.watts} W) goes at the bottom rear, under the shroud made for it. Its power socket and switch come out through the opening at the back.`,
    how: [
      'Look at the bottom of the case: if it is vented, with a filter and feet, mount the power supply fan facing down. If it is solid, or if the PC sits on carpet, fan facing up.',
      psu.modular ? 'Modular power supply: first plug in only the cables you need (motherboard, processor, graphics card); it is easier before sliding it in.' : 'Its cables are fixed: route them toward the front, under the shroud.',
      'Slide it all the way to the back of the case.',
      'Screw it in from the back, one corner after the other.',
    ],
    screws: '4 coarse-thread screws, at the back of the case.',
    mistakes: ['Fan pressed against a solid bottom: the power supply overheats.', 'Switch set to I during the build: leave it on O.'],
    safety: ['Never open a power supply: its capacitors hold a dangerous charge even when unplugged.'],
  }

  const graphics: AssemblyStep = discrete
    ? {
        id: 'gpu',
        title: 'The graphics card',
        action: 'clipser',
        where: `The ${gpu.brand} ${gpu.name} (${gpu.length} mm) goes in the top PCI Express x16 slot, the long reinforced slot below the processor.`,
        how: [
          'At the back of the case, remove the metal covers in front of that slot: as many as the card takes up, often 2 or 3 depending on its thickness.',
          'Open the latch at the end of the slot (push it down or to the side, depending on the board).',
          'Hold the card level, metal bracket against the back of the case, contacts above the slot.',
          'Press down evenly until the latch clicks.',
          'Screw the bracket to the case.',
        ],
        screws: 'One screw per slot taken, often 2 or 3, at the back (the screws from the covers you removed).',
        mistakes: ['Card placed in the second slot, slower on many motherboards.', 'Latch left open: the card pops halfway out and there is no picture.'],
        safety: ['To take it out later: open the latch first, never pull.', gpu.length >= 300 ? 'Long, heavy card: if a support bracket is supplied, fit it so the card does not sag.' : 'Hold the card by its edges, not by the fan.'],
      }
    : {
        id: 'gpu',
        title: 'No graphics card',
        action: 'verifier',
        where: `Your ${cpu.name} processor has built-in graphics: the PCI Express x16 slot stays free for a graphics card later.`,
        how: ['Leave the metal covers at the back of the case.', 'The monitor will plug into the motherboard video output (HDMI or DisplayPort), at the back.'],
        mistakes: ['Plugging the monitor in anywhere other than the motherboard: there is no other video output.'],
        safety: ['Nothing to force here.'],
      }

  const gpuPlug =
    plugs === 0
      ? 'It needs no extra cable: the PCI Express slot is enough.'
      : `Plug it in: at least ${plugs} 8-pin (6+2) PCIe plug${plugs > 1 ? 's' : ''}, or a single 12V-2x6 plug on some recent cards. Use one cable per plug, not the same Y cable for two, and push in until it clicks.`
  const cables: AssemblyStep = {
    id: 'cables',
    title: 'The power cables',
    action: 'brancher',
    where: 'Three connectors: the wide 24-pin connector on the right edge of the motherboard, the 8-pin processor connector at the top left, and the graphics card connectors.',
    how: [
      'Route the cables through the rubber grommets in the tray, from the back.',
      '24-pin connector: its clip facing the clip on the socket. Push in until it clicks, holding the board with your other hand.',
      '8-pin processor connector (often two 4-pin halves marked CPU): do it before the graphics card or the cooler if space is tight. If the board has a second processor connector, it only matters for big processors: check the manual.',
      discrete ? gpuPlug : 'No graphics card: no PCIe cable.',
    ],
    plugs: [
      'ATX 24-pin: motherboard.',
      'EPS 8-pin (4+4), marked CPU: processor. Do not confuse it with the 8-pin (6+2) PCIe of the graphics card, which has a different shape.',
      ...(discrete && plugs > 0 ? ['8-pin PCIe or 12V-2x6: graphics card. No gap between the plug and the card, no tight bend near the plug (keep about 3 cm straight).'] : []),
    ],
    mistakes: ['Half-seated connector: the PC shuts down, or the connector heats up. For 12V-2x6, no gap must remain.', 'PCIe cable in the processor connector, or the reverse: they look alike. Read what is printed on them.'],
    safety: ['Everything stays unplugged from the wall in the meantime.', 'Only use the cables from your own power supply: another brand’s cables can be wired differently on the power supply side.'],
  }

  const front: AssemblyStep = {
    id: 'facade',
    title: 'Fans and front panel',
    action: 'brancher',
    where: 'Along the bottom edge of the motherboard: the front panel (button, LEDs), USB, audio. The case fans go on the CHA_FAN or SYS_FAN headers.',
    how: [
      `Case fans (${box.fans} included): each on a CHA_FAN or SYS_FAN header, or on the case’s small hub if it has one.`,
      'Front panel (F_PANEL or JFP1): the small POWER SW, RESET SW, POWER LED and HDD LED wires follow the diagram in the manual. The buttons work either way round; the LEDs have a + and a -.',
      'USB 3: the large 19-pin header, with its key. Front USB-C: the small flat header, very fragile, push it in perfectly straight.',
      'Front audio: HD_AUDIO header, in the bottom left corner.',
    ],
    plugs: [
      'Lighting: 5 V ARGB has 3 wires in a 4-position header with one blocked pin (ARGB, ADD_HEADER, JRAINBOW). 12 V RGB has 4 pins in a row (RGB, JRGB). Never swap them: it can burn out the lights or the motherboard.',
      ...(glow ? ['Your build has lighting: read the label on each cable before plugging it in.'] : []),
    ],
    mistakes: ['USB 3 plug pushed in crooked: the pins bend.', 'LED plugged in backwards: it does not light up, but nothing breaks. Turn the plug around.'],
    safety: ['The front panel headers are small: plug them in with your phone torch, without forcing.'],
  }

  const tidy: AssemblyStep = {
    id: 'rangement',
    title: 'Cable management',
    action: 'ranger',
    where: 'Behind the motherboard tray, between it and the solid side panel. The case is hidden so you can see that space.',
    how: [
      'Group the cables by route and tie them to the anchor points with cable ties or Velcro straps.',
      psu.modular ? 'Unused modular cables stay in their bag.' : 'Unused cables tuck under the power supply shroud.',
      'Leave a little slack near each connector: a tight cable pulls on the connector.',
      'Check that the back panel closes without forcing.',
    ],
    mistakes: ['A cable touching a fan: noise, then a broken blade.', 'A tie pulled tight enough to crush the cables: cut it and redo it looser.'],
    safety: ['Trim the tie ends flush, without nicking the cables.'],
  }

  const checks: AssemblyStep = {
    id: 'verifs',
    title: 'Checks before the first boot',
    action: 'verifier',
    where: 'The whole PC, glass back on. The first boot can take a while: the motherboard trains the memory, sometimes for several minutes with DDR5, black screen included.',
    how: [
      '24-pin and processor connectors pushed in until they click.',
      discrete && plugs > 0 ? 'Graphics card cables fully in, no gap.' : 'Nothing plugged into the empty PCI Express slot.',
      'Memory sticks fully seated, latches closed.',
      'Plastic film removed under the cooler, fan or pump plugged in.',
      discrete ? 'Monitor cable on the graphics card, not on the motherboard video outputs.' : 'Monitor cable on the motherboard video output.',
      'Power cord plugged in, power supply switch on I, then the front button.',
    ],
    mistakes: ['Monitor plugged into the motherboard when there is a graphics card: black screen while everything works.', 'Unplugging during the long first boot: let it finish.'],
    safety: ['If nothing lights up, turn off the switch, unplug, then check the connectors one by one. Many boards have debug LEDs (CPU, DRAM, VGA, BOOT) that show where it stops.'],
  }

  // An AIO radiator screws to the case: the motherboard goes in before it.
  return aio ? [boitier, socket, memory, drive, fitting, cooling, power, graphics, cables, front, tidy, checks] : [boitier, socket, memory, drive, cooling, fitting, power, graphics, cables, front, tidy, checks]
}
