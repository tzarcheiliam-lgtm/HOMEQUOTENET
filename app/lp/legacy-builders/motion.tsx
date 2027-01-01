'use client';

/**
 * Motion for the Legacy Builders landing page (motion/react, LazyMotion with
 * domAnimation only). Everything is a small client island inside the
 * server-rendered page: the HTML and copy are the same without JavaScript.
 * Reduced motion: MotionConfig reducedMotion="user" keeps opacity changes and
 * drops movement; the sticky bar and header still work.
 */
import { LazyMotion, MotionConfig, domAnimation, m, useMotionValueEvent, useScroll, AnimatePresence, type Variants } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { forwardHref } from './forward-params';

const EASE = [0.22, 1, 0.36, 1] as const;

export function LpMotion({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.7, ease: EASE }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

const rise: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0 },
};

/** Fades and rises into place the first time it scrolls into view. */
export function Reveal({ children, className, delay = 0, as = 'div' }: { children: ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'figure' | 'li' }) {
  const Tag = m[as];
  return (
    <Tag className={className} variants={rise} initial="hidden" whileInView="show" viewport={{ once: true, margin: '0px 0px -12% 0px' }} transition={{ duration: 0.7, ease: EASE, delay }}>
      {children}
    </Tag>
  );
}

/** Children (each a <StaggerItem>) come in one after another. */
export function Stagger({ children, className, gap = 0.09, onLoad = false }: { children: ReactNode; className?: string; gap?: number; onLoad?: boolean }) {
  const parent: Variants = { hidden: {}, show: { transition: { staggerChildren: gap } } };
  return onLoad ? (
    <m.div className={className} variants={parent} initial="hidden" animate="show">
      {children}
    </m.div>
  ) : (
    <m.div className={className} variants={parent} initial="hidden" whileInView="show" viewport={{ once: true, margin: '0px 0px -10% 0px' }}>
      {children}
    </m.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <m.div className={className} variants={rise} transition={{ duration: 0.75, ease: EASE }}>
      {children}
    </m.div>
  );
}

/** A photo that eases in from a slight zoom as it enters the screen. */
export function PhotoIn({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, scale: 1.06 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 1.1, ease: EASE, delay }}
    >
      {children}
    </m.div>
  );
}

/** Header: gains a hairline and shadow once the page scrolls. */
export function ScrollHeader({ children, className }: { children: ReactNode; className?: string }) {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 8));
  return (
    <header className={className} data-scrolled={scrolled ? '' : undefined}>
      {children}
    </header>
  );
}

/**
 * Phones: the "See my ADU price" bar slides up after the hero's own button has
 * scrolled away, and slides back down while a section with its own model
 * buttons ([data-hide-sticky]) is on screen.
 */
export function StickyCta({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const { scrollY } = useScroll();
  const [pastHero, setPastHero] = useState(false);
  const [atForm, setAtForm] = useState(false);
  // Mounted after ForwardParams ran: carry the ad's UTMs / fbclid itself.
  const [link, setLink] = useState(href);
  useEffect(() => setLink(forwardHref(href, window.location.search)), [href]);
  useMotionValueEvent(scrollY, 'change', (y) => setPastHero(y > window.innerHeight * 0.6));
  useEffect(() => {
    // Every section with its own model buttons (#estimate and the quick picker under the video).
    const els = Array.from(document.querySelectorAll('[data-hide-sticky]'));
    if (!els.length || typeof IntersectionObserver === 'undefined') return;
    const visible = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target));
        setAtForm(visible.size > 0);
      },
      { threshold: 0.15 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  const show = pastHero && !atForm;
  return (
    <AnimatePresence>
      {show ? (
        <m.a
          key="sticky"
          href={link}
          className={className}
          initial={{ y: 90, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 90, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        >
          {children}
        </m.a>
      ) : null}
    </AnimatePresence>
  );
}

/** A model card that lifts on hover and presses on tap. */
export function ModelCard({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <m.a
      data-fwd
      href={href}
      className={className}
      variants={rise}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
    >
      {children}
    </m.a>
  );
}

/**
 * Marty's video: the poster with a large play button and a caption until it is
 * tapped, then the native player with sound and controls. The captions are
 * burned into the video, so it also works muted.
 */
export function StoryVideo({ src, poster, label, caption }: { src: string; poster: string; label: string; caption: string }) {
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  return (
    <div className="lbp-player">
      <video
        ref={ref}
        controls={playing}
        playsInline
        preload="metadata"
        poster={poster}
        src={src}
        aria-label={label}
        onPlay={() => setPlaying(true)}
      />
      {playing ? null : (
        <button
          type="button"
          className="lbp-play"
          onClick={() => {
            setPlaying(true);
            void ref.current?.play();
          }}
        >
          <span className="lbp-play-icon" aria-hidden="true" />
          <span className="lbp-play-text">{caption}</span>
          <span className="sr-only">Play the video</span>
        </button>
      )}
    </div>
  );
}
