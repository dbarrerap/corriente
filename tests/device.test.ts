import { describe, expect, it } from 'vitest'
import { PHONE_SHORT_SIDE, classifyDevice } from '../src/game/device'

describe('clasificación de dispositivos', () => {
  it('deja pasar un escritorio con ratón aunque la ventana sea estrecha', () => {
    expect(
      classifyDevice({
        touchOnly: false,
        shortestSide: 420,
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      }),
    ).toBe('desktop')
  })

  it('deja pasar un portátil táctil que conserva puntero fino', () => {
    expect(
      classifyDevice({
        touchOnly: false,
        shortestSide: 600,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      }),
    ).toBe('desktop')
  })

  it('clasifica un iPhone como teléfono aunque se presente como escritorio', () => {
    expect(
      classifyDevice({
        touchOnly: false,
        shortestSide: 980,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      }),
    ).toBe('phone')
  })

  it('clasifica un Android móvil como teléfono por user agent', () => {
    expect(
      classifyDevice({
        touchOnly: true,
        shortestSide: 412,
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
      }),
    ).toBe('phone')
  })

  it('clasifica un táctil con lado corto de teléfono', () => {
    expect(
      classifyDevice({
        touchOnly: true,
        shortestSide: PHONE_SHORT_SIDE - 1,
        userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      }),
    ).toBe('phone')
  })

  it('deja pasar un Android táctil con lado corto de tablet', () => {
    expect(
      classifyDevice({
        touchOnly: true,
        shortestSide: PHONE_SHORT_SIDE,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36',
      }),
    ).toBe('tablet')
  })

  it('deja pasar un iPad aunque su user agent parezca un Mac', () => {
    expect(
      classifyDevice({
        touchOnly: true,
        shortestSide: 768,
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      }),
    ).toBe('tablet')
  })

  it('deja pasar una tablet aunque el navegador la anuncie como móvil', () => {
    expect(
      classifyDevice({
        touchOnly: true,
        shortestSide: 834,
        userAgent:
          'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
        mobileHint: true,
      }),
    ).toBe('tablet')
  })

  it('deja pasar una tablet Android que se anuncia como móvil', () => {
    expect(
      classifyDevice({
        touchOnly: true,
        shortestSide: 712,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36',
        mobileHint: true,
      }),
    ).toBe('tablet')
  })

  it('usa la señal mobile en una pantalla de teléfono sin puntero grueso', () => {
    expect(
      classifyDevice({
        touchOnly: false,
        shortestSide: 390,
        userAgent: 'Mozilla/5.0 (Linux; Android 14)',
        mobileHint: true,
      }),
    ).toBe('phone')
  })

  it('un escritorio con ventana estrecha sigue siendo escritorio', () => {
    expect(
      classifyDevice({
        touchOnly: false,
        shortestSide: 800,
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
        mobileHint: true,
      }),
    ).toBe('desktop')
  })
})
