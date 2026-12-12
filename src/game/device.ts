export type DeviceClass = 'desktop' | 'tablet' | 'phone'

/** Por debajo de este lado corto, un dispositivo táctil se considera teléfono. */
export const PHONE_SHORT_SIDE = 600

export interface DeviceSignals {
  /** El dispositivo solo tiene puntero grueso y no tiene hover real. */
  touchOnly: boolean
  /** Lado corto de la pantalla en píxeles CSS. */
  shortestSide: number
  userAgent?: string
  /** Señal de `navigator.userAgentData.mobile`, cuando existe. */
  mobileHint?: boolean
}

/**
 * Clasifica el dispositivo sin mirar solo el ancho de la ventana: un escritorio
 * con la ventana estrecha sigue siendo escritorio. El resultado decide el zoom
 * inicial y si los paneles son colapsables; no bloquea ningún dispositivo.
 */
export function classifyDevice({
  touchOnly,
  shortestSide,
  userAgent = '',
  mobileHint = false,
}: DeviceSignals): DeviceClass {
  const ua = userAgent.toLowerCase()
  const phoneUserAgent =
    /iphone|ipod|windows phone/.test(ua) ||
    (/android/.test(ua) && /mobile/.test(ua))
  const smallScreen = shortestSide < PHONE_SHORT_SIDE

  // Un user agent de teléfono manda aunque el navegador "pida el sitio de
  // escritorio" y anuncie una pantalla grande.
  if (phoneUserAgent) return 'phone'

  // `mobileHint` no distingue teléfono de tablet (Chromium lo marca en ambas),
  // así que solo desempata en pantallas pequeñas y sin puntero grueso.
  if (!touchOnly) return mobileHint && smallScreen ? 'phone' : 'desktop'

  // En táctiles el tamaño de la pantalla física es la señal fiable: manda el
  // lado corto, no el ancho de la ventana. Un iPad siempre es tablet.
  return smallScreen ? 'phone' : 'tablet'
}

/** Lee las señales del navegador y devuelve la clase del dispositivo actual. */
export function detectDevice(): DeviceClass {
  if (typeof window === 'undefined') return 'desktop'

  const touchOnly =
    window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false
  const screen = window.screen
  const screenShortest = Math.min(
    screen?.width || window.innerWidth,
    screen?.height || window.innerHeight,
  )
  const shortestSide =
    screenShortest > 0 ? screenShortest : Math.min(window.innerWidth, window.innerHeight)
  const userAgentData = (
    navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  ).userAgentData

  return classifyDevice({
    touchOnly,
    shortestSide,
    userAgent: navigator.userAgent,
    mobileHint: userAgentData?.mobile === true,
  })
}
