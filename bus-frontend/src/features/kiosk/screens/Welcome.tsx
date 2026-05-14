import { useRef } from 'react';
import { motion } from 'motion/react';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { Map as MapIcon, QrCode } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useViaje } from '@/src/application/viaje/useViaje';
import { LanguageSwitcher } from '@/src/components/Language/LanguageSwitcher';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import fondo from '@/src/assets/fondo.webp';

export default function Welcome() {
  const { t } = useTranslation();
  const { setScreen } = useViaje();
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  useGSAP(() => {
    if (!containerRef.current) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gsap.set(['.welcome-title', '.welcome-badge', '.welcome-main-btn', '.welcome-card'], {
        opacity: 1,
        y: 0,
        scale: 1,
      });
      return;
    }

    const tl = gsap.timeline();

    tl.fromTo(
      '.welcome-title',
      { y: 20, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out' },
      0.2
    );

    tl.fromTo(
      '.welcome-badge',
      { y: 20, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out' },
      0.4
    );

    tl.fromTo(
      '.welcome-main-btn',
      { scale: 0.9, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(1.7)' },
      0.6
    );

    tl.fromTo(
      '.welcome-card',
      { scale: 0.9, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.5, ease: 'power2.out', stagger: 0.15 },
      0.8
    );
  }, { scope: containerRef });

  useGSAP(() => {
    if (!containerRef.current) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduceMotion.matches) return;

    const handleMouseMove = (e: MouseEvent) => {
      const { innerWidth, innerHeight } = window;
      const x = (e.clientX / innerWidth - 0.5) * 30;
      const y = (e.clientY / innerHeight - 0.5) * 30;

      gsap.to('.welcome-bg-img', {
        x,
        y,
        scale: 1.08,
        duration: 1.2,
        ease: 'power2.out',
      });
    };

    const el = containerRef.current;
    el.addEventListener('mousemove', handleMouseMove);

    return () => {
      el.removeEventListener('mousemove', handleMouseMove);
    };
  }, { scope: containerRef });

  return (
    <motion.main
      key="welcome"
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.35 }}
      className="relative flex h-screen min-h-0 w-full flex-col overflow-hidden"
    >
      <div className="pointer-events-none fixed inset-0 z-0">
        <img
          className="welcome-bg-img h-full w-full object-cover brightness-[0.55] saturate-[0.75]"
          src={fondo}
          alt=""
          decoding="async"
          fetchPriority="high"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(160deg, rgba(26,24,21,0.72) 0%, rgba(26,24,21,0.85) 55%, rgba(242,197,58,0.35) 100%)',
          }}
          aria-hidden
        />
      </div>

      <div
        ref={containerRef}
        className="relative z-10 flex min-h-screen w-full flex-col items-center justify-center px-6 pb-36 pt-[6.3rem] sm:px-12 sm:pb-40 sm:pt-[7.2rem] lg:px-16"
      >
        <div className="mb-16 max-w-4xl text-center sm:mb-20 md:mb-24">
          <h2 className="welcome-title font-headline mb-6 text-4xl font-extrabold leading-[1.08] tracking-tight text-white opacity-0 sm:mb-8 sm:text-5xl md:text-6xl lg:text-[5.5rem]">
            {t('welcome.title')}
          </h2>
          <div className="welcome-badge inline-flex max-w-[min(100%,42rem)] flex-wrap items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-3 opacity-0 backdrop-blur-md sm:gap-3 sm:px-8 sm:py-4">
            <MapIcon className="shrink-0 text-secondary-fixed" size={28} strokeWidth={2} aria-hidden />
            <span className="text-center font-semibold uppercase tracking-[0.18em] text-secondary-fixed sm:text-left sm:text-xl md:text-2xl">
              {t('welcome.terminalBadge')}
            </span>
          </div>
        </div>

        <div className="welcome-main-btn relative z-10 flex w-full max-w-2xl flex-col items-center gap-8 opacity-0 sm:gap-10 md:gap-12">
          <button
            type="button"
            onClick={() => setScreen('SEARCH')}
            aria-label={t('welcome.startTripAria')}
            className="group relative flex h-[min(220px,28vh)] min-h-[168px] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-white/25 bg-primary active:scale-[0.98] sm:rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/80"
          >
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 to-transparent" />
            <div className="flex flex-col items-center gap-2 px-4 sm:gap-3">
              <span className="font-headline text-4xl font-extrabold tracking-widest text-white sm:text-5xl lg:text-6xl">
                {t('welcome.startTrip')}
              </span>
              <span className="font-sans text-base uppercase tracking-[0.28em] text-white/70 transition-colors group-hover:text-white sm:text-lg md:text-xl">
                {t('welcome.startTripHint')}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setScreen('TICKET_LOOKUP')}
            aria-label={t('welcome.printTicketAria')}
            className="welcome-card group flex w-full cursor-pointer items-center gap-5 rounded-xl border border-white/20 bg-primary-container/50 p-5 opacity-0 backdrop-blur-md transition-all hover:bg-primary-container/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 sm:gap-6 sm:p-6"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-secondary/20 transition-all group-hover:bg-secondary/40 sm:h-16 sm:w-16">
              <QrCode className="text-white" size={32} aria-hidden />
            </div>
            <div className="min-w-0 text-left">
              <h3 className="mb-1 font-headline text-xl font-semibold text-white sm:text-2xl">{t('welcome.printTicket')}</h3>
              <p className="text-base text-white/70 sm:text-lg">{t('welcome.printTicketDesc')}</p>
            </div>
          </button>
        </div>

        <div className="absolute bottom-8 left-6 right-6 flex items-end justify-between gap-4 sm:bottom-10 sm:left-10 sm:right-10 md:bottom-16 md:left-16 md:right-16">
          <div className="flex items-center gap-8 sm:gap-10">
            <LanguageSwitcher />
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="font-headline text-base text-white/45 sm:text-lg md:text-xl">{t('welcome.version')}</span>
            <div className="flex gap-3" role="presentation" aria-hidden>
              <span className="h-3.5 w-3.5 rounded-full bg-primary ring-2 ring-primary/35 sm:h-4 sm:w-4" />
              <span className="h-3.5 w-3.5 rounded-full bg-primary ring-2 ring-primary/35 sm:h-4 sm:w-4" />
              <span className="h-3.5 w-3.5 rounded-full bg-primary ring-2 ring-primary/35 sm:h-4 sm:w-4" />
            </div>
          </div>
        </div>
      </div>
    </motion.main>
  );
}
