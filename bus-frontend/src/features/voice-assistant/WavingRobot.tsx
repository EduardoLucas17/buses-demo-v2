import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { tokens } from '@/src/design-system/tokens';
import { useBotName } from '@/src/lib/BrandProvider';

/** Colores de marca = `tokens.colors` (`src/design-system/tokens.ts` ↔ `src/index.css`). */
const tc = tokens.colors;

/**
 * Paleta de Rumi alineada con Tacna Internacional: «green*» se conservan como
 * nombres de variable por legado, pero apuntan al patito + charcoal de marca.
 * La carcasa pasó de matiz verde-gris a matiz beige cálido para cerrar con
 * el resto del design system.
 */
// Colores via CSS vars (--app-robot-*) en index.css. Overrideables
// desde theme dinámico backend (rapitech.theme).
const BRAND = {
  green: tc.primary,
  greenDark: tc.primaryContainer,
  greenLight: tc.primaryFixed,
  greenGlow: 'var(--app-robot-glow-yellow)',
  yellow: tc.secondary,
  yellowGlow: 'var(--app-robot-glow-yellow)',
  yellowDark: tc.accentContainer,
  shellLight: tc.surfaceContainerLow,
  shellMid: 'var(--app-robot-shell-mid)',
  shellDark: 'var(--app-robot-shell-dark)',
  shellBorder: 'var(--app-robot-shell-border)',
};

const LISTEN_GLOW = 'var(--app-robot-glow-listen)';

/** Nombre del personaje viene del brand contract (Odoo) via
 *  `useBotName()`. Constant queda solo como fallback documental
 *  si en algún momento se necesita un nombre estático. */

const MOODS = {
  idle: {
    eyeColor:    BRAND.green,
    eyeGlow:     BRAND.greenGlow,
    screen:      'var(--app-robot-screen-idle)',
    chest:       BRAND.green,
    mouthFlip:   false,
    mouthColor:  BRAND.green,
    eyeAnim:     'wrBlink 4s ease-in-out infinite',
    antAnim:     'wrAntenna 2s ease-in-out infinite',
    chestAnim:   'wrChestGlow 2s ease-in-out infinite',
    robotAnim:   'wrFloat 3s ease-in-out infinite',
    armLAnim:    'none',
    armRAnim:    'none',
  },
  wave: {
    eyeColor:    BRAND.green,
    eyeGlow:     BRAND.greenGlow,
    screen:      'var(--app-robot-screen-idle)',
    chest:       BRAND.green,
    mouthFlip:   false,
    mouthColor:  BRAND.green,
    eyeScale:    1.08,
    eyeAnim:     'wrBlink 4s ease-in-out infinite',
    antAnim:     'wrAntenna 2s ease-in-out infinite',
    chestAnim:   'wrChestGlow 2s ease-in-out infinite',
    robotAnim:   'wrFloat 3s ease-in-out infinite',
    armLAnim:    'none',
    armRAnim:    'WAVE',
  },
  /** Micrófono activo: ojos más grandes, verde brillante */
  listening: {
    eyeColor:    BRAND.green,
    eyeGlow:     LISTEN_GLOW,
    screen:      BRAND.greenDark,
    chest:       BRAND.green,
    mouthFlip:   false,
    mouthColor:  BRAND.green,
    eyeScale:    1.14,
    mouthType:   'circle' as const,
    eyeAnim:     'wrListenBlink 3.2s ease-in-out infinite',
    antAnim:     'wrListenPulse 1.1s ease-in-out infinite',
    chestAnim:   'wrChestGlow 1.15s ease-in-out infinite',
    robotAnim:   'wrListen 2.4s ease-in-out infinite',
    armLAnim:    'wrListenArmL 1.8s ease-in-out infinite',
    armRAnim:    'wrListenArmR 1.8s ease-in-out infinite',
  },
  dance: {
    eyeColor:    BRAND.yellow,
    eyeGlow:     BRAND.yellowGlow,
    screen:      'var(--app-robot-screen-dance)',
    chest:       BRAND.yellow,
    mouthFlip:   false,
    mouthColor:  BRAND.yellow,
    eyeScale:    1.2,
    eyeAnim:     'wrBlink 4s ease-in-out infinite',
    antAnim:     'wrAntenna 0.5s ease-in-out infinite',
    chestAnim:   'wrChestGlow 0.6s ease-in-out infinite',
    robotAnim:   'wrDance 0.7s ease-in-out infinite',
    armLAnim:    'wrDanceArmL 0.7s ease-in-out infinite',
    armRAnim:    'wrDanceArmR 0.7s ease-in-out infinite',
  },
  think: {
    eyeColor:    'var(--app-robot-eye-think)',
    eyeGlow:     'var(--app-robot-eye-think-glow)',
    screen:      'var(--app-robot-screen-think)',
    chest:       'var(--app-robot-chest-think)',
    mouthFlip:   true,
    mouthColor:  'var(--app-robot-eye-think)',
    eyeScale:    0.88,
    eyeAnim:     'wrBlink 4s ease-in-out infinite',
    antAnim:     'wrAntenna 3s ease-in-out infinite',
    chestAnim:   'wrChestGlow 2.5s ease-in-out infinite',
    robotAnim:   'wrThink 2s ease-in-out infinite',
    armLAnim:    'none',
    armRAnim:    'none',
  },
  consulting: {
    eyeColor:    'var(--app-robot-eye-consult)',
    eyeGlow:     'var(--app-robot-eye-consult-glow)',
    screen:      'var(--app-robot-screen-consult)',
    chest:       'var(--app-robot-chest-consult)',
    mouthFlip:   false,
    mouthColor:  'var(--app-robot-mouth-consult)',
    eyeScale:    0.95,
    mouthType:   'line' as const,
    eyeAnim:     'wrConsultEye 2.1s ease-in-out infinite',
    antAnim:     'wrConsultAntenna 1.4s ease-in-out infinite',
    chestAnim:   'wrChestGlow 0.85s ease-in-out infinite',
    robotAnim:   'wrConsult 2.5s ease-in-out infinite',
    armLAnim:    'wrConsultArmL 2.2s ease-in-out infinite',
    armRAnim:    'wrConsultArmR 2.2s ease-in-out infinite',
  },
  sad: {
    eyeColor:    'var(--app-robot-eye-sad)',
    eyeGlow:     'var(--app-robot-eye-sad-glow)',
    screen:      'var(--app-robot-screen-sad)',
    chest:       'var(--app-robot-chest-sad)',
    mouthFlip:   true,
    mouthColor:  'var(--app-robot-eye-sad)',
    eyeScale:    0.9,
    eyeSquish:   true,
    eyeAnim:     'wrBlink 4s ease-in-out infinite',
    antAnim:     'wrAntenna 4s ease-in-out infinite',
    chestAnim:   'wrChestGlow 3s ease-in-out infinite',
    robotAnim:   'wrSad 1.8s ease-in-out infinite',
    armLAnim:    'none',
    armRAnim:    'none',
  },
  excited: {
    eyeColor:    BRAND.yellow,
    eyeGlow:     'var(--app-robot-eye-excited-glow)',
    screen:      'var(--app-robot-screen-excited)',
    chest:       BRAND.yellow,
    mouthFlip:   false,
    mouthColor:  BRAND.yellow,
    eyeScale:    1.25,
    eyeAnim:     'wrBlink 2s ease-in-out infinite',
    antAnim:     'wrAntenna 0.4s ease-in-out infinite',
    chestAnim:   'wrChestGlow 0.4s ease-in-out infinite',
    robotAnim:   'wrExcited 0.5s ease-in-out infinite',
    armLAnim:    'wrWave 0.6s ease-in-out reverse infinite',
    armRAnim:    'WAVE_FAST',
  },
} as const;

export type RobotMood = keyof typeof MOODS;

const LABELS: Record<RobotMood, string> = {
  idle:       'Idle',
  wave:       'Saludando',
  listening:  'Escuchando',
  dance:      'Bailando',
  think:      'Pensando',
  consulting: 'Consultando IA',
  sad:        'Triste',
  excited:    'Emocionado',
};

const PARTICLE_COLORS = [BRAND.green, BRAND.yellow, BRAND.green, tc.secondaryContainer];

type MoodDef = (typeof MOODS)[RobotMood] & {
  eyeScale?:  number;
  eyeSquish?: boolean;
  mouthType?: 'circle' | 'line';
};

type ParticleProps = { color: string; angle: number; dist: number; delay: number };

function Particle({ color, angle, dist, delay }: ParticleProps) {
  const rad = (angle * Math.PI) / 180;
  const style: CSSProperties = {
    position:     'absolute',
    left:         '50%',
    top:          '50%',
    width:        7,
    height:       7,
    background:   color,
    borderRadius: '50%',
    pointerEvents:'none',
    animation:    `wrPop 0.7s ease-out ${delay}s forwards`,
    ['--tx' as string]: `${Math.cos(rad) * dist}px`,
    ['--ty' as string]: `${Math.sin(rad) * dist}px`,
  };
  return <div style={style} aria-hidden />;
}

export type WavingRobotProps = {
  /** Controla el humor externamente (p. ej. desde Moqi en el panel de voz). */
  mood?:         RobotMood | null;
  size?:         number;
  showControls?: boolean;
  /** Si se pasa, muestra el nombre del bot. Default true. */
  showName?:     boolean;
};

export default function WavingRobot({
  mood: externalMood = null,
  size = 1,
  showControls = false,
  showName = true,
}: WavingRobotProps) {
  const [mood,      setMood]      = useState<RobotMood>('idle');
  const [particles, setParticles] = useState<ParticleProps[]>([]);
  /** Nombre del bot dinámico desde brand contract (Odoo).
   *  Cliente cambia `bot_name='Sofia'` → este componente repinta. */
  const botName = useBotName();

  const activeMood: RobotMood = externalMood ?? mood;
  const m = (MOODS[activeMood] ?? MOODS.idle) as MoodDef;

  /* ── Partículas ─────────────────────────────── */
  const spawnParticles = useCallback(() => {
    setParticles(
      Array.from({ length: 14 }, (_, i) => ({
        color: PARTICLE_COLORS[i % PARTICLE_COLORS.length]!,
        angle: Math.random() * 360,
        dist:  50 + Math.random() * 55,
        delay: i * 0.04,
      }))
    );
    window.setTimeout(() => setParticles([]), 1200);
  }, []);

  const prevActiveMood = useRef<RobotMood | null>(null);
  useEffect(() => {
    if (activeMood === 'excited' && prevActiveMood.current !== 'excited') spawnParticles();
    prevActiveMood.current = activeMood;
  }, [activeMood, spawnParticles]);

  /* ── Brazo derecho: ramp-in / loop / ramp-out ─ */
  const [rightArmIntro, setRightArmIntro] = useState(false);
  const [rightArmOutro, setRightArmOutro] = useState(false);
  const needsRightWave = activeMood === 'wave' || activeMood === 'excited';
  const prevNeedsRightWave = useRef(false);

  useEffect(() => {
    if (needsRightWave) {
      setRightArmIntro(true);
      setRightArmOutro(false);
    } else if (prevNeedsRightWave.current) {
      setRightArmIntro(false);
      setRightArmOutro(true);
    } else {
      setRightArmIntro(false);
    }
    prevNeedsRightWave.current = needsRightWave;
  }, [needsRightWave]);

  /* ── Animación del brazo derecho ─────────────── */
  const waveLoopFast  = 'wrWaveFast 0.55s ease-in-out infinite';
  const waveLoopNormal = 'wrWave 1.35s ease-in-out infinite';
  const waveLoop = activeMood === 'excited' ? waveLoopFast : waveLoopNormal;

  const armRAnim: string =
    m.armRAnim !== 'WAVE' && m.armRAnim !== 'WAVE_FAST'
      ? (m.armRAnim ?? 'none')
      : rightArmOutro
        ? 'wrWaveRampDown 0.38s cubic-bezier(0.4,0,0.2,1) forwards'
        : needsRightWave
          ? rightArmIntro
            ? 'wrWaveRamp 0.42s cubic-bezier(0.33,1,0.68,1) forwards'
            : waveLoop
          : 'none';

  /* ── Helpers de estilo ───────────────────────── */
  const ease = '0.5s cubic-bezier(0.4, 0, 0.2, 1)';
  const eyeScale  = m.eyeScale  ?? 1;
  const eyeSquish = Boolean(m.eyeSquish);

  const eyeStyle: CSSProperties = {
    width:        14 * eyeScale,
    height:       (eyeSquish ? 9 : 13) * eyeScale,
    background:   `radial-gradient(circle at 38% 32%, ${m.eyeGlow}, ${m.eyeColor})`,
    borderRadius: eyeSquish ? '50% 50% 40% 40%' : '50%',
    animation:    m.eyeAnim,
    flexShrink:   0,
    transition:   `width ${ease}, height ${ease}, border-radius ${ease}, background ${ease}`,
  };

  const mouthW =
    activeMood === 'excited' ? 22
    : activeMood === 'dance' || activeMood === 'sad' ? 20
    : 16;

  const mouthStyle: CSSProperties =
    m.mouthType === 'line'
      ? {
          position: 'absolute', bottom: 8, left: '50%',
          transform: 'translateX(-50%)',
          width: 14, height: 4,
          borderBottom: `2.5px solid ${m.mouthColor}`,
          borderLeft: 'none', borderRight: 'none', borderTop: 'none',
          borderRadius: 0, opacity: 0.9,
          transition: `border-color ${ease}`,
        }
      : m.mouthType === 'circle'
        ? {
            position: 'absolute', bottom: 8, left: '50%',
            transform: 'translateX(-50%)',
            width: 12, height: 10,
            border: `2.5px solid ${m.mouthColor}`,
            borderRadius: '50%',
            transition: `border-color ${ease}, width ${ease}, height ${ease}`,
          }
        : {
            position: 'absolute',
            bottom: m.mouthFlip ? 9 : 8,
            left: '50%',
            transform: 'translateX(-50%)',
            width:  mouthW,
            height: activeMood === 'excited' ? 11 : 8,
            borderBottom: m.mouthFlip ? 'none' : `3px solid ${m.mouthColor}`,
            borderTop:    m.mouthFlip ? `3px solid ${m.mouthColor}` : 'none',
            borderLeft:  `3px solid ${m.mouthColor}`,
            borderRight: `3px solid ${m.mouthColor}`,
            borderRadius: m.mouthFlip ? '9px 9px 0 0' : '0 0 9px 9px',
            transition: `width ${ease}, height ${ease}, bottom ${ease}, border ${ease}, border-radius ${ease}`,
          };

  /* ── Shell styles (brand grey-green) ─────────── */
  const headShell: CSSProperties = {
    position:   'absolute',
    top:        0,
    left:       '50%',
    transform:  'translateX(-50%)',
    width:      100,
    height:     68,
    background: `linear-gradient(160deg, ${BRAND.shellLight} 0%, ${BRAND.shellMid} 100%)`,
    borderRadius: 22,
    border:     `1.5px solid ${BRAND.shellBorder}`,
    boxShadow:  'inset 0 2px 4px rgba(255,255,255,0.9), inset 0 -1px 2px rgba(0,0,0,0.08)',
  };

  const bodyShell: CSSProperties = {
    position:   'absolute',
    top:        70,
    left:       '50%',
    transform:  'translateX(-50%)',
    width:      84,
    height:     78,
    background: `linear-gradient(160deg, #eef3f0 0%, ${BRAND.shellMid} 100%)`,
    borderRadius: '50% 50% 44% 44% / 38% 38% 62% 62%',
    border:     `1.5px solid ${BRAND.shellBorder}`,
    boxShadow:  'inset 0 2px 4px rgba(255,255,255,0.8), inset 0 -1px 2px rgba(0,0,0,0.08)',
  };

  const armShell: CSSProperties = {
    width:        30,
    height:       62,
    background:   `linear-gradient(155deg, #eaf0ec 0%, #becebe 100%)`,
    borderRadius: 16,
    border:       `1.5px solid #b0c0b0`,
    boxShadow:    'inset 0 2px 3px rgba(255,255,255,0.7)',
  };

  return (
    <>
      <style>{`
        /* ─── Keyframes ──────────────────────────────────── */
        @keyframes wrFloat        { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-8px)} }
        @keyframes wrListen       { 0%,100%{transform:translateY(0) rotate(0deg)} 50%{transform:translateY(-5px) rotate(-2deg)} }
        @keyframes wrDance        { 0%,100%{transform:rotate(0) translateY(0)} 20%{transform:rotate(-16deg) translateY(-5px)} 40%{transform:rotate(16deg) translateY(-5px)} 60%{transform:rotate(-10deg) translateY(-3px)} 80%{transform:rotate(10deg) translateY(-3px)} }
        @keyframes wrThink        { 0%,100%{transform:translateY(0) rotate(0deg)} 30%{transform:translateY(-3px) rotate(-5deg)} 60%{transform:translateY(-3px) rotate(5deg)} }
        @keyframes wrConsult      { 0%,100%{transform:translateY(0) rotate(0deg)} 40%{transform:translateY(-4px) rotate(-2deg)} 70%{transform:translateY(-3px) rotate(2deg)} }
        @keyframes wrSad          { 0%,100%{transform:translateY(0)} 50%{transform:translateY(3px)} }
        @keyframes wrExcited      { 0%,100%{transform:scale(1)} 50%{transform:scale(1.06)} }
        @keyframes wrBlink        { 0%,90%,100%{transform:scaleY(1)} 95%{transform:scaleY(.07)} }
        @keyframes wrListenBlink  { 0%,93%,100%{transform:scaleY(1)} 96%{transform:scaleY(.85)} }
        @keyframes wrConsultEye   { 0%,100%{transform:scaleY(1);opacity:1} 50%{transform:scaleY(.88);opacity:.85} }
        @keyframes wrAntenna      { 0%,100%{opacity:1;transform:translateX(-50%) scale(1)} 50%{opacity:.3;transform:translateX(-50%) scale(.6)} }
        @keyframes wrChestGlow    { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.25;transform:scale(.55)} }
        @keyframes wrListenPulse  { 0%,100%{opacity:1;transform:translateX(-50%) scale(1)} 50%{opacity:1;transform:translateX(-50%) scale(1.3)} }
        @keyframes wrConsultAntenna { 0%,100%{opacity:1;transform:translateX(-50%) scale(1)} 50%{opacity:.9;transform:translateX(-50%) scale(1.2)} }
        @keyframes wrWaveRamp     { from{transform:rotate(0deg)} to{transform:rotate(-72deg)} }
        @keyframes wrWaveRampDown { from{transform:rotate(-72deg)} to{transform:rotate(0deg)} }
        @keyframes wrWave         { 0%,100%{transform:rotate(-72deg)} 22%{transform:rotate(-98deg)} 44%{transform:rotate(-66deg)} 66%{transform:rotate(-94deg)} 88%{transform:rotate(-76deg)} }
        @keyframes wrWaveFast     { 0%,100%{transform:rotate(-72deg)} 30%{transform:rotate(-108deg)} 60%{transform:rotate(-60deg)} }
        @keyframes wrDanceArmL    { 0%,100%{transform:rotate(0)} 25%{transform:rotate(-48deg)} 50%{transform:rotate(18deg)} 75%{transform:rotate(-28deg)} }
        @keyframes wrDanceArmR    { 0%,100%{transform:rotate(0)} 25%{transform:rotate(48deg)} 50%{transform:rotate(-18deg)} 75%{transform:rotate(28deg)} }
        @keyframes wrListenArmL   { 0%,100%{transform:rotate(8deg)} 50%{transform:rotate(15deg)} }
        @keyframes wrListenArmR   { 0%,100%{transform:rotate(-8deg)} 50%{transform:rotate(-15deg)} }
        @keyframes wrConsultArmL  { 0%,100%{transform:rotate(5deg)} 50%{transform:rotate(12deg)} }
        @keyframes wrConsultArmR  { 0%,100%{transform:rotate(-7deg)} 50%{transform:rotate(-15deg)} }
        @keyframes wrPop          { 0%{opacity:1;transform:translate(0,0) scale(1)} 100%{opacity:0;transform:translate(var(--tx),var(--ty)) scale(0)} }
      `}</style>

      <div
        style={{
          display:         'inline-flex',
          flexDirection:   'column',
          alignItems:      'center',
          gap:             0,
          transform:       `scale(${size})`,
          transformOrigin: 'center top',
          fontFamily:      "'Poppins', sans-serif",
        }}
      >
        {/* ─── Stage ─────────────────────────────────────── */}
        <div style={{ position: 'relative', width: 150, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {particles.map((p, i) => <Particle key={`${p.angle}-${i}`} {...p} />)}

          <div
            style={{
              position:   'relative',
              width:      130,
              height:     185,
              animation:  m.robotAnim,
              transition: 'filter 0.45s ease',
            }}
          >
            {/* ── Head ─────────────────────────────────── */}
            <div style={headShell}>
              {/* Antenna */}
              <div
                style={{
                  position:     'absolute',
                  top:          -16,
                  left:         '50%',
                  transform:    'translateX(-50%)',
                  width:        22,
                  height:       18,
                  background:   `linear-gradient(160deg, #dce8e2, #baccbf)`,
                  borderRadius: '7px 7px 0 0',
                  border:       `1.5px solid ${BRAND.shellBorder}`,
                }}
              >
                <div
                  style={{
                    position:     'absolute',
                    top:          -11,
                    left:         '50%',
                    width:        12,
                    height:       12,
                    background:   m.chest,
                    borderRadius: '50%',
                    animation:    m.antAnim,
                    transition:   `background ${ease}`,
                  }}
                />
              </div>

              {/* Screen / Face */}
              <div
                style={{
                  position:       'absolute',
                  top:            10,
                  left:           10,
                  right:          10,
                  height:         42,
                  background:     m.screen,
                  borderRadius:   13,
                  display:        'flex',
                  alignItems:     'center',
                  justifyContent: 'center',
                  gap:            12,
                  overflow:       'hidden',
                  border:         '1.5px solid rgba(0,0,0,.2)',
                  transition:     `background ${ease}`,
                }}
              >
                <div style={eyeStyle} />
                <div style={eyeStyle} />
                <div style={mouthStyle} />
              </div>
            </div>

            {/* ── Body ─────────────────────────────────── */}
            <div style={bodyShell}>
              {/* Chest indicator */}
              <div
                style={{
                  position:     'absolute',
                  top:          22,
                  left:         '50%',
                  width:        14,
                  height:       14,
                  background:   m.chest,
                  borderRadius: '50%',
                  animation:    m.chestAnim,
                  transition:   `background ${ease}`,
                }}
              />
              {/* Belly stripe */}
              <div
                style={{
                  position:     'absolute',
                  bottom:       16,
                  left:         '50%',
                  transform:    'translateX(-50%)',
                  width:        40,
                  height:       3,
                  background:   'rgba(0,0,0,.1)',
                  borderRadius: 2,
                }}
              />
            </div>

            {/* ── Arm left ─────────────────────────────── */}
            <div
              style={{
                ...armShell,
                position:        'absolute',
                top:             78,
                left:            -8,
                transformOrigin: 'top center',
                animation:       m.armLAnim,
              }}
            />

            {/* ── Arm right ────────────────────────────── */}
            <div
              style={{
                ...armShell,
                position:        'absolute',
                top:             78,
                right:           -8,
                transformOrigin: '14px 8px',
                animation:       armRAnim,
                zIndex:          needsRightWave || activeMood === 'listening' || activeMood === 'consulting' ? 3 : 0,
                willChange:      needsRightWave || activeMood === 'listening' || activeMood === 'consulting' ? 'transform' : 'auto',
              }}
              onAnimationEnd={e => {
                if (e.animationName === 'wrWaveRampDown') {
                  if (rightArmOutro) setRightArmOutro(false);
                } else if (e.animationName === 'wrWaveRamp') {
                  if (rightArmIntro) setRightArmIntro(false);
                }
              }}
            />
          </div>
        </div>

        {/* ─── Name tag ────────────────────────────────── */}
        {showName && (
          <p
            style={{
              margin:      '4px 0 0',
              fontSize:    16,
              fontWeight:  700,
              color:       BRAND.green,
              letterSpacing: '0.01em',
            }}
          >
            {botName}
          </p>
        )}

        {/* ─── Mood label ──────────────────────────────── */}
        {showControls && (
          <p style={{ fontSize: 11, color: tc.outline, margin: '2px 0 0', height: 16, letterSpacing: '0.02em' }}>
            {LABELS[activeMood]}
          </p>
        )}

        {/* ─── Controls ────────────────────────────────── */}
        {showControls && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 5, marginTop: 8 }}>
            {(Object.keys(MOODS) as RobotMood[]).map(key => (
              <button
                key={key}
                type="button"
                onClick={() => setMood(key)}
                style={{
                  fontSize:     10.5,
                  fontFamily:   "'Inter', sans-serif",
                  padding:      '5px 8px',
                  borderRadius: 8,
                  cursor:       'pointer',
                  border:       activeMood === key ? `1.5px solid ${BRAND.green}` : `1px solid ${tc.outlineVariant}`,
                  background:   activeMood === key ? BRAND.greenLight : 'transparent',
                  color:        activeMood === key ? BRAND.greenDark : 'inherit',
                  fontWeight:   activeMood === key ? 600 : 400,
                  transition:   'all 0.15s',
                }}
              >
                {LABELS[key]}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}