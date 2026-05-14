import type { HTMLMotionProps } from 'motion/react';

type SlidePreset = Pick<HTMLMotionProps<'div'>, 'initial' | 'animate' | 'exit' | 'transition'>;

/** Transición lateral entre pantallas del flujo; sin movimiento si `reducedMotion`. */
export function getSlideScreenMotionProps(reducedMotion: boolean): SlidePreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, x: 0 },
      exit: { opacity: 1, x: 0 },
      transition: { duration: 0 },
    };
  }
  return {
    initial: { x: 100, opacity: 0 },
    animate: { x: 0, opacity: 1 },
    exit: { x: -100, opacity: 0 },
    transition: { duration: 0.35, ease: [0.33, 1, 0.68, 1] },
  };
}
