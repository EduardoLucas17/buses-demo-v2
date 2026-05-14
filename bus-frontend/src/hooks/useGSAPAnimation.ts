import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import type { RefObject } from "react";

gsap.registerPlugin(useGSAP);

// Screen transition: animate in from x: 100 → 0, opacity 0 → 1
export const useScreenTransition = (containerRef: RefObject<HTMLElement | null>) => {
  useGSAP(
    () => {
      if (!containerRef.current) return;

      gsap.fromTo(
        containerRef.current,
        { x: 100, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.6, ease: "power3.out" }
      );
    },
    { scope: containerRef }
  );
};

// Welcome entrance animations: title + subtitle + buttons
export const useWelcomeEntrance = (
  containerRef: RefObject<HTMLElement | null>
) => {
  useGSAP(
    () => {
      if (!containerRef.current) return;

      const tl = gsap.timeline();

      // Title
      tl.fromTo(
        ".welcome-title",
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: "power3.out" },
        0.2
      );

      // Subtitle badge
      tl.fromTo(
        ".welcome-badge",
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: "power3.out" },
        0.4
      );

      // Main button
      tl.fromTo(
        ".welcome-main-btn",
        { scale: 0.9, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.6, ease: "back.out(1.7)" },
        0.6
      );

      // Secondary cards with stagger
      tl.fromTo(
        ".welcome-card",
        { scale: 0.9, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.5, ease: "power2.out", stagger: 0.15 },
        0.8
      );
    },
    { scope: containerRef }
  );
};

// Parallax effect on background image following mouse movement
export const useParallaxBackground = (
  containerRef: RefObject<HTMLElement | null>,
  imageSelector: string = ".welcome-bg-img"
) => {
  useGSAP(
    () => {
      if (!containerRef.current) return;

      const handleMouseMove = (e: MouseEvent) => {
        const { innerWidth, innerHeight } = window;
        const x = (e.clientX / innerWidth - 0.5) * 30;
        const y = (e.clientY / innerHeight - 0.5) * 30;

        gsap.to(imageSelector, {
          x,
          y,
          duration: 1,
          ease: "power2.out",
        });
      };

      const el = containerRef.current;
      el.addEventListener("mousemove", handleMouseMove);

      return () => {
        el.removeEventListener("mousemove", handleMouseMove);
      };
    },
    { scope: containerRef }
  );
};

// Search screen: stagger entrance for origin, destination, date cards
export const useSearchStagger = (containerRef: RefObject<HTMLElement | null>) => {
  useGSAP(
    () => {
      if (!containerRef.current) return;

      gsap.fromTo(
        ".search-card",
        { y: 60, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.7,
          ease: "power3.out",
          stagger: 0.2,
        }
      );

      gsap.fromTo(
        ".search-header",
        { y: -30, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: "power3.out" }
      );

      gsap.fromTo(
        ".search-submit-btn",
        { y: 40, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: "power3.out" }
      );
    },
    { scope: containerRef }
  );
};

// Seat selection: hover scale effects on seats
export const useSeatHoverEffects = (
  containerRef: RefObject<HTMLElement | null>
) => {
  useGSAP(
    () => {
      if (!containerRef.current) return;

      const seats = containerRef.current.querySelectorAll(".seat-btn:not(.occupied)");

      seats.forEach((seat) => {
        seat.addEventListener("mouseenter", () => {
          gsap.to(seat, {
            scale: 1.1,
            duration: 0.2,
            ease: "power2.out",
          });
        });

        seat.addEventListener("mouseleave", () => {
          gsap.to(seat, {
            scale: 1,
            duration: 0.2,
            ease: "power2.out",
          });
        });
      });
    },
    { scope: containerRef }
  );
};

// Payment success timeline: CheckCircle bounce + text + progress bar
export const usePaymentSuccessTimeline = (
  containerRef: RefObject<HTMLElement | null>
) => {
  useGSAP(
    () => {
      if (!containerRef.current) return;

      const successEl = containerRef.current.querySelector(".payment-success");
      if (!successEl) return;

      const tl = gsap.timeline();

      // CheckCircle bounce
      tl.fromTo(
        ".success-icon",
        { scale: 0, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.6, ease: "back.out(1.7)" }
      );

      // Title text
      tl.fromTo(
        ".success-title",
        { y: 30, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, ease: "power3.out" },
        "-=0.3"
      );

      // Description text
      tl.fromTo(
        ".success-desc",
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, ease: "power3.out" },
        "-=0.2"
      );

      // Progress bar
      tl.fromTo(
        ".success-progress",
        { width: 0 },
        { width: "100%", duration: 3, ease: "none" },
        "-=0.2"
      );

      // Printing text
      tl.fromTo(
        ".success-printing",
        { opacity: 0 },
        { opacity: 1, duration: 0.3, ease: "power2.out" },
        "-=2"
      );
    },
    { scope: containerRef }
  );
};

// Generic fade in/out
export const useFadeIn = (
  selector: string,
  containerRef: RefObject<HTMLElement | null>,
  options: { y?: number; delay?: number } = {}
) => {
  const { y = 0, delay = 0 } = options;

  useGSAP(
    () => {
      if (!containerRef.current) return;

      gsap.fromTo(
        selector,
        { y, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: "power3.out", delay }
      );
    },
    { scope: containerRef }
  );
};
