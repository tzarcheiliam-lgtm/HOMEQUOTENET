/*
  Every fact here comes from the company's own site (fiberglasspoolpros1.com, read
  2026-12-22) or from the Google reviews shown on it. Quotes are trimmed, never reworded.
*/
export const ASSET = '/lp/fiberglass-pool-pros';

export const DALLAS = { label: '(469) 289-7522', href: 'tel:+14692897522' };
export const AUSTIN = { label: '(512) 912-6354', href: 'tel:+15129126354' };

export type Photo = { src: string; w: number; h: number; alt: string };

export const STAGES: { name: string; text: string; photo: Photo; pos: string }[] = [
  {
    name: 'Drained',
    text: 'Stained, worn and empty.',
    photo: { src: 'priscilla-prepped', w: 384, h: 512, alt: 'A drained, stained fiberglass pool with tools on its floor' },
    pos: '50% 70%',
  },
  {
    name: 'Resurfaced',
    text: 'A new blue surface, wall to wall.',
    photo: { src: 'priscilla-surfaced', w: 288, h: 512, alt: 'The same pool with a smooth new light blue surface' },
    pos: '50% 38%',
  },
  {
    name: 'Filling',
    text: 'Water going back in.',
    photo: { src: 'priscilla-filling', w: 507, h: 512, alt: 'The resurfaced pool filling with clear water beside its slide' },
    pos: '50% 60%',
  },
  {
    name: 'Swimming',
    text: 'Full, clear and back in use.',
    photo: { src: 'priscilla-night', w: 512, h: 480, alt: 'The finished pool at night, full of clear blue water' },
    pos: '50% 60%',
  },
];

export const JOBS: { id: string; title: string; quote: string; by: string; before: Photo; after: Photo }[] = [
  {
    id: 'sandra',
    title: 'New shell surface and tile',
    quote: 'Gabriel gave my husband and I both daily updates on the work and progress.',
    by: 'Sandra Leeton, January 2024',
    before: { src: 'sandra-before', w: 384, h: 512, alt: 'Before: a drained pool with a brown, stained shell' },
    after: { src: 'sandra-after', w: 512, h: 384, alt: 'After: the same pool, bright white with a dark blue tile line' },
  },
  {
    id: 'rob',
    title: 'A 35-year-old pool, 5.5 days',
    quote: 'It has changed the look and feel of our entire backyard.',
    by: 'Rob Dalton, April 2024',
    before: { src: 'rob-before', w: 512, h: 384, alt: 'Before: crew members draining a yellowed pool' },
    after: { src: 'rob-after', w: 384, h: 512, alt: 'After: the pool full, with a medium blue finish' },
  },
  {
    id: 'brady',
    title: 'A 40-year-old fiberglass shell',
    quote: 'They were able to take my 40 year old fiberglass shell and make it look brand new.',
    by: 'Brady Dillow, June 2023',
    before: { src: 'brady-before', w: 384, h: 512, alt: 'Before: a stained shell with dark water left in the deep end' },
    after: { src: 'brady-after', w: 384, h: 512, alt: 'After: the shell resurfaced in smooth light blue' },
  },
];

export const CRACK: { photo: Photo; text: string }[] = [
  { photo: { src: 'crack-open', w: 512, h: 384, alt: 'A long crack in a pool wall, opened up and pinned' }, text: 'The damage is opened up, not painted over.' },
  { photo: { src: 'crack-pinned', w: 384, h: 512, alt: 'Close view of metal pins set across a crack' }, text: 'Metal pins go in across the crack.' },
  { photo: { src: 'crack-patched', w: 512, h: 384, alt: 'The repaired wall covered by a smooth white patch' }, text: 'Then it is patched smooth, ready to resurface.' },
];

export const SERVICES = [
  ['Resurfacing', 'New fiberglass in white, light blue or medium blue. Plaster pools too, in plaster, blue quartz or pebble.'],
  ['Cracks and bulges', 'Cracked, bowed or bulging walls repaired before the new surface goes on.'],
  ['Leaks', 'Leak detection and repair, plus plumbing repair and replacement.'],
  ['Tile and coping', 'Waterline tile cleaned or replaced. Coping in flagstone, limestone, travertine or brick.'],
  ['Decks', 'Cool deck textures, stamped or stained concrete, and full bust-out and repour.'],
  ['Pumps and lights', 'Pumps, motors, filters, salt systems, and color LED or white pool lights.'],
  ['New pools', 'New pool and spa construction, with in-house designers.'],
] as const;

export const STEPS = [
  ['Gabriel comes out', 'He measures the pool, talks through what you want and answers your questions.', '“Gabriel sat at our back table and wrote up an estimate right then.”', 'Monice Finney'],
  ['You pick the finish', 'Surface color, tile, coping and deck, matched to your budget.', '“Gabriel worked with us and our budget to update the pool instead of recommending a complete overhaul.”', 'Craig Stango'],
  ['The crew gets to work', 'Repairs first, then the new surface. You hear how it is going.', '“Jobsite tidied up at the end of every day even though they’d be right back tomorrow.”', 'Christopher DuFrane'],
  ['You fill it up', 'Water in, and the pool is yours again.', '“I was surprised by the process finishing on-time even though we had one day of rain.”', 'Michael Naug'],
] as const;

export const REVIEWS = [
  ['Gabriel and his team turned our cracked, bowed and heaving pool and pool deck into a beautiful work of art.', 'Carter Wickersham', 'February 2026'],
  ['It has been a year since Fiberglass Pool Pros refinished and fixed my pool. The work is still like new.', 'Nancy Stephenson', 'February 2023'],
  ['His crews really did an excellent job resurrecting my dead pool!', 'Nicole Larsen, Wichita Falls', 'February 2022'],
] as const;

export const AREAS = [
  ['Dallas–Fort Worth', 'Dallas, Fort Worth, Arlington, Plano, Carrollton, Denton, Irving, Garland, Lewisville, Rockwall, Waxahachie'],
  ['Austin', 'Austin, Round Rock, Georgetown, Pflugerville, Buda, Kyle, San Marcos, Lockhart'],
  ['San Antonio', 'San Antonio, New Braunfels, Boerne, Schertz, Cibolo, Seguin, Kerrville'],
  ['Houston and the coast', 'Houston, Katy, Sugar Land, The Woodlands, Pearland, Galveston, Beaumont, Corpus Christi'],
  ['Oklahoma', 'Oklahoma City, Tulsa, Ardmore, Durant'],
  ['Louisiana', 'Shreveport, Monroe'],
] as const;

export const FAQ = [
  ['Can my damaged pool be saved?', 'Usually, yes. Many fiberglass pools can be repaired without replacing them. If the shell is still structurally sound, resurfacing can cost less than a new pool and extend its life.'],
  ['How do I know it needs resurfacing?', 'Look for fading, discoloration, rough spots, peeling, blisters or visible damage. An inspection tells you whether it needs a repair or a full resurface.'],
  ['Can you fix cracks?', 'Often, yes. The right repair depends on where the crack is, how bad it is and what caused it.'],
  ['What does resurfacing cost?', 'It depends on the size of the pool, the shape it is in, the repairs it needs and the finish you choose. Gabriel looks at it, then gives you a price.'],
  ['How long does it take?', 'It depends on the pool, the repairs and the weather. Reviewers mention jobs from three and a half days to two weeks. You get a timeline after the visit.'],
  ['My pool is leaking. Can you help?', 'Yes. First the crew finds the source, which may be the shell, a fitting or another part. Then they repair it.'],
] as const;
