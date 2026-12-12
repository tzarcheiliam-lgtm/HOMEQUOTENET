import type { IndustryPage } from '@/content/types';
import { generalContractorPhotos as p, stockImageryDisclosure } from '@/content/industry-photos';
import { bookingSteps, coreReasons, coreFaq } from './shared';

/** /adu-builders */
export const aduIndustry: IndustryPage = {
  key: 'adu-builders',
  slug: 'adu-builders',
  navLabel: 'ADU Builders',
  cardDescription: 'Detached ADUs, garage conversions, JADUs, attached ADUs and design-build.',
  trade: 'ADU',
  audience: 'ADU builders',

  hero: {
    eyebrow: 'For Southern California ADU builders',
    headline: 'Booked ADU Consultations, Qualified Before They Reach You.',
    subheadline:
      'HomeQuote runs the marketing for ADU builders: the ads, the landing pages and the follow-up, then books homeowners who are ready to talk about a detached ADU, garage conversion or JADU onto your calendar.',
    support:
      'One flat monthly management fee covers the work. Ad spend is paid separately, directly to the ad platform, and pricing is confirmed before launch. Service area and project types are agreed up front.',
  },

  cta: 'Get More ADU Appointments',

  pains: {
    title: 'ADU inquiries are plentiful. Homeowners ready to build are not.',
    lead: 'An ADU is a large, considered purchase. Most homeowners start with curiosity, and the builder who stays in the conversation through the research phase is the one invited to the site.',
    items: [
      {
        title: 'Curiosity mistaken for intent',
        description:
          'Plenty of homeowners are only asking whether an ADU is possible on their lot. A consultation spent on someone who is not planning to build is a day not spent on a project that is.',
      },
      {
        title: 'A long decision cycle',
        description:
          'Homeowners compare designs, financing and builders over weeks or months. Staying in touch the whole way takes more follow-up than most small teams can sustain.',
      },
      {
        title: 'Lots that do not pencil out',
        description:
          'Access, setbacks, utilities and lot shape decide whether a project works. Learning that after a site visit costs you a trip and an afternoon.',
      },
      {
        title: 'Homeowners who cannot tell builders apart',
        description:
          'Many first-time ADU buyers do not yet know the difference between a designer, a builder and a design-build firm. A clear first conversation sets you apart before the walkthrough.',
      },
      {
        title: 'Founders doing the sales calls',
        description:
          'In most ADU companies the person who builds is also the person who sells. Every hour on the phone with an uncommitted homeowner is an hour away from the jobs already underway.',
      },
    ],
  },

  steps: bookingSteps({
    demand: 'a new ADU, garage conversion or JADU',
    details: 'ADU type, property, timing and what the homeowner has planned so far',
  }),

  services: {
    lead: 'Choose the ADU work you build. Inquiries outside these types or your service area are filtered out before anything is booked.',
    items: [
      { title: 'Detached ADUs', description: 'New backyard units built as a separate structure.', icon: 'house' },
      { title: 'Garage Conversions', description: 'Turning an existing garage into a livable unit.', icon: 'warehouse' },
      { title: 'JADUs', description: 'Junior ADUs created inside an existing home.', icon: 'doorOpen' },
      { title: 'Attached ADUs', description: 'Units that share a wall with the main house.', icon: 'building' },
      { title: 'Design-Build ADUs', description: 'Design, plans and construction from one team.', icon: 'ruler' },
      { title: 'Prefab & Modular Units', description: 'Factory-built units set on a prepared site.', icon: 'construction' },
      { title: 'Second-Story ADUs', description: 'Units built above an existing garage or structure.', icon: 'layers' },
      { title: 'Feasibility Consultations', description: 'Homeowners asking what is possible on their property.', icon: 'clipboardCheck' },
    ],
  },

  appointmentNote:
    'ADU homeowners usually research for a while before they book anything. HomeQuote keeps the conversation going through that stretch and notes the ADU type and property details, so your consultation starts with context.',

  reasons: [
    {
      title: 'Sorted by ADU type',
      description:
        'Detached, garage conversion, JADU and attached projects are different jobs. Inquiries are matched to the types you build, so you are not fielding requests you would turn down.',
    },
    {
      title: 'Built for a long decision',
      description:
        'The repeated, patient follow-up an ADU homeowner needs happens on our side, and the appointment reaches your calendar when they are ready to talk.',
    },
    ...coreReasons,
  ],

  faq: [
    {
      question: 'What ADU projects can I target?',
      answer:
        'Detached ADUs, garage conversions, JADUs, attached ADUs, second-story units, prefab and modular units, design-build projects and feasibility consultations. You choose the types you build, and appointments are booked only for those.',
    },
    {
      question: 'Do you handle permits or tell homeowners their lot qualifies?',
      answer:
        'No. California has state ADU laws that make ADUs allowed on most single-family lots, and permitting is handled locally, so the details vary by city. We do not give homeowners legal or permitting advice or promise that a lot qualifies. That conversation, and any feasibility work, is yours.',
    },
    {
      question: 'Can you filter out homeowners who are only browsing?',
      answer:
        'We ask about the project, the timing and the property, and only book homeowners who show genuine interest and agree to a specific time. It is a screen based on what the homeowner tells us, so it cannot remove every browser, but it reduces them.',
    },
    {
      question: 'Do you work with design-build firms as well as builders?',
      answer:
        'Yes. Design-build firms, general contractors who build ADUs and specialist ADU builders all fit. The landing pages and follow-up are written around the way you take a project from plan to completion.',
    },
    ...coreFaq('ADU', 'ADUs, garage conversions and JADUs'),
  ],

  imagery: {
    hero: p.hero,
    heroPosition: 'object-[50%_55%] md:object-[60%_55%]',
    gallery: [p.framing, p.livingKitchen, p.darkLiving],
    disclosure: stockImageryDisclosure,
  },

  seo: {
    title: 'ADU Builder Marketing & Leads',
    description:
      'HomeQuote Network runs ads and follow-up for Southern California ADU builders and books qualified appointments on your calendar. Flat monthly fee.',
    ogHeadline: 'Booked ADU Consultations',
    ogSubline: 'Qualified homeowners, on your calendar',
  },
};
