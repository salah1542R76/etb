import { describe, expect, test } from 'vitest'
import { issues, neededWatts } from '../src/core/compat'
import { part } from '../src/core/parts'
import type { BuildParts } from '../src/core/model'

const AM5: BuildParts = {
  cpu: part('cpu-9600x', 'cpu'),
  cooler: part('cooler-purerock3', 'cooler'),
  board: part('board-b650-eagle-ax', 'board'),
  ram: part('ram-vengeance-32-d5', 'ram'),
  gpu: part('gpu-5060-ventus', 'gpu'),
  ssd: part('ssd-nv3-1t', 'ssd'),
  psu: part('psu-cx650', 'psu'),
  case: part('case-h5flow-w', 'case'),
}

const kinds = (parts: BuildParts) => issues(parts).map((i) => i.code)

describe('compatibilité', () => {
  test('une config saine ne signale rien', () => {
    expect(issues(AM5)).toEqual([])
  })

  test('refuse un processeur sur le mauvais socket', () => {
    expect(kinds({ ...AM5, cpu: part('cpu-5500', 'cpu') })).toContain('socket')
  })

  test('refuse de la DDR4 sur une carte mère DDR5', () => {
    expect(kinds({ ...AM5, ram: part('ram-aegis-16-d4', 'ram') })).toContain('ram')
  })

  test('refuse une carte mère ATX dans un boîtier compact', () => {
    expect(kinds({ ...AM5, case: part('case-forge-m100', 'case') })).toContain('size')
  })

  test('refuse une carte graphique trop longue', () => {
    const parts = { ...AM5, gpu: part('gpu-5080-palit', 'gpu'), psu: part('psu-rm1000x', 'psu') }
    expect(kinds({ ...parts, case: { ...AM5.case, gpuMax: 250 } })).toContain('gpuLength')
  })

  test('refuse une alimentation trop faible', () => {
    expect(kinds({ ...AM5, gpu: part('gpu-5080-palit', 'gpu') })).toContain('watts')
  })

  test('refuse un ventirad trop haut', () => {
    const tall = part('cooler-darkrockpro5', 'cooler')
    expect(kinds({ ...AM5, cooler: tall, case: { ...AM5.case, coolerMax: 160 } })).toContain('coolerHeight')
  })

  test('refuse un radiateur 360 dans un boîtier limité à 240', () => {
    const aio = part('cooler-a13-360-w', 'cooler')
    expect(kinds({ ...AM5, cooler: aio, case: { ...AM5.case, radMax: 240 } })).toContain('radiator')
  })

  test('refuse un ventirad trop faible pour le processeur', () => {
    const weak = { ...part('cooler-purerock3', 'cooler'), tdp: 60 }
    expect(kinds({ ...AM5, cooler: weak })).toContain('cooling')
  })

  test('le ventirad fourni exige un processeur vendu avec', () => {
    expect(kinds({ ...AM5, cooler: part('cooler-stock', 'cooler') })).toContain('stockCooler')
  })

  test('sans carte graphique, le processeur doit avoir une puce intégrée', () => {
    const noGpu = part('gpu-none', 'gpu')
    expect(kinds({ ...AM5, gpu: noGpu })).toEqual([])
    expect(kinds({ ...AM5, gpu: noGpu, cpu: part('cpu-7500f', 'cpu') })).toContain('display')
  })

  test('un processeur gourmand refuse une carte mère d’entrée de gamme', () => {
    const board = part('board-a620', 'board')
    expect(kinds({ ...AM5, board, cpu: part('cpu-9950x3d', 'cpu'), cooler: part('cooler-pa120', 'cooler') })).toEqual(['vrm'])
    expect(kinds({ ...AM5, board })).toEqual([])
  })

  test('chaque problème dit en clair quoi changer', () => {
    const [first] = issues({ ...AM5, cpu: part('cpu-5500', 'cpu') })
    expect(first?.message.length).toBeGreaterThan(20)
    expect(first?.kinds).toEqual(expect.arrayContaining(['cpu', 'board']))
  })
})

describe('puissance nécessaire', () => {
  test('garde de la marge et monte avec la carte graphique', () => {
    const small = neededWatts(AM5.cpu, AM5.gpu)
    const big = neededWatts(AM5.cpu, part('gpu-5080-palit', 'gpu'))
    expect(small).toBeGreaterThanOrEqual(AM5.cpu.watts + AM5.gpu.watts + 100)
    expect(big).toBeGreaterThan(small)
  })
})

describe('puissance conseillée par les fabricants', () => {
  const watts = (cpu: string, gpu: string) => neededWatts(part(cpu, 'cpu'), part(gpu, 'gpu'))

  test('colle aux alimentations conseillées par Nvidia et AMD', () => {
    expect(watts('cpu-7800x3d', 'gpu-5080-palit')).toBe(850)
    expect(watts('cpu-14600kf', 'gpu-5070ti')).toBe(750)
    expect(watts('cpu-7800x3d', 'gpu-9070xt')).toBe(750)
  })

  test('une RTX 5090 reste possible avec le plus gros processeur du catalogue', () => {
    const need = watts('cpu-9950x3d', 'gpu-5090')
    expect(need).toBeGreaterThanOrEqual(1000)
    expect(need).toBeLessThanOrEqual(part('psu-rm1200e', 'psu').watts)
  })
})
