import { useRef, useLayoutEffect } from 'react';
import { gsap } from 'gsap';

/** Animación de los tres puntos del pie de pago (lector / tótem). */
export function usePaymentFooterDots() {
  const dot1Ref = useRef<HTMLDivElement>(null);
  const dot2Ref = useRef<HTMLDivElement>(null);
  const dot3Ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const dotsArr = [dot1Ref.current, dot2Ref.current, dot3Ref.current];
    if (dotsArr.some(d => !d)) return;

    const tl = gsap.timeline({ repeat: -1 });
    dotsArr.forEach((dot, i) => {
      if (!dot) return;
      tl.to(
        dot,
        {
          scale: 1,
          opacity: 1,
          duration: 0.3,
          ease: 'power2.out',
        },
        i * 0.15
      );
      tl.to(
        dot,
        {
          scale: 0.6,
          opacity: 0.35,
          duration: 0.3,
          ease: 'power2.in',
        },
        i * 0.15 + 0.3
      );
    });

    return () => {
      tl.kill();
    };
  }, []);

  return { dot1Ref, dot2Ref, dot3Ref };
}
