import { useState } from 'react'
import App from '../App'
import { detectDevice } from '../game/device'

/**
 * Clasifica el dispositivo una sola vez y elige el shell de la app:
 * teléfono → layout móvil con dock inferior; tablet/escritorio → layout actual.
 * No bloquea ningún dispositivo.
 */
export default function DeviceGate() {
  const [device] = useState(detectDevice)
  return <App device={device} />
}
