import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { ForwardParams } from './forward-params';
import { LpMotion, ModelCard, PhotoIn, Reveal, ScrollHeader, Stagger, StaggerItem, StickyCta, StoryVideo } from './motion';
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
    'Legacy Builders LA is a father-and-son ADU company. We design, permit and build backyard ADUs across Los Angeles. See your ADU’s starting price.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/lp/legacy-builders' },
  openGraph: {
    title: 'Legacy Builders LA · Backyard ADUs',
    description: 'Father-and-son ADU builders. Pick a floor plan and see your starting price. Licensed & insured, CSLB #1143149.',
    url: '/lp/legacy-builders',
    siteName: 'Legacy Builders LA',
    type: 'website',
    images: [{ url: '/lp/legacy-builders/og.jpg', width: 1200, height: 630, alt: 'A finished Legacy Builders backyard ADU' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Legacy Builders LA · Backyard ADUs',
    description: 'Father-and-son ADU builders. Pick a floor plan and see your starting price.',
    images: ['/lp/legacy-builders/og.jpg'],
  },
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
    <LpMotion>
    <div className={`lbp ${sans.variable}`}>
      <ForwardParams />

      <ScrollHeader className="lbp-top">
        <img src={`${ASSET}/logo_232.png`} alt="Legacy Builders LA" className="lbp-logo" width={110} height={44} />
        <a href={PHONE_HREF} className="lbp-call">Call {PHONE}</a>
      </ScrollHeader>

      <main id="main">
        {/* The hero is plain HTML, no fade-in: it shows before JavaScript loads (Facebook and Instagram in-app browsers). */}
        <section className="lbp-hero">
          <div className="lbp-hero-copy">
            <p className="lbp-eyebrow">Father &amp; son · Los Angeles</p>
            <h1>Backyard ADUs across LA, designed, permitted and built by a father and son.</h1>
            <p className="lbp-lede">
              We design, permit and build your ADU start to finish. Pick a plan and see your starting price in about a minute.
            </p>
            <div className="lbp-ctas">
              <a data-fwd href={`${DESIGN}?step=1`} className="lbp-btn">See my ADU price</a>
              <a href="#story" className="lbp-link">Watch Marty’s story (1:24) ↓</a>
            </div>
            <p className="lbp-micro">5 quick taps, then we’ll ask where to send it. No obligation.<br />Licensed, bonded &amp; insured · CSLB #1143149</p>
          </div>
          <div id="story" className="lbp-video">
            <StoryVideo
              src={`${ASSET}/vsl.mp4`}
              poster={`${ASSET}/vsl-poster.jpg`}
              label="Marty of Legacy Builders on growing up on his dad Rudy’s job sites"
              caption="Marty on growing up on his dad Rudy’s job sites · 1:24"
            />
          </div>
        </section>

        <section className="lbp-section lbp-quick" data-hide-sticky>
          <Reveal>
            <h2 className="lbp-quick-h">Which ADU are you thinking about?</h2>
          </Reveal>
          <Stagger className="lbp-models lbp-models-compact" gap={0.06}>
            {MODELS.map((m) => (
              <ModelCard key={m.id} href={`${DESIGN}?step=2&model=${m.id}`} className="lbp-model">
                <strong>{m.title}</strong>
                <span>{m.specs}</span>
                <em>See price →</em>
              </ModelCard>
            ))}
          </Stagger>
        </section>

        <Reveal as="section" className="lbp-quote">
          <blockquote>
            “For me, there’s nothing quite like finishing a project, looking back, and appreciating what my dad and I
            have built together.”
          </blockquote>
          <p>Marty, co-founder of Legacy Builders</p>
        </Reveal>

        <section className="lbp-section">
          <Reveal>
            <p className="lbp-eyebrow">Finished work</p>
            <h2>One of our finished ADUs in Los Angeles.</h2>
          </Reveal>
          <div className="lbp-gallery">
            <PhotoIn className="lbp-wide"><Img name="lincoln-exterior-2" alt="A finished Legacy Builders ADU with a gable roof, lit sconces and a wood front door" /></PhotoIn>
            <PhotoIn delay={0.08}><Img name="lincoln-great-room" alt="Open living room in a finished ADU" /></PhotoIn>
            <PhotoIn delay={0.16}><Img name="lincoln-kitchen-2" alt="ADU kitchen with sage cabinets and a farmhouse sink" /></PhotoIn>
            <PhotoIn delay={0.24}><Img name="lincoln-bath" alt="ADU bathroom" /></PhotoIn>
            <PhotoIn delay={0.32}><Img name="lincoln-kitchen" alt="The ADU kitchen and dining area" /></PhotoIn>
          </div>
        </section>

        <section className="lbp-section">
          <Reveal>
            <p className="lbp-eyebrow">One real project</p>
            <h2>From an empty pool to a backyard home.</h2>
            <p className="lbp-sub">A Los Angeles backyard with an old, drained pool and a worn-out garage, turned into a new ADU.</p>
          </Reveal>
          <div className="lbp-before-after">
            <PhotoIn className="lbp-fig" delay={0.0}>
              <figure>
                <Img name="vb-before-pool" alt="The backyard before: an old, empty pool and a small garage" />
                <figcaption>Before</figcaption>
              </figure>
            </PhotoIn>
            <PhotoIn className="lbp-fig" delay={0.12}>
              <figure>
                <Img name="vb-before-build" alt="The new ADU going up beside the old pool" />
                <figcaption>During</figcaption>
              </figure>
            </PhotoIn>
            <PhotoIn className="lbp-fig" delay={0.24}>
              <figure>
                <Img name="vb-after-yard" alt="The finished ADU opening onto a refreshed pool and lawn" />
                <figcaption>After</figcaption>
              </figure>
            </PhotoIn>
          </div>
          <div className="lbp-pair">
            <PhotoIn><Img name="vb-after-living" alt="The finished ADU living room with the kitchen behind it" /></PhotoIn>
            <PhotoIn delay={0.12}><Img name="vb-after-kitchen" alt="The finished ADU kitchen" /></PhotoIn>
          </div>
        </section>

        <section className="lbp-section lbp-dark">
          <Reveal>
            <p className="lbp-eyebrow">Built the right way</p>
            <h2>Every stage, done by one team.</h2>
          </Reveal>
          <div className="lbp-strip">
            {/* One project (Burwood), start to finish: the cleared yard, the foundation forms, the framed shell, the finished living room. */}
            <PhotoIn><Img name="bw-lot" alt="The backyard before the build, full of old junk" /></PhotoIn>
            <PhotoIn delay={0.1}><Img name="bw-forms" alt="Foundation forms set for the new ADU" /></PhotoIn>
            <PhotoIn delay={0.2}><Img name="bw-shell" alt="The ADU framed and sided, with the inside framing showing through the door" /></PhotoIn>
            <PhotoIn delay={0.3}><Img name="bw-living" alt="The finished ADU living room, ready to move in" /></PhotoIn>
          </div>
          <Stagger className="lbp-steps" gap={0.12}>
            {STEPS.map((s) => (
              <StaggerItem key={s.n}>
                <span>{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        <section className="lbp-section lbp-form" id="estimate" data-hide-sticky>
          <Reveal>
            <p className="lbp-eyebrow">Free ADU estimate</p>
            <h2>Ready to see your price?</h2>
            <p className="lbp-sub">Pick one to start. A few quick taps, then we’ll show your starting price and set up a free visit.</p>
          </Reveal>
          <Stagger className="lbp-models" gap={0.08}>
            {MODELS.map((m) => (
              <ModelCard key={m.id} href={`${DESIGN}?step=2&model=${m.id}`} className="lbp-model">
                <strong>{m.title}</strong>
                <span>{m.specs}</span>
                <em>See price →</em>
              </ModelCard>
            ))}
          </Stagger>
          <p className="lbp-note">
            Not sure yet? <a data-fwd href={`${DESIGN}?step=1`}>Design it step by step</a> or call us at{' '}
            <a href={PHONE_HREF}>{PHONE}</a>.
          </p>
        </section>
      </main>

      <footer className="lbp-foot">
        <img src={`${ASSET}/logo_232.png`} alt="" className="lbp-logo" width={100} height={40} />
        <p>Legacy Builders LA Inc · Father-and-son ADU builders · Los Angeles</p>
        <p>Licensed, bonded &amp; insured · CSLB #1143149 (B General Building)</p>
        <p>
          <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
        </p>
      </footer>

      <StickyCta href={`${DESIGN}?step=1`} className="lbp-sticky">See my ADU price · free</StickyCta>
    </div>
    </LpMotion>
  );
}
