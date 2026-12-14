import type { Kind } from '../sim/types'

interface Props {
  kind: Kind | 'select' | 'erase' | 'probe'
  size?: number
}

export default function SymbolIcon({ kind, size = 22 }: Props) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }

  switch (kind) {
    case 'select':
      return (
        <svg {...common}>
          <path d="M5 3v16l4-4 2.5 5.5 3-1.4L12 14h5z" />
        </svg>
      )
    case 'erase':
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      )
    case 'wire':
      return (
        <svg {...common}>
          <path d="M3 12h18" />
          <circle cx="3" cy="12" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="21" cy="12" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'battery':
      return (
        <svg {...common}>
          <path d="M3 12h5M16 12h5" />
          <path d="M9 5v14" />
          <path d="M13 8v8" strokeWidth="2.6" />
          <path d="M18 8h4M20 6v4" strokeWidth="1.1" />
        </svg>
      )
    case 'lamp':
      return (
        <svg {...common}>
          <path d="M3 12h3M18 12h3" />
          <circle cx="12" cy="12" r="6" />
          <path d="M8.4 8.4l7.2 7.2M15.6 8.4l-7.2 7.2" />
        </svg>
      )
    case 'resistor':
      return (
        <svg {...common}>
          <path d="M3 12h3l2-5 4 10 4-10 2 5h3" />
        </svg>
      )
    case 'switch':
      return (
        <svg {...common}>
          <path d="M3 12h4M17 12h4" />
          <circle cx="8" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="16" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <path d="M8 12l8-6" />
        </svg>
      )
    case 'transistor':
      return (
        <svg {...common}>
          <path d="M3 12h6" />
          <path d="M9 5v14" />
          <path d="M9 8l7-4M9 16l7 4" />
          <path d="M16 12h5" />
        </svg>
      )
    case 'probe':
      return (
        <svg {...common}>
          <path d="M4 20l6.5-6.5" />
          <circle cx="16" cy="8" r="4.4" />
          <path d="M16 5.2v5.6" />
          <circle cx="4" cy="20" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      )
  }
}
