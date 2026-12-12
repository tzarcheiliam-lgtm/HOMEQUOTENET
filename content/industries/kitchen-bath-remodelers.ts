import type { IndustryPage } from '@/content/types';
import { generalContractorPhotos as p, stockImageryDisclosure } from '@/content/industry-photos';
import { bookingSteps, coreReasons, coreFaq } from './shared';

/** /kitchen-bath-remodelers */
export const kitchenBathIndustry: IndustryPage = {
  key: 'kitchen-bath-remodelers',
  slug: 'kitchen-bath-remodelers',
  navLabel: 'Kitchen & Bath Remodelers',
  cardDescription: 'Kitchen remodels, bathroom remodels, cabinets, counters, showers and tile.',
  trade: 'kitchen and bath remodeling',
  audience: 'kitchen and bath remodelers',

  hero: {
    eyebrow: 'For Southern California kitchen and bath remodelers',
    headline: 'Booked Kitchen and Bath Remodel Consultations.',
    subheadline:
      'HomeQuote runs the marketing for kitchen and bath remodelers: the ads, the landing pages and the follow-up, then books qualified homeowners onto your calendar for an in-home estimate.',
    support:
      'One flat monthly management fee covers the work. Ad spend is paid separately, directly to the ad platform, and pricing is confirmed before launch. Service area and project types are agreed up front.',
  },

  cta: 'Get More Remodel Appointments',

  pains: {
    title: 'Kitchen and bath inquiries are easy to get and hard to turn into estimates.',
    lead: 'Everyone is remodeling a kitchen someday. The work is finding the homeowners who are planning it now, and keeping in touch until they book a visit.',
    items: [
      {
        title: 'Inspiration browsers',
        description:
          'Homeowners scroll through remodel photos for months. They fill in a form, and they are not yet ready for an estimate.',
      },
      {
        title: 'Budget-only price shoppers',
        description:
          'Some inquiries want a number over the phone with no walkthrough. They take the same time to answer as a homeowner ready for a full remodel.',
      },
      {
        title: 'Slow, shopped estimates',
        description:
          'Remodel buyers collect several bids. The remodeler who gets a time on the calendar first is the one the homeowner talks to most.',
      },
      {
        title: 'Showroom and design time',
        description:
          'Consultations take real hours. A visit with someone outside your area or below your project size is time your designers do not get back.',
      },
      {
        title: 'A calendar with gaps',
        description:
          'Kitchens and baths run on a schedule. An empty week of estimates now is an empty production slot a few months from now.',
      },
    ],
  },

  steps: bookingSteps({
    demand: 'a kitchen or bathroom remodel',
    details: 'kitchen or bath, scope, timing and what the homeowner wants changed',
  }),

  services: {
    lead: 'Choose the remodeling work you do. Inquiries outside these categories or your area are filtered out before anything is booked.',
    items: [
      { title: 'Full Kitchen Remodels', description: 'Layout, cabinets, counters, flooring and finishes.', icon: 'chefHat' },
      { title: 'Full Bathroom Remodels', description: 'Primary baths, guest baths and complete renovations.', icon: 'bath' },
      { title: 'Cabinets & Countertops', description: 'Replacement cabinetry and new counter surfaces.', icon: 'grid' },
      { title: 'Shower & Tub Conversions', description: 'Walk-in showers, tub-to-shower and wet-room upgrades.', icon: 'droplets' },
      { title: 'Tile & Flooring', description: 'Tile work, backsplashes and floors as part of a remodel.', icon: 'squareStack' },
      { title: 'Layout Changes', description: 'Moving walls, islands and fixtures for a new floor plan.', icon: 'ruler' },
      { title: 'Primary Suite Remodels', description: 'Bathroom, closet and bedroom reworked together.', icon: 'house' },
      { title: 'Design & Estimate Consultations', description: 'Homeowners asking for a design conversation and a quote.', icon: 'clipboardCheck' },
    ],
  },

  appointmentNote:
    'Kitchen and bath homeowners often compare several remodelers before they commit to a visit. HomeQuote handles that follow-up and notes the room, scope and timing, so your designer arrives with the basics already covered.',

  reasons: [
    {
      title: 'Whole-room remodels, not repairs',
      description:
        'The target is kitchen and bath remodeling. Faucet swaps, patch repairs and other small jobs are screened out unless you want them.',
    },
    {
      title: 'Scope asked up front',
      description:
        'Homeowners are asked what they want changed and when, so a rough idea and a defined project are told apart before the visit.',
    },
    ...coreReasons,
  ],

  faq: [
    {
      question: 'What kitchen and bath projects can I target?',
      answer:
        'Full kitchen and bathroom remodels, cabinets and countertops, shower and tub conversions, tile and flooring as part of a remodel, layout changes, primary suites and design consultations. You choose the categories, and appointments are booked only for those.',
    },
    {
      question: 'Can I focus on kitchens only, or baths only?',
      answer:
        'Yes. Many remodelers specialise. We set the campaigns and the landing pages around the rooms you choose, and inquiries for the other room are filtered out.',
    },
    {
      question: 'Can I set a minimum project size?',
      answer:
        'Yes. You tell us the smallest project worth an in-home visit and it becomes part of your qualification standard. It filters on what the homeowner describes, so it is a screen, not a promise about the final contract value.',
    },
    {
      question: 'Do you book small repairs or fixture swaps?',
      answer:
        'Not unless you ask for them. The programme is built around remodeling projects, and small repair requests are filtered out by default.',
    },
    ...coreFaq('kitchen and bath remodeling', 'kitchen and bathroom remodeling projects'),
  ],

  imagery: {
    hero: p.livingKitchen,
    heroPosition: 'object-[50%_55%] md:object-[50%_50%]',
    gallery: [p.kitchen, p.bathroom, p.openKitchen],
    disclosure: stockImageryDisclosure,
  },

  seo: {
    title: 'Kitchen & Bath Remodeler Marketing',
    description:
      'HomeQuote Network runs ads and follow-up for Southern California kitchen and bath remodelers and books qualified appointments. Flat monthly management fee.',
    ogHeadline: 'Booked Kitchen & Bath Remodel Visits',
    ogSubline: 'Qualified homeowners, on your calendar',
  },
};
