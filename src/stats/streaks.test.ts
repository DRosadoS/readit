import { describe, expect, it } from 'vitest'
import { computeStreaks, dayKey, lastNDays } from './streaks'

const today = new Date(2026, 11, 10) // 10 dic 2026
const day = (offset: number) => dayKey(new Date(2026, 11, 10 + offset))

describe('lastNDays', () => {
  it('rellena con ceros los días sin lectura y termina hoy', () => {
    const out = lastNDays([{ day: day(-1), seconds: 120 }], 3, today)
    expect(out).toEqual([
      { day: day(-2), seconds: 0 },
      { day: day(-1), seconds: 120 },
      { day: day(0), seconds: 0 },
    ])
  })
})

describe('computeStreaks', () => {
  const goal = 15 * 60
  it('cuenta los días consecutivos que cumplen la meta hasta hoy', () => {
    const values = [-2, -1, 0].map((o) => ({ day: day(o), seconds: goal }))
    expect(computeStreaks(values, goal, today)).toEqual({ current: 3, best: 3 })
  })

  it('no rompe la racha si hoy aún no se ha cumplido la meta', () => {
    const values = [
      { day: day(-2), seconds: goal },
      { day: day(-1), seconds: goal + 60 },
      { day: day(0), seconds: 60 },
    ]
    expect(computeStreaks(values, goal, today).current).toBe(2)
  })

  it('un día por debajo de la meta corta la racha y se recuerda la mejor', () => {
    const values = [
      { day: day(-10), seconds: goal },
      { day: day(-9), seconds: goal },
      { day: day(-8), seconds: goal },
      { day: day(-7), seconds: goal },
      { day: day(-6), seconds: 10 },
      { day: day(-1), seconds: goal },
    ]
    expect(computeStreaks(values, goal, today)).toEqual({ current: 1, best: 4 })
  })

  it('cruza correctamente cambios de mes', () => {
    const values = ['2026-11-30', '2026-12-01'].map((d) => ({ day: d, seconds: goal }))
    expect(computeStreaks(values, goal, new Date(2026, 11, 1))).toEqual({ current: 2, best: 2 })
  })
})
