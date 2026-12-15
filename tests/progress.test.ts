import { describe, expect, it } from 'vitest'
import {
  availableDevelopmentPoints,
  emptyProgress,
  recordCompletion,
  switchEra,
  unlockDevelopmentNode,
} from '../src/game/progress'

describe('progreso por era y ruta de desarrollo', () => {
  it('conserva el progreso de cada era al cambiar', () => {
    let progress = emptyProgress()
    progress = recordCompletion(progress, 'era0-1', 0, 10, 0, 6)
    progress = switchEra(progress, 1)
    progress = recordCompletion(progress, 'era1-1', 0, 20, 0, 1)
    expect(progress.era).toBe(1)
    expect(progress.unlocked).toBe(0)
    expect(progress.best['era1-1']?.seconds).toBe(20)

    progress = switchEra(progress, 0)
    expect(progress.era).toBe(0)
    expect(progress.unlocked).toBe(1)
    expect(progress.best['era0-1']?.seconds).toBe(10)
    expect(progress.eras['1'].best['era1-1']?.seconds).toBe(20)
  })

  it('descuenta puntos de patente al desbloquear el transistor', () => {
    let progress = emptyProgress()
    expect(availableDevelopmentPoints(progress, 0)).toBe(0)
    expect(availableDevelopmentPoints(progress, 1)).toBe(1)
    progress = unlockDevelopmentNode(progress, 'transistor')
    expect(progress.development.unlockedNodes).toContain('transistor')
    expect(progress.development.spentPoints).toBe(1)
    expect(availableDevelopmentPoints(progress, 1)).toBe(0)
  })

  it('no vuelve a gastar si el nodo ya está desbloqueado', () => {
    let progress = emptyProgress()
    progress = unlockDevelopmentNode(progress, 'transistor')
    const again = unlockDevelopmentNode(progress, 'transistor')
    expect(again).toBe(progress)
    expect(again.development.spentPoints).toBe(1)
  })
})
