import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import DeviceGate from './ui/DeviceGate'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DeviceGate />
  </StrictMode>,
)
