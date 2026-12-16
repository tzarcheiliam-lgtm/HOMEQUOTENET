import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { ForwardParams } from './forward-params';
import './lp.css';

const sans = localFont({
  src: '../../fonts/dm-sans-latin-wght-normal.woff2',
  weight: '100 1000',
  variable: '--lb-sans',
  display: 'swap',
});

const ASSET = '/lp/legacy-builders';
const DESIGN = '/estimator/legacy-builders/design';
const PHONE = '(323) 600-4813';
const PHONE_HREF = 'tel:+13236004813';

export const metadata: Metadata = {
  title: 'Legacy Builders LA · Backyard ADUs, built by a father and son',
  description:
    'Legacy Builders LA is a family-owned design-build company. We design, permit and build backyard ADUs across Los Angeles. Get a free ADU estimate.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/lp/legacy-builders' },
};

const MODELS = [
  { id: 'studio', title: 'Studio', specs: 'About 350 sq ft · 1 bath' },
  { id: '1bed', title: 'One bedroom', specs: 'About 500 sq ft · 1 bath' },
  { id: '2bed', title: 'Two bedroom', specs: 'About 750 sq ft · 1–2 baths' },
  { id: '3bed', title: 'Three bedroom', specs: 'About 1,000 sq ft · 2 baths' },
];

const STEPS = [
  { n: '01', title: 'Visit & design', text: 'We walk your lot, help you choose and adjust a plan, and give you a detailed estimate.' },
  { n: '02', title: 'Plans & permits', text: 'Our team draws the plans and takes them through your city’s approvals.' },
  { n: '03', title: 'Build', text: 'One team runs the whole build, from the foundation to the finishes.' },
  { n: '04', title: 'Move in', text: 'A final walkthrough together, then the keys to your new backyard home.' },
];

function Img({ name, alt, className }: { name: string; alt: string; className?: string }) {
  return (
    <img
      src={`${ASSET}/${name}.webp`}
      srcSet={`${ASSET}/${name}-sm.webp 800w, ${ASSET}/${name}.webp 1600w`}
      sizes="(min-width: 900px) 50vw, 100vw"
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}

export default function LegacyBuildersLanding() {
  return (
    <div className={`lbp ${sans.variable}`}>
      <ForwardParams />

      <header className="lbp-top">
        <img src={`${ASSET}/logo_232.png`} alt="Legacy Builders LA" className="lbp-logo" width={110} height={44} />
        <a href={PHONE_HREF} className="lbp-call">Call {PHONE}</a>
      </header>

      <main id="main">
        <section className="lbp-hero">
          <div className="lbp-hero-copy">
            <p className="lbp-eyebrow">Family-owned · Los Angeles</p>
            <h1>A father and son building backyard homes across LA.</h1>
            <p className="lbp-lede">
              Legacy Builders designs, permits and builds ADUs from start to finish. Watch Marty tell the story of
              growing up on his dad Rudy’s job sites, then design yours and get a free estimate.
            </p>
            <div className="lbp-ctas">
              <a data-fwd href={`${DESIGN}?step=1`} className="lbp-btn">Design your ADU</a>
              <a href="#story" className="lbp-link">Watch our story ↓</a>
            </div>
          </div>
          <div className="lbp-video" id="story">
            <video
              controls
              playsInline
              preload="metadata"
              poster={`${ASSET}/vsl-poster.jpg`}
              src={`${ASSET}/vsl.mp4`}
              aria-label="Marty of Legacy Builders on working alongside his dad, Rudy"
            />
          </div>
        </section>

        <section className="lbp-quote">
          <blockquote>
            “For me, there’s nothing quite like finishing a project, looking back, and appreciating what my dad and I
            have built together.”
          </blockquote>
          <p>Marty, co-founder of Legacy Builders</p>
        </section>

        <section className="lbp-section">
          <p className="lbp-eyebrow">One real project</p>
          <h2>From an empty pool to a backyard home.</h2>
          <p className="lbp-sub">A Los Angeles backyard with an old, drained pool and a worn-out garage, turned into a new ADU.</p>
          <div className="lbp-before-after">
            <figure>
              <Img name="vb-before-pool" alt="The backyard before: an old, empty pool and a small garage" />
              <figcaption>Before</figcaption>
            </figure>
            <figure>
              <Img name="vb-before-build" alt="The new ADU going up beside the old pool" />
              <figcaption>During</figcaption>
            </figure>
            <figure>
              <Img name="vb-after-yard" alt="The finished ADU opening onto a refreshed pool and lawn" />
              <figcaption>After</figcaption>
            </figure>
          </div>
          <div className="lbp-pair">
            <Img name="vb-after-living" alt="The finished ADU living room with the kitchen behind it" />
            <Img name="vb-after-kitchen" alt="The finished ADU kitchen" />
          </div>
        </section>

        <section className="lbp-section lbp-dark">
          <p className="lbp-eyebrow">Built the right way</p>
          <h2>Every stage, done by one team.</h2>
          <div className="lbp-strip">
            <Img name="vb-before-pool" alt="A backyard before the build" />
            <Img name="bw-footings" alt="Footings for a backyard ADU" />
            <Img name="bw-framing" alt="Wall framing going up" />
            <Img name="lincoln-exterior" alt="A finished Legacy Builders ADU, ready to move in" />
          </div>
          <ol className="lbp-steps">
            {STEPS.map((s) => (
              <li key={s.n}>
                <span>{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="lbp-section">
          <p className="lbp-eyebrow">Finished work</p>
          <h2>Bright, open and made to last.</h2>
          <div className="lbp-gallery">
            <Img name="lincoln-dusk" alt="A finished Legacy Builders ADU at dusk" className="lbp-wide" />
            <Img name="lincoln-great-room" alt="Open living room in a finished ADU" />
            <Img name="lincoln-kitchen" alt="ADU kitchen" />
            <Img name="lincoln-bath" alt="ADU bathroom" />
            <Img name="lincoln-exterior" alt="ADU exterior" />
          </div>
        </section>

        <section className="lbp-section lbp-form" id="estimate">
          <p className="lbp-eyebrow">Free ADU estimate</p>
          <h2>Which ADU are you thinking about?</h2>
          <p className="lbp-sub">Pick one to start. A few quick taps, then we’ll show your estimate and set up a free visit.</p>
          <div className="lbp-models">
            {MODELS.map((m) => (
              <a key={m.id} data-fwd href={`${DESIGN}?step=2&model=${m.id}`} className="lbp-model">
                <strong>{m.title}</strong>
                <span>{m.specs}</span>
                <em>Start →</em>
              </a>
            ))}
          </div>
          <p className="lbp-note">
            Not sure yet? <a data-fwd href={`${DESIGN}?step=1`}>Design it step by step</a> or call us at{' '}
            <a href={PHONE_HREF}>{PHONE}</a>.
          </p>
        </section>
      </main>

      <footer className="lbp-foot">
        <img src={`${ASSET}/logo_232.png`} alt="" className="lbp-logo" width={100} height={40} />
        <p>Legacy Builders LA · Family-owned design-build · Los Angeles</p>
        <p>
          <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
        </p>
      </footer>

      <a data-fwd href={`${DESIGN}?step=1`} className="lbp-sticky">Design your ADU · free estimate</a>
    </div>
  );
}
