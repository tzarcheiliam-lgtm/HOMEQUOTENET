import type { FunnelPhoto, FunnelPhotoVariant, FunnelSpec } from '@/lib/estimator/funnel/types';
import { ADU_MODELS, type AduModel, upgradeAnswers } from '@/lib/estimator/templates/adu';
import { LEGACY_BUILDERS_GALLERY } from './legacy-builders-gallery';

/*
 * Legacy Builders LA's ADU estimator (experience 'funnel'): the same five easy steps as
 * HomeQuote's ADU funnel (./homequote-adu-funnel.ts: model, finish, kitchen, bathroom, storage;
 * the same option ids, answers and prices, so the lead route re-prices it the same way), dressed
 * as a builder's own Buildoly-style site:
 *
 * - Landing: Buildoly's homepage sections (intro beside a floor plan, the four models, "standard
 *   in every home", no timeline, six real Legacy Builders projects, a closing photo), the Legacy
 *   Builders wordmark, its licence and phone, its Google reviews, and its black brand colour.
 * - Photos (public/estimator/legacy-builders/, scripts/generate-legacy-builders-adu-photos.mjs):
 *   Buildoly-style eye-level renders of ONE landscaped backyard, every model in Standard and Luxe,
 *   and the inside of the same ADU in Legacy Builders' style (vaulted ceiling, floating oak
 *   shelves, glass pendants, from their real 4857 Lincoln Ave ADU). AI-generated example designs:
 *   photoNote says so. The floor plans are HomeQuote's ADU plans (public/estimator/adu/funnel/).
 *   On the landing only the model cards use these renders: the hero, intro, standards, projects and
 *   closing photos are real Legacy Builders work (their Lincoln Ave, Burwood Ave and Valleybrink Rd
 *   ADUs, from Marty's Drive), cropped only.
 *
 * The option wording matches the price sheet sent to Marty (Google Sheet "Legacy Builders - ADU
 * Ballpark Prices"): base price per model plus Luxe finish, upgraded kitchen, upgraded bath and
 * more closet space. Prices are Marty's own (content/estimators/legacy-builders.ts, pricesConfirmed,
 * indexable).
 */

const DIR = '/estimator/legacy-builders/';
const AI = '(AI-generated example design)';

const photo = (key: string, alt: string, dir = DIR): FunnelPhoto => ({ src: `${dir}${key}.webp`, srcSm: `${dir}${key}-sm.webp`, alt });

const MODEL_WORDS: Record<AduModel, string> = {
  studio: 'studio ADU, about 350 sq ft',
  '1bed': 'one-bedroom ADU, about 500 sq ft',
  '2bed': 'two-bedroom ADU, about 750 sq ft',
  '3bed': 'three-bedroom ADU, about 1,000 sq ft',
};
const STANDARD_WORDS = 'warm-white stucco, white windows and a charcoal shingle roof';
const LUXE_WORDS = 'smooth white stucco, black windows and door and a standing-seam metal roof';

/**
 * Step 1: the model's furnished floor plan, Legacy's own (2026-12-17): its front wall matches the
 * step 2 exterior (the sliding glass door on the left, the entry door near the middle, the windows
 * on the right). Sketches: scripts/legacy-builders-plan-sketches-front.py, rendered by kie.ai in
 * the same style as HomeQuote's shared plans (which /estimator/adu keeps).
 */
const PLANS = Object.fromEntries(
  ADU_MODELS.map((m) => [m, photo(`plan-${m}`, `Furnished 3D floor plan of a ${MODEL_WORDS[m]} with a sliding glass door and the front door on its front wall ${AI}`)]),
) as Record<AduModel, FunnelPhoto>;

/** Step 2: the model in the same landscaped backyard. */
const exterior = (m: AduModel, finish: 'standard' | 'luxe') =>
  photo(`ext-${m}-${finish}`, `A new ${MODEL_WORDS[m]} in a landscaped backyard, with ${finish === 'standard' ? STANDARD_WORDS : LUXE_WORDS} ${AI}`);
const FINISH_VARIANTS: FunnelPhotoVariant[] = ADU_MODELS.flatMap((model) =>
  (['standard', 'luxe'] as const).map((finish) => ({ when: { model, finish }, photo: exterior(model, finish) })),
);

/** Steps 3 to 5: the inside of the same ADU in its finish. */
const FINISH_INSIDE = { standard: 'white window frames and a light oak-look plank floor', luxe: 'black window frames and a warm oak floor' } as const;
const KITCHEN_VARIANTS: FunnelPhotoVariant[] = (['standard', 'luxe'] as const).flatMap((finish) => [
  { when: { finish, kitchen: 'standard' }, photo: photo(`kitchen-${finish}`, `ADU kitchen under a vaulted ceiling with white shaker cabinets, floating oak shelves and stainless appliances, ${FINISH_INSIDE[finish]} ${AI}`) },
  { when: { finish, kitchen: 'upgraded' }, photo: photo(`kitchen-${finish}-upgraded`, `ADU kitchen under a vaulted ceiling with oak shaker cabinets, a full quartz backsplash and a professional-style range, ${FINISH_INSIDE[finish]} ${AI}`) },
]);
const BATH_VARIANTS: FunnelPhotoVariant[] = (['standard', 'luxe'] as const).flatMap((finish) => [
  { when: { finish, bath: 'standard' }, photo: photo(`bath-${finish}`, `ADU bathroom with a tub and shower in white subway tile, ${FINISH_INSIDE[finish]} ${AI}`) },
  { when: { finish, bath: 'upgraded' }, photo: photo(`bath-${finish}-upgraded`, `ADU bathroom with a walk-in glass shower in large porcelain tile, ${FINISH_INSIDE[finish]} ${AI}`) },
]);
const STORAGE_VARIANTS: FunnelPhotoVariant[] = (['standard', 'luxe'] as const).flatMap((finish) => [
  { when: { finish, storage: 'standard' }, photo: photo(`bedroom-${finish}`, `ADU bedroom under a vaulted ceiling with built-in wardrobe closets, ${FINISH_INSIDE[finish]} ${AI}`) },
  { when: { finish, storage: 'more' }, photo: photo(`bedroom-${finish}-more`, `ADU bedroom under a vaulted ceiling with a full wall of built-in wardrobe closets, ${FINISH_INSIDE[finish]} ${AI}`) },
]);

/** Real Legacy Builders work: their own photos and their projects' listing photos (Marty's Drive), cropped only. */
const REAL = 'built by Legacy Builders';
const real = (key: string, alt: string): FunnelPhoto => ({ src: `${DIR}${key}.webp`, srcSm: `${DIR}${key}-sm.webp`, alt });
const project = (key: string, alt: string, caption: string) => ({ src: `${DIR}project-${key}.webp`, thumb: `${DIR}project-${key}-sm.webp`, alt, caption });
const PROJECTS = [
  project('adu-exterior', `A new backyard ADU with white lap siding, black windows and a wood door, ${REAL} in Highland Park`, 'Backyard ADU · Highland Park'),
  project('valleybrink-adu-dusk', `A lit backyard ADU beside a rebuilt pool at dusk, ${REAL} in Atwater Village`, 'ADU and pool · Atwater Village'),
  project('burwood-adu-deck', `A dark-sided backyard ADU with wide cedar deck steps at golden hour, ${REAL} in Highland Park`, 'ADU with cedar deck · Highland Park'),
  project('valleybrink-adu-living', `Inside the Atwater Village ADU: a living room opening onto the yard and pool through glass doors, ${REAL}`, 'ADU living room · Atwater Village'),
  project('valleybrink-adu-kitchen', `An open ADU living room and teal kitchen, ${REAL} in Atwater Village`, 'ADU kitchen · Atwater Village'),
  project('burwood-adu-kitchen', `An ADU kitchen with white cabinets, stacked laundry and a dining table, ${REAL} in Highland Park`, 'ADU kitchen and laundry · Highland Park'),
];

export const LEGACY_BUILDERS_FUNNEL: FunnelSpec = {
  // /estimator/legacy-builders/gallery: 54 real project photos from Marty's Drive (./legacy-builders-gallery.ts).
  gallery: LEGACY_BUILDERS_GALLERY,
  // Legacy Builders' brand is black and white (the LB wordmark): black for every action instead of the funnel blue.
  theme: { accent: '#111111', accentHover: '#2b2b2b', accentPress: '#000000', accentInk: '#111111', focus: 'rgb(17 17 17 / 0.3)' },
  landing: {
    // CSLB #1143149, active (checked 2026-12-17). Housing-ad rules: no rental, family or tenant lines.
    announcement: 'Licensed ADU builder · Los Angeles County',
    headline: 'Backyard homes, built to last',
    subline: 'Design your ADU in 60 seconds and see its starting price, with a free consultation.',
    cta: 'Design your ADU',
    // Real photos on the landing (owner, 2027-01-01): hero, intro, standards, projects and closing are Legacy Builders'
    // own work; only the model cards (and the designer's steps) keep the AI example designs.
    heroPhoto: { src: `${DIR}real-hero-burwood-adu.webp`, srcSm: `${DIR}real-hero-burwood-adu-sm.webp` },
    heroAlt: `A new backyard ADU with dark siding and wide cedar deck steps, ${REAL} in Highland Park`,
    heroPosition: '50% 40%',
    // public/estimator/legacy-builders/logo.png: the LB LEGACY BUILDERS wordmark, trimmed (785 x 160).
    logo: { aspect: 785 / 160 },
    intro: {
      headline: 'We design, permit and build backyard ADUs, with one team from start to finish.',
      chip: 'Building across Los Angeles County',
      photo: real('real-intro-kitchen', `An ADU kitchen with sage shaker cabinets, floating wood shelves and a vaulted ceiling, ${REAL} in Highland Park`),
    },
    models: {
      heading: 'Pick your ADU',
      subline: 'Four floor plans to start from. Choose one, then make it yours.',
      cta: 'Design this model',
      items: [
        { optionId: 'studio', title: 'Studio', specs: 'Studio · 1 bath · about 350 sq ft', tagline: 'A home office, a guest suite or a quiet studio.', photo: photo('ext-studio-luxe', `A new studio ADU in a landscaped backyard ${AI}`) },
        { optionId: '1bed', title: 'One bedroom', specs: '1 bed · 1 bath · about 500 sq ft', tagline: 'A private bedroom with a door that closes.', photo: photo('ext-1bed-standard', `A new one-bedroom ADU in a landscaped backyard ${AI}`) },
        { optionId: '2bed', title: 'Two bedroom', specs: '2 bed · 1 or 2 baths · about 750 sq ft', tagline: 'Two bedrooms and a full kitchen.', photo: photo('ext-2bed-luxe', `A new two-bedroom ADU in a landscaped backyard ${AI}`) },
        { optionId: '3bed', title: 'Three bedroom', specs: '3 bed · 2 baths · about 1,000 sq ft', tagline: 'Our largest plan: space for everyone under one roof.', photo: photo('ext-3bed-standard', `A new three-bedroom ADU in a landscaped backyard ${AI}`) },
      ],
      note: 'Have a different layout in mind? Bring it to your free consultation.',
    },
    standards: {
      heading: 'Standard in every Legacy Builders ADU',
      items: [
        { title: 'A real kitchen', text: 'Shaker cabinets, quartz counters and full-size stainless appliances.', photo: real('real-standard-kitchen', `ADU kitchen with sage shaker cabinets, quartz counters and stainless appliances, ${REAL}`) },
        { title: 'Vaulted ceilings', text: 'Open, bright rooms that feel bigger than the square footage.', photo: real('real-standard-vaulted', `An ADU kitchen and living room under a vaulted ceiling, ${REAL}`) },
        { title: 'A finished bathroom', text: 'A tiled shower, a quartz vanity and clean modern fixtures.', photo: real('real-standard-bath', `ADU bathroom with a glass walk-in shower and black fixtures, ${REAL}`) },
      ],
    },
    // No timeline section: build timelines are discussed in the consultation, never promised on the page (owner, 2026-12-12).
    projectsNote: 'Real ADUs we built across Los Angeles.',
    projects: PROJECTS,
    // Zach's own testimonial video (Marty's Drive, "lincoln tesimonial full.mp4"), his words cut only at sentence
    // breaks; no timeline or cost lines (owner: timelines are for the consultation). First name and neighbourhood only.
    testimonial: {
      quote: 'This is the best experience with a contractor that I’ve had. Marty and Rudy were great for the whole process. They were no pressure. I’d recommend them to anyone.',
      name: 'Zach',
      detail: 'New ADU and front-house remodel, Highland Park',
      photo: real('real-testimonial-lincoln', `The new backyard ADU from Zach's Highland Park project, with white siding, black windows and a Juliet balcony, ${REAL}`),
    },
    closing: {
      headline: 'Together, we’ll build your legacy.',
      subline: 'Design your ADU, see its starting price, and book a free consultation.',
      photo: real('real-closing-backyard', `Sunset over a new backyard ${REAL} in Highland Park`),
    },
    // Their real 5-star Google reviews under the button. The Google listing is "Legacy Builders LA"
    // (share.google link from the owner), a service-area business, so the exact name is the match.
    // Once GET /api/estimator/legacy-builders/reviews/health (admin) reports placeIdSource 'lookup', pin its placeId here.
    reviews: {
      enabled: true,
      heading: 'What Legacy Builders customers say',
      lookup: {
        query: 'Legacy Builders LA',
        name: 'Legacy Builders LA',
        exactName: true,
        websiteHost: 'legacy-builders-la.com',
        state: 'CA',
        places: ['Los Angeles'],
      },
    },
  },
  steps: [
    {
      id: 'model',
      label: 'Select a model.',
      defaultOption: '1bed',
      options: [
        { id: 'studio', title: 'Studio', subtitle: '1 bath, about 350 sq ft', answers: { project: ['detached'], model: ['studio'] } },
        { id: '1bed', title: 'One bedroom', subtitle: '1 bath, about 500 sq ft', answers: { project: ['detached'], model: ['1bed'] } },
        { id: '2bed', title: 'Two bedroom', subtitle: '1 or 2 baths, about 750 sq ft', answers: { project: ['detached'], model: ['2bed'] } },
        { id: '3bed', title: 'Three bedroom', subtitle: '2 baths, about 1,000 sq ft', answers: { project: ['detached'], model: ['3bed'] } },
      ],
      photo: { kind: 'option', photos: PLANS },
      photoFit: 'contain',
      photoZoom: 1,
      photoBackdrop: 'white',
    },
    {
      id: 'finish',
      label: 'Choose your finish.',
      options: [
        { id: 'standard', title: 'Standard', subtitle: 'Shingle roof, white windows', answers: { finish: ['standard'] } },
        { id: 'luxe', title: 'Legacy', subtitle: 'Metal roof, black windows, smooth stucco', answers: { finish: ['luxe'], ...upgradeAnswers('finish') } },
      ],
      photo: { kind: 'variants', by: [{ stepId: 'model' }], photos: FINISH_VARIANTS },
    },
    {
      id: 'kitchen',
      label: 'Design your kitchen.',
      options: [
        { id: 'standard', title: 'Standard kitchen', subtitle: 'White shaker cabinets, stainless appliances', answers: { kitchen: ['standard'] } },
        { id: 'upgraded', title: 'Upgraded kitchen', subtitle: 'Oak cabinets, premium appliances', answers: { kitchen: ['upgraded'], ...upgradeAnswers('kitchen') } },
      ],
      photo: { kind: 'variants', by: [{ stepId: 'finish' }], photos: KITCHEN_VARIANTS },
    },
    {
      id: 'bath',
      label: 'Design your bathroom.',
      options: [
        { id: 'standard', title: 'Standard bathroom', subtitle: 'Tub and shower, white subway tile', answers: { bath: ['standard'] } },
        { id: 'upgraded', title: 'Upgraded bathroom', subtitle: 'Walk-in glass shower, large porcelain tile', answers: { bath: ['upgraded'], ...upgradeAnswers('bath') } },
      ],
      photo: { kind: 'variants', by: [{ stepId: 'finish' }], photos: BATH_VARIANTS },
    },
    {
      id: 'storage',
      label: 'Choose your storage.',
      // Only a model with a bedroom: a studio is four steps.
      showWhen: { stepId: 'model', anyOf: ['1bed', '2bed', '3bed'] },
      options: [
        { id: 'standard', title: 'Standard storage', subtitle: 'Built-in wardrobe closets', answers: { storage: ['standard'] } },
        { id: 'more', title: 'More closet space', subtitle: 'A full wall of built-in wardrobes', answers: { storage: ['more'], ...upgradeAnswers('storage') } },
      ],
      photo: { kind: 'variants', by: [{ stepId: 'finish' }], photos: STORAGE_VARIANTS },
    },
  ],
  finalCta: 'Get my estimate',
  photoFrame: { fit: 'cover' },
  contactStep: {
    eyebrow: 'Last step',
    headline: 'Your estimate is ready.',
    subline: 'Where should we send it? Your starting price is on the next screen. No cost, no obligation.',
    cta: 'Get my estimate',
    homeowner: { label: 'Are you the homeowner?', yes: 'Yes', no: 'No' },
    trustLine: 'Free consultation · Licensed, bonded & insured · No obligation',
  },
  bookingStep: {
    headline: 'Book your free consultation',
    priceEyebrow: '{options}',
    priceNote: 'Starting price, not a quote. Legacy Builders sets your firm price after a free consultation and a look at your lot.',
    // Owner's call (2026-12-12): "Starting from $175,000" (Marty's own figure), not a range.
    priceDisplay: 'startingFrom',
    // Owner's call (2026-12-17): "or about $X/mo" on a 12.5-year (150-month) loan next to the starting price.
    // 8.99% APR is a placeholder until Legacy's lender confirms real terms.
    financingLive: true,
    exampleFinancing: {
      apr: 8.99,
      months: 150,
      label: 'or about {monthly}/mo*',
      disclosure:
        '*Example only, not an offer of credit: the full starting price financed with $0 down at {apr} APR for {months} months (12.5 years), about {perThousand}/mo per $1,000 financed. Your rate, payment and approval depend on your credit and the lender’s terms.',
    },
    bookingTitle: 'A quick {minutes}-minute call. {host} will call you at the time you pick.',
    noRangeText: 'Priced at your free consultation',
    followUpText: 'The Legacy Builders team will call you shortly to talk through your ADU and set up your free consultation.',
    reviewText: 'We book free consultations online with homeowners. Your details are saved, and the {name} team will review them before we can confirm a fit.',
  },
  photoNote: 'The model photos and the designer’s room photos are AI-generated example designs. All other photos are real Legacy Builders projects.',
  designDescription: 'A few quick picks, then the starting price for your {noun} from {name} and a free consultation.',
};
