---
overview: |
  Kiosk de venta de pasajes de bus, 1080×1920 portrait, touch-only,
  Perú. Identidad visual y persona del bot vienen del backend Odoo
  (endpoint /kiosk/api/brand). Defaults: cálido amarillo (Rumi)
  con acento tertiary cyan-violeta para estados de IA agentic.
  Stack: React 19 + Vite + Electron + Tailwind v4 + Framer Motion
  + GSAP. Material Design 3 Expressive (mayo 2025) como sistema
  visual base.

backend_driven: |
  El frontend NO hardcodea identidad visual. Al boot Electron
  fetchea GET /kiosk/api/brand (modelo rapitech.kiosk.brand).
  Recibe 6 key colors → expande a 27 paletas tonales M3 con
  @material/material-color-utilities → monta como CSS custom
  properties en :root. Tailwind v4 @theme las recoge automático.
  Cambiar bot_name='Sofia' o color_primary='#FF0000' en Odoo →
  refleja en kiosk SIN rebuild ni redeploy.

typography:
  family: Inter Variable
  source: self-hosted (no Google Fonts CDN — kiosk offline-capable)
  features: tabular-nums, cv11 (single-storey 1), ss01 (alternate I/J)
  scale:
    display-hero: { size: 128, weight: 700 }
    display-large: { size: 96, weight: 600 }
    display-medium: { size: 72, weight: 600 }
    headline-large: { size: 56, weight: 600 }
    headline-medium: { size: 40, weight: 600 }
    title-large: { size: 32, weight: 600 }
    title-medium: { size: 24, weight: 500 }
    body-large: { size: 22, weight: 400 }
    body-medium: { size: 18, weight: 400 }
    body-small: { size: 16, weight: 400 }
    label-large: { size: 18, weight: 500 }
    label-medium: { size: 16, weight: 500 }
    label-small: { size: 14, weight: 500 }
    code-pnr: { size: 22, weight: 600, features: tabular-nums + cv11 + ss01 }
    price: { size: 28, weight: 700, features: tabular-nums }
  upgrade-path: National 2 / Söhne (Klim, ~$650-850, drop-in)

shapes:
  rounded:
    none: 0
    sm: 8
    md: 16
    lg: 24
    xl: 32
    full: 9999

motion:
  ease-emphasized: cubic-bezier(0.2, 0.0, 0, 1.0)
  ease-emphasized-decelerate: cubic-bezier(0.05, 0.7, 0.1, 1.0)
  ease-emphasized-accelerate: cubic-bezier(0.3, 0.0, 0.8, 0.15)
  duration-short: 150ms
  duration-medium: 300ms
  duration-long: 500ms
  spring-stiffness: 300
  spring-damping: 28
  choreography:
    enter: emphasized-decelerate
    exit: emphasized-accelerate
    container: emphasized

layout:
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, 2xl: 48 }
  touch-target-min: 64
  touch-target-primary: 80
  touch-gap: 12
  canvas: 1080x1920 portrait fixed

z-index:
  base: 0
  sticky: 8
  dropdown: 10
  overlay: 40
  modal: 60
  popover: 70
  toast: 80
  voice-robot: 90
  voice-modal: 95
  modal-backdrop: 100

surfaces:
  tiers: 3
  flat: true
  glassmorphism: false
  neumorphism: false
  shadows:
    elevation-1: 0 2px 8px rgba(0,0,0,0.08)
    elevation-2: 0 4px 16px rgba(0,0,0,0.10)

ai-agentic:
  accent-color: tertiary    # NO usar primary del cliente
  primitives:
    - BorderBeam (Magic UI MIT)
    - TravelingGlow (Framer Motion layoutId)
    - AiStatusStrip (numbered checklist + shimmer)
  reduced-motion: useKioskReducedMotion()
  brightness-cap: 0.7
  cadence-min: 2-3s
  auto-stop-idle: 8s
  intensity-flag: brand.ai_visual_intensity (low/medium/high)

splash:
  pattern: B (frameless splash window + main hidden + IPC handshake)
  background: brand.assets.splash_bg (default #0B1220)
  min-display: 1200ms
  max-display: 8000ms (cold-boot timeout)
  handshake: ipc kiosk:app-ready (renderer → main tras mount)

idle-attractor:
  duration-loop: 20s seamless (Rive, fallback Lottie/static)
  idle-trigger: brand.attractor.idle_seconds (default 60s)
  dim-night: brand.attractor.dim_night (40% 23-06h anti burn-in)
  pixel-shift: ±2px / 60s
  cta: "TOCA PARA EMPEZAR" rotando ES/EN/QU 4s
---

# Don'ts

- Nunca usar primary (color del cliente) en estados AI-active.
  AI = tertiary.
- Nunca animar campos durante typing del user (suprime hasta blur).
- Nunca strobe > 3 Hz.
- Nunca corner-radius custom fuera de la escala (8/16/24/32/full).
- Nunca hardcoded hex en components — solo CSS vars de tokens.
- Nunca z-index custom fuera de la escala nombrada.
- Nunca animaciones sin gate `useKioskReducedMotion()`.
- Nunca dropdowns en kiosk — usar full-screen pickers.
- Nunca stock photos "happy travelers" — usar mascot Rumi + minimal vectors.
- Nunca audio autoplay (idle attractor sound off).
- Nunca splash bg blanco — provoca white flash boot.

# Do's

- ÚNICA familia tipográfica: Inter Variable. Drop Poppins/Manrope
  /JetBrains Mono.
- Touch target mínimo: var(--touch-min-px) = 64dp default.
- WCAG AAA contrast 7:1 (kiosk glare/lowvision).
- Quechua/Spanish/English switcher first-class top-right 56×56dp.
- Idle attractor 30-60s con "Toca para empezar" pulsante.
- Skeleton screens para list loading (NO spinners genéricos).
- M3 morphing-polygon loader para payment.
- Determinate stepper para print.
- Optimistic UI < 300ms.

# Components

| Componente | Variants | Heights (px) | Notas |
|------------|----------|--------------|-------|
| Button | primary, secondary, tonal, outlined, text, tertiary-ai | 56/64/80 | M3 ripple, focus ring |
| Input | text, search, numeric, dni | 64 | Label flotante, error state, slot AI-active |
| Card | filled, elevated, outlined | - | Surface roles M3 |
| Chip | assist, filter, input, suggestion | 48 | Terminales, destinos |
| Modal/Dialog | (Radix) | - | Z-index nombrado, M3 transitions |
| IconButton | filled, tonal, outlined, text | 56/64 | Phosphor icons |
| Skeleton | text, card, list-row, seat-map | - | M3 shimmer |
| Spinner | small, medium, large | 32/48/64 | M3 morphing-polygon |
| LanguageSwitcher | top-right segmented | 56 | ES/EN/QU first-class |
| BorderBeam | tertiary | - | AI active state (Fase 3) |
| TravelingGlow | tertiary | - | Multi-field AI walk (Fase 3) |
| AiStatusStrip | shimmer + checklist | - | Header progress (Fase 3) |

# Consumers

- `src/lib/BrandProvider.tsx` — fetchea brand contract + monta tokens.
- `src/lib/m3-color.ts` — expande 6 key colors → 27 roles M3.
- `src/lib/useBrandContract.ts` — hook con cache memoria + sessionStorage.
- `src/shared/a11y/useKioskReducedMotion.ts` — gate motion (OS pref + admin flag).
- `electron/main.cjs` — splash window Pattern B + IPC handshake.
- `electron/splash.html` — splash UI bundleado.
- `src/components/ui/*` — primitivos compartidos M3 (Fase 2).
- `src/features/voice-assistant/WavingRobot.tsx` — moods CSS vars.
- `src/features/voice-assistant/voiceExecutor.ts` — gate AI agentic.

# References

- M3 Expressive: https://m3.material.io/blog/building-with-m3-expressive
- DESIGN.md spec: https://github.com/google-labs-code/design.md
- Inter Variable: https://rsms.me/inter/
- Phosphor Icons: https://phosphoricons.com/
- Material Color Utilities: https://github.com/material-foundation/material-color-utilities
- Magic UI BorderBeam: https://magicui.design/docs/components/border-beam
