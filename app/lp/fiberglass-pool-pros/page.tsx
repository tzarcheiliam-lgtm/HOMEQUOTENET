import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import { CallBar, EstimateForm, Motion, PoolStages } from './client';
import { AREAS, ASSET, AUSTIN, CRACK, DALLAS, FAQ, JOBS, REVIEWS, SERVICES, STEPS, type Photo } from './content';
import './pool.css';

const outfit = localFont({
  src: '../../fonts/outfit-latin-wght-normal.woff2',
  weight: '100 900',
  variable: '--fpp-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { absolute: 'Fiberglass Pool Pros · Repair and resurfacing (design preview)' },
  description: 'Design preview: fiberglass pool repair and resurfacing across Texas, Oklahoma and Louisiana.',
  robots: { index: false, follow: false },
};

function Pic({ photo, className }: { photo: Photo; className?: string }) {
  return (
    <img src={`${ASSET}/${photo.src}.webp`} width={photo.w} height={photo.h} alt={photo.alt} loading="lazy" decoding="async" className={className} />
  );
}

export default function FiberglassPoolPros() {
  // A redesign pitched to a prospect. It must never appear on the production domain.
  if (process.env.VERCEL_ENV === 'production') notFound();

  return (
    <div className={`fpp ${outfit.variable}`}>
      <Motion />

      <div className="hero">
        <header className="nav">
          <a href="#top" className="logo">
            <img src={`${ASSET}/logo-white.webp`} width={900} height={718} alt="Fiberglass Pool Pros" />
          </a>
          <nav aria-label="Main">
            <a href="#work">Work</a>
            <a href="#services">Services</a>
            <a href="#reviews">Reviews</a>
            <a href="#areas">Areas</a>
          </nav>
          <a href={DALLAS.href} className="nav-call">{DALLAS.label}</a>
        </header>
        <main id="top" className="hero-main">
          <div className="hero-copy">
            <h1>Old fiberglass pools, made new</h1>
            <p className="lead">
              Gabriel Chairez and his crew repair and resurface tired pools across Texas, Oklahoma and Louisiana.
            </p>
            <div className="hero-act">
              <a href="#estimate" className="btn">Get an estimate</a>
              <p><strong>5.0 stars</strong> from 61 Google reviews</p>
            </div>
          </div>
          <PoolStages />
        </main>
      </div>

      <section id="work" className="work">
        <h2 data-in>Same pool, before and after</h2>
        {JOBS.map((j) => (
          <article key={j.id} className={`job ${j.id}`}>
            <figure className="before" data-in>
              <Pic photo={j.before} />
              <figcaption>Before</figcaption>
            </figure>
            <figure className="after" data-in>
              <Pic photo={j.after} />
              <figcaption>After</figcaption>
            </figure>
            <div className="job-text" data-in>
              <h3>{j.title}</h3>
              <blockquote>“{j.quote}”</blockquote>
              <p>{j.by}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="crack">
        <div className="crack-head" data-in>
          <h2>Cracks get fixed, not hidden</h2>
          <p className="lead">April Courtney photographed this repair on their own pool.</p>
        </div>
        <ol>
          {CRACK.map((c) => (
            <li key={c.photo.src} data-in>
              <Pic photo={c.photo} />
              <p>{c.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="services" className="services">
        <h2 data-in>What we fix</h2>
        <ul>
          {SERVICES.map(([name, text]) => (
            <li key={name} data-in>
              <h3>{name}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="reviews" className="reviews">
        <h2 data-in>“Showroom new!”</h2>
        <p className="lead" data-in>
          Darcie Wells, on an almost 50-year-old fiberglass pool. One of 61 Google reviews, averaging 5.0 stars.
        </p>
        <div className="reviews-row">
          <Pic photo={{ src: 'carter', w: 384, h: 512, alt: 'Carter Wickersham’s finished pool, full of bright blue water' }} />
          <div className="reviews-list">
            {REVIEWS.map(([q, who, when]) => (
              <figure key={who} data-in>
                <blockquote>“{q}”</blockquote>
                <figcaption>{who}, {when}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="steps">
        <h2 data-in>From first call to first swim</h2>
        <ol>
          {STEPS.map(([name, text, quote, by]) => (
            <li key={name}>
              <div data-in>
                <h3>{name}</h3>
                <p>{text}</p>
              </div>
              <figure data-in>
                <blockquote>{quote}</blockquote>
                <figcaption>{by}</figcaption>
              </figure>
            </li>
          ))}
        </ol>
      </section>

      <section id="areas" className="areas">
        <div className="areas-head" data-in>
          <h2>Three states, two offices</h2>
          <Pic photo={{ src: 'roger', w: 384, h: 512, alt: 'Roger Gendron’s repaired pool under live oaks' }} />
        </div>
        <dl>
          {AREAS.map(([name, cities]) => (
            <div key={name} data-in>
              <dt>{name}</dt>
              <dd>{cities}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="faq">
        <h2 data-in>Good questions</h2>
        <div>
          {FAQ.map(([q, a], i) => (
            <details key={q} name="faq" open={i === 0} data-in>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="estimate" className="estimate">
        <div data-in>
          <h2>Tell us about your pool</h2>
          <p className="lead">Gabriel will come out, take a look and give you a price.</p>
        </div>
        <EstimateForm />
      </section>

      <footer className="foot">
        <div className="foot-row">
          <img src={`${ASSET}/logo-white.webp`} width={900} height={718} alt="Fiberglass Pool Pros" loading="lazy" />
          <address>
            <h2>Carrollton office</h2>
            <a href={DALLAS.href}>{DALLAS.label}</a>
            <p>2145 N Josey Lane, Suite 116-132<br />Carrollton, TX 75006</p>
          </address>
          <address>
            <h2>Austin office</h2>
            <a href={AUSTIN.href}>{AUSTIN.label}</a>
            <p>1912 E William Cannon Dr.<br />Austin, TX 78744</p>
          </address>
          <div>
            <h2>Hours</h2>
            <p>Monday to Friday, 7 am to 5 pm<br />Saturday, 7 am to 12 pm</p>
            <p><a href="mailto:FiberglassPoolPros1@gmail.com">FiberglassPoolPros1@gmail.com</a></p>
          </div>
        </div>
        <p className="foot-note">
          Design preview by HomeQuote Network for Fiberglass Pool Pros. This is not the company’s live website. Photos and quotes are from customers’ Google reviews.
        </p>
      </footer>

      <CallBar>
        <a href={DALLAS.href}>Call</a>
        <a href="#estimate" className="btn">Get an estimate</a>
      </CallBar>
    </div>
  );
}
