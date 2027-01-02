import type { ConfiguratorSpec } from '../configurator/types.ts';
import type { Answers, GalleryImage } from '../types.ts';
import type { ExampleFinancing } from '../demo-financing.ts';

/**
 * The simple mobile funnel (ContractorEstimatorConfig.experience === 'funnel'):
 * a landing page, then one question per screen ("Select your pool size.",
 * "Choose your finish.", "Add the extras.", then follow-up steps only when
 * a pick asks for them, e.g. "Choose your spa."), each with a photo on top that
 * swaps with the selected option, then the contact step (the range is revealed
 * only after it) and the booking step.
 *
 * A spec only maps taps to the trade template's answers. When `configurator`
 * is set (pool), options pick configurator models and rows and pricing reuses
 * the configurator mapping (selectionToAnswers / estimateSelection, never the
 * Go Luxe bundle); without it (e.g. a future bathroom or kitchen funnel),
 * options carry template answers directly. Either way the result goes through
 * computeEstimate on the merged template, so the lead route can re-price it.
 *
 * Plain JSON (no functions) so it can be passed from the server page to the
 * client. Step and option ids are a contract with the URL (?step=...&size=...),
 * sessionStorage, the lead route and the tests: do not rename.
 */

/** A photo shown above a step's question. `srcSm` is the smaller copy for phones (srcset). */
/** Pixel widths of `srcSm` and `src`, for the srcset. Default 1200 / 1800 (the configurator files). */
export type FunnelPhotoWidths = { sm: number; full: number };

export type FunnelPhoto = {
  src: string;
  srcSm?: string;
  widths?: FunnelPhotoWidths;
  alt: string;
  /** Used when `src` is missing (e.g. a plan image not made yet): the screen swaps to it on error. */
  fallback?: { src: string; srcSm?: string; alt: string };
};

/**
 * Which photo a step shows, declaratively:
 * - option: one photo per option id of THIS step (the selected option's photo).
 * - view:   a configurator view (lib/estimator/configurator) resolved from the
 *           whole funnel selection, e.g. 'aerial' -> "aerial-porcelain-pebble-spa".
 *           Needs FunnelSpec.configurator.
 */
export type FunnelPhotoRule =
  | { kind: 'option'; photos: Record<string, FunnelPhoto> }
  | { kind: 'view'; view: string }
  /**
   * matrix: one photo per option of THIS step AND the pick of another step
   * (`stepId`, earlier or later; its default while it has no pick), e.g. the
   * bathroom's "Choose your layout." photo per layout and finish:
   * photos[optionId][otherPick]. Key "<stepId>-<optionId>-<otherPick>".
   */
  | { kind: 'matrix'; stepId: string; photos: Record<string, Record<string, FunnelPhoto>> }
  /**
   * variants: photos keyed by THIS step's option plus the picks of several
   * other steps, so a later step shows the same room with the earlier picks
   * still in it (bathroom / kitchen: size x finish x layout). Each photo names
   * the picks it shows in `when` (THIS step's option is required; another
   * step left out of `when` matches any pick). The photo whose picks match
   * best wins, compared step by step in `by` order (most important first):
   * an exact pick beats a wildcard, which beats a different pick; for an
   * `ordered` step (e.g. size) a different pick counts by its distance in that
   * step's option order, so a missing size falls back to the NEAREST size.
   * Ties go to the photo listed first. Key: the file name ("layout-walkin-luxe-guest").
   */
  | { kind: 'variants'; by: FunnelPhotoDimension[]; photos: FunnelPhotoVariant[] };

/** A step whose pick chooses among a variants rule's photos. */
export type FunnelPhotoDimension = { stepId: string; ordered?: boolean };

/** One photo of a variants rule and the picks it shows (step id -> option id). */
export type FunnelPhotoVariant = { when: Record<string, string>; photo: FunnelPhoto };

export type FunnelOption = {
  /** Unique within the step; used in the URL and sessionStorage. */
  id: string;
  /** e.g. "Classic". */
  title: string;
  /** One grey line, e.g. "About 30 × 15 ft". */
  subtitle: string;
  /**
   * Shorter title for the one-line recap on the price card, e.g. "Full backyard". Default: title.
   * '' leaves the pick out of the recap (e.g. "Add a spa" when the spa step's pick says it).
   */
  short?: string;
  /** Configurator model id this option selects (needs FunnelSpec.configurator). */
  model?: string;
  /** Configurator row ids this option turns on (needs FunnelSpec.configurator). */
  rows?: string[];
  /**
   * Template answers laid over the top (each replaces the question it names),
   * after the configurator mapping. Without a configurator this is the
   * option's whole mapping.
   */
  answers?: Answers;
  /** Template answers ADDED to what the mapping already picked (a multi question keeps its other picks), e.g. one more backyard extra. */
  addAnswers?: Answers;
};

export type FunnelStep = {
  /** e.g. "size". Also the URL param name for the step's pick. */
  id: string;
  /** The one question, e.g. "Select your pool size." */
  label: string;
  options: FunnelOption[];
  /** Option selected when the step is first shown. Default: the first option. */
  defaultOption?: string;
  photo: FunnelPhotoRule;
  /**
   * How the photo fills the card: 'cover' (fills the card, its edges cropped
   * where the photo's shape differs from the card's) or 'contain' (the whole
   * photo, on `photoBackdrop`). Default: FunnelSpec.photoFrame.fit, else
   * 'cover' for view and matrix rules and 'contain' for option rules (the pool).
   * See stepPhotoFrame (lib/estimator/funnel/engine.ts).
   */
  photoFit?: 'cover' | 'contain';
  /**
   * Scale of a contained photo (1 = the whole photo). Default:
   * FunnelSpec.photoFrame.zoom, else 1.3 (the pool's plan drawings and
   * follow-up photos, zoomed in past their white margins). Ignored for 'cover'.
   */
  photoZoom?: number;
  /**
   * What fills the card around a contained photo: 'white' (plan drawings on
   * white) or 'blur' (a soft, blurred copy of the same photo, for room photos
   * shown whole). Default: FunnelSpec.photoFrame.backdrop, else 'white'.
   * With 'white' a fallback photo always covers the card; with 'blur' it is
   * shown whole too.
   */
  photoBackdrop?: 'white' | 'blur';
  /** Primary button text. Default "Continue" (FunnelSpec.finalCta on whichever step is last on the path). */
  cta?: string;
  /**
   * A follow-up step: shown only when an EARLIER step's pick is one of `anyOf`
   * (e.g. "Choose your spa." after "Add a spa"). Hidden steps have no pick in
   * the selection, are not counted in "STEP n OF m" and price nothing.
   */
  showWhen?: { stepId: string; anyOf: string[] };
};

export type FunnelLanding = {
  /** Dark announcement bar text (dismissible), e.g. the service area. */
  announcement: string;
  /** Huge centred headline, at most two short lines on a phone. */
  headline: string;
  subline: string;
  /** Primary button, e.g. "Design your pool". */
  cta: string;
  heroPhoto: { src: string; srcSm?: string };
  heroAlt: string;
  /** CSS object-position for the hero photo. Default: '50% 72%' (low, for renders with a big sky). */
  heroPosition?: string;
  /** Shown instead of heroPhoto when the server finds its file missing (e.g. a photo not generated yet). */
  heroFallback?: { src: string; srcSm?: string; alt: string };
  /**
   * The logo's width / height (default 2.38, the Pool Masters mark) and, for a
   * round badge too small to read in the header, a wordmark set next to it.
   */
  logo?: { aspect?: number; wordmark?: string };
  /** Line under "Recent {name} projects" (only with projects). Default: "Real backyards we remodeled, photographed as built." */
  projectsNote?: string;
  /** Optional, below the fold: a few real finished jobs (never AI-edited). */
  projects?: GalleryImage[];
  /** Optional: a few of the contractor's real 5-star Google reviews under the button (lib/estimator/reviews.ts). */
  reviews?: FunnelReviewsConfig;
  /**
   * Optional Buildoly-homepage sections below the hero (a builder's own landing, e.g. Legacy Builders):
   * each renders only when set, in this order: intro, models, standards, timeline, (projects), testimonial, closing.
   * The pool, bathroom, kitchen, ADU and roofing funnels set none of them.
   */
  intro?: FunnelLandingIntro;
  models?: FunnelLandingModels;
  standards?: FunnelLandingStandards;
  timeline?: FunnelLandingTimeline;
  /** A real client's words (from their own testimonial), after the projects. */
  testimonial?: FunnelLandingTestimonial;
  closing?: FunnelLandingClosing;
};

/** A landing photo (below the fold, lazy): `srcSm` for phones. */
export type FunnelLandingPhoto = { src: string; srcSm?: string; alt: string };

/** "We design and build backyard ADUs …" beside a floor plan, with a small chip (e.g. the service area). */
export type FunnelLandingIntro = { headline: string; chip?: string; photo: FunnelLandingPhoto };

/**
 * The models, one card each (photo, name, specs, one line, a button). Each button opens the
 * design steps with that option of the FIRST step already picked (/design?step=1&<stepId>=<optionId>).
 * No price is shown (prices are revealed only after the contact step).
 */
export type FunnelLandingModels = {
  heading: string;
  subline?: string;
  /** Button on each card, e.g. "Design this model". */
  cta: string;
  items: { optionId: string; title: string; specs: string; tagline: string; photo: FunnelLandingPhoto }[];
  /** Small line under the cards, e.g. "Don't see your layout? Ask about custom plans on your call." */
  note?: string;
};

/** "Standard on every …": three tiles, photo + title + one line. */
export type FunnelLandingStandards = { heading: string; items: { title: string; text: string; photo: FunnelLandingPhoto }[] };

/** "From first call to move-in": numbered steps with a time label each, and a footnote. */
export type FunnelLandingTimeline = {
  heading: string;
  items: { when: string; title: string; text: string }[];
  note?: string;
};

/** The closing full-bleed photo with a headline and the button. */
export type FunnelLandingClosing = { headline: string; subline?: string; photo: FunnelLandingPhoto };

/** One client's quote, verbatim (cut only at sentence breaks), with their first name, a short line about their project and a photo of it. */
export type FunnelLandingTestimonial = { quote: string; name: string; detail?: string; photo?: FunnelLandingPhoto };

/**
 * A contractor's brand colour for every action (buttons, the selected card, the progress bar, focus rings),
 * replacing the funnel's default blue. Set as CSS variables on the funnel's root (funnelThemeStyle).
 */
export type FunnelTheme = {
  accent: string;
  accentHover: string;
  accentPress: string;
  /** The accent for small text on the off-white page (at least 4.5:1). */
  accentInk: string;
  /** Focus ring colour, usually the accent at about 35% opacity. */
  focus: string;
};

/**
 * Google reviews under the landing's button. Only 5-star reviews with text are
 * shown, never the average rating or the review count, under a heading that
 * does not claim to be all the reviews (FTC 16 CFR 465). Nothing renders when
 * GOOGLE_PLACES_API_KEY is missing, Google fails or no review qualifies.
 */
export type FunnelReviewsConfig = {
  enabled: boolean;
  /** The business's Google place id. Preferred: when set, no lookup is made. */
  googlePlaceId?: string;
  /** Without a place id: a Text Search whose result must match strictly (else nothing shows). */
  lookup?: GoogleBusinessMatch;
  /** e.g. "What Pool Masters customers say". Default: "What {contractorName} customers say". */
  heading?: string;
  /** Reviews shown, newest first (default 3, at most 5: Google returns up to 5). */
  max?: number;
};

/** How a Text Search result is recognised as this business (out-of-state namesakes are rejected). */
export type GoogleBusinessMatch = {
  /** e.g. "Pool Masters Sherman Oaks CA". */
  query: string;
  /** Words the Google name must contain, e.g. "Pool Masters". */
  name: string;
  /** The business's website host, e.g. "poolmastersla.com" (a match on its own, with the name). */
  websiteHost?: string;
  /** Two-letter state the address must be in when Google gives one, e.g. "CA". */
  state?: string;
  /** Cities / neighbourhoods that count as a match, e.g. ["Sherman Oaks"]. */
  places?: string[];
  /** ZIP codes that count as a match, e.g. ["91403", "91423"]. */
  postalCodes?: string[];
  /**
   * When true, a result whose Google name is exactly `name` (case and punctuation
   * aside) matches even without an address: service-area businesses hide theirs.
   * The state must still not contradict, and two such results = ambiguous = none.
   */
  exactName?: boolean;
};

export type FunnelContactStep = {
  /** Small caps label above the heading, e.g. "LAST STEP". */
  eyebrow: string;
  /** e.g. "Your estimate is ready." */
  headline: string;
  /** Second (grey) line, e.g. "Where should we send it?" */
  subline: string;
  /** Submit button, e.g. "Get my estimate". */
  cta: string;
  /**
   * The ownership question under the address, e.g. "Are you the homeowner?"
   * with "Yes" / "No" (the lead's homeowner yes / no).
   * Always asked: the lead funnel's qualification rules read it, so it is never
   * assumed. The address (Google suggestions when GOOGLE_PLACES_API_KEY is set)
   * is always asked too: its ZIP gates the service area.
   */
  homeowner: { label: string; yes: string; no: string };
  /** Trust line under the button; only truthful facts (no reviews or ratings unless real and published). */
  trustLine: string;
};

export type FunnelBookingStep = {
  /** e.g. "Book your free consultation". */
  headline: string;
  /** Small caps over the range; `{options}` is replaced with the picked options' short titles (or titles) joined by " · ". */
  priceEyebrow: string;
  /** Line under the range, e.g. "Ballpark, not a quote: ...". */
  priceNote: string;
  /** Short financing line shown with a "See details" toggle (the contractor's financingDisclosure); no payment amounts. */
  financingLabel?: string;
  /**
   * DEMO ONLY: example terms for "or from $649/mo*" under the range, shown
   * only with ?demo=financing (lib/estimator/demo-financing.ts). Replace with
   * the lender's real terms before ever showing it without the flag.
   */
  exampleFinancing?: ExampleFinancing;
  /**
   * Show exampleFinancing to every visitor (no ?demo flag, no "Demo" badge), with its
   * fine print behind "See details". Only for a contractor whose owner approved the
   * terms shown; the monthly figure is an example, never an offer of credit.
   */
  financingLive?: boolean;
  /** Heading of the booking card above the scheduler. */
  bookingTitle: string;
  /** e.g. "Prefer to talk now? Call". The contractor's phone follows. */
  callPrompt?: string;
  /** Instead of a range when nothing priced was picked. Default: "Priced at your free on-site visit". */
  noRangeText?: string;
  /**
   * How the price shows to the homeowner (booking screen and shared design link):
   * 'range' (default) "$175,000 – $196,000", or 'startingFrom' "Starting from $175,000" (the low end).
   */
  priceDisplay?: 'range' | 'startingFrom';
  /**
   * Qualified without a calendar to book on: what happens next. Default: "We’ll call you
   * within one business day to talk through it and set up your free on-site estimate."
   */
  followUpText?: string;
  /**
   * Not the homeowner, saved for review: `{name}` is the contractor's name. Default: "We book
   * on-site estimates online with homeowners. Your details are saved, and the {name} team
   * will review them before we can confirm a fit."
   */
  reviewText?: string;
};

/** One gallery photo: the full picture (lightbox, its own size) and a 4:3 thumbnail for the grid. */
export type FunnelGalleryPhoto = {
  src: string;
  thumb: string;
  width: number;
  height: number;
  caption: string;
  alt: string;
  /** Marks a construction photo (a small badge on the tile). Default: finished. */
  stage?: 'before' | 'during';
};

/** One job: its photos in order (the first is the large cover tile). Named by neighbourhood, never an address. */
export type FunnelGalleryProject = {
  id: string;
  title: string;
  /** A few words for the jump link, e.g. "ADU + pool" (shown after the place). */
  short: string;
  place: string;
  scope?: string;
  photos: FunnelGalleryPhoto[];
};

/** A builder's photo gallery (/estimator/[slug]/gallery): real project photos, one section per project. */
export type FunnelGallery = {
  heading: string;
  subline?: string;
  projects: FunnelGalleryProject[];
};

export type FunnelSpec = {
  landing: FunnelLanding;
  /** Optional: a gallery page of real project photos, linked from the landing's header and projects. */
  gallery?: FunnelGallery;
  /** Optional brand colour for every action (default: the funnel's blue). */
  theme?: FunnelTheme;
  /** One question per screen, in order ("STEP n OF m", m = the steps shown on this path, see showWhen). */
  steps: FunnelStep[];
  /** Button of the last step shown on the path, e.g. "Get my estimate". Default: that step's cta, else "Continue". */
  finalCta?: string;
  /**
   * Configurator group ids whose lines the lead summary leaves out because the
   * steps say it better (the steps' own lines name the real picks, e.g. the
   * coping or the kind of spa the configurator rows only approximate).
   */
  summaryReplacesGroups?: string[];
  contactStep: FunnelContactStep;
  bookingStep: FunnelBookingStep;
  /**
   * The configurator whose models, rows and photo views the options use (pool).
   * Its Go Luxe bundle is never applied by the funnel.
   */
  configurator?: ConfiguratorSpec;
  /** Template answers every design starts from when there is no configurator (it has its own baseAnswers). */
  baseAnswers?: Answers;
  /**
   * Default photo framing of every step (each step's photoFit / photoZoom /
   * photoBackdrop wins). Unset (the pool): option rules contain at 1.3 on
   * white, view and matrix rules cover. The bathroom and kitchen show every
   * room photo whole ({ fit: 'contain', zoom: 1, backdrop: 'blur' }): the
   * 3:2 photos are taller than the card (7:4, 2.8:1 on short phones, 2.2:1
   * on laptops), so 'cover' cut off their top and bottom.
   */
  photoFrame?: FunnelPhotoFrame;
  /**
   * A one-line recap under the step photo from step 2 on, e.g. "Your design: Full bath · Luxe · Walk-in shower":
   * the picks so far (option `short`, else title; '' leaves one out), including this step's, so it grows as
   * they pick. `label` is the words before the colon. Unset (the pool): no recap. Hidden on short phones
   * (iPhone SE) so the button stays on screen.
   */
  designRecap?: { label: string };
  /** One quiet line in the page footer (and under the embed's column): photos are example designs. Never on a photo. */
  photoNote?: string;
  /**
   * Roofing: a first screen, before the steps, that asks for the home address
   * and measures the roof from above (Google Solar API, see
   * lib/estimator/roofing). It counts as "STEP 1" and its address fills the
   * contact step (not asked again). Unset (pool, bathroom, kitchen): none.
   */
  addressFirst?: FunnelAddressStep;
  /**
   * Meta description of the /design page; `{noun}` = the template's projectNoun, `{name}` = the
   * contractor. Default: "Three quick picks, then a ballpark price for your {noun} from {name} and a free on-site estimate."
   */
  designDescription?: string;
};

/**
 * The roofing funnel's address screen (FunnelSpec.addressFirst). Every line is
 * the spec's own words; nothing here is a price.
 */
export type FunnelAddressStep = {
  kind: 'roof';
  /** e.g. "Where's your home?" */
  label: string;
  /** e.g. "We'll find your roof from above to size it." */
  subline: string;
  /** Button while no roof is found yet, e.g. "Find my roof". */
  cta: string;
  /** Heading once Google measured the roof, e.g. "We found your roof." */
  foundLabel: string;
  /** Heading when the roof could not be measured: the home-size bands are asked instead, e.g. "How big is your home?" */
  bandLabel: string;
  /** One line over the bands, e.g. "We couldn't measure your roof from above, so we'll size it from your home." */
  notFoundText: string;
  /** The photo above the address field (a home), shown until a satellite photo replaces it. */
  photo: FunnelPhoto;
};

/** How a step's photo sits in its card (FunnelStep.photoFit / photoZoom / photoBackdrop). */
export type FunnelPhotoFrame = { fit?: 'cover' | 'contain'; zoom?: number; backdrop?: 'white' | 'blur' };

/** What the homeowner picked: option id per step id (steps not shown on this path have no entry). */
export type FunnelSelection = Record<string, string>;
