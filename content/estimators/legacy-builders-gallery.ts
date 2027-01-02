import type { FunnelGallery } from '@/lib/estimator/funnel/types';

/*
 * Legacy Builders' gallery (/estimator/legacy-builders/gallery), one section per project: real photos
 * from Marty's Drive, resized and, for the grid thumbnails, centre-cropped to 4:3. House numbers are
 * blurred in the image files. Projects are named by neighbourhood only, never a street or address.
 * Generated from the media inventory; edit captions here.
 */

const DIR = '/estimator/legacy-builders/gallery/';

export const LEGACY_BUILDERS_GALLERY: FunnelGallery = {
  heading: 'Our projects',
  subline: 'Real Legacy Builders projects across Los Angeles, from backyard ADUs to full remodels. Tap any photo to see it full size.',
  projects: [
    {
      id: "highland-park-adu-remodel",
      short: "ADU + remodel",
      title: "Backyard ADU and front-house remodel",
      place: "Highland Park",
      scope: "A new backyard ADU with a Juliet balcony, plus a full remodel of the front house: kitchen, baths, porch and fence.",
      photos: [
        { src: `${DIR}highland-park-adu-remodel-01.webp`, thumb: `${DIR}highland-park-adu-remodel-01-sm.webp`, width: 1600, height: 1051, caption: "The new ADU", alt: "A new backyard ADU with white lap siding, black windows, a Juliet balcony and stairs to a wood door, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-02.webp`, thumb: `${DIR}highland-park-adu-remodel-02-sm.webp`, width: 1600, height: 1067, caption: "ADU side and balcony", alt: "The corner of the new ADU with its Juliet balcony and stairs, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-03.webp`, thumb: `${DIR}highland-park-adu-remodel-03-sm.webp`, width: 1600, height: 1067, caption: "ADU kitchen", alt: "An ADU kitchen with sage shaker cabinets, floating wood shelves and a vaulted ceiling, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-04.webp`, thumb: `${DIR}highland-park-adu-remodel-04-sm.webp`, width: 1600, height: 1067, caption: "ADU kitchen peninsula", alt: "An ADU kitchen peninsula with wood shelves, looking toward the front door, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-05.webp`, thumb: `${DIR}highland-park-adu-remodel-05-sm.webp`, width: 1600, height: 1067, caption: "ADU bathroom", alt: "An ADU bathroom with a glass walk-in shower, black fixtures and a rounded mirror, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-06.webp`, thumb: `${DIR}highland-park-adu-remodel-06-sm.webp`, width: 1600, height: 1067, caption: "Kitchen", alt: "A sage green kitchen with a quartz peninsula and glass pendants, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-07.webp`, thumb: `${DIR}highland-park-adu-remodel-07-sm.webp`, width: 1600, height: 1067, caption: "Farmhouse sink", alt: "A farmhouse sink with a gold faucet between floating wood shelves, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-08.webp`, thumb: `${DIR}highland-park-adu-remodel-08-sm.webp`, width: 1600, height: 1067, caption: "Range wall", alt: "A range wall with sage shaker cabinets, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-09.webp`, thumb: `${DIR}highland-park-adu-remodel-09-sm.webp`, width: 1600, height: 1067, caption: "Walk-in shower", alt: "A bathroom with a frameless glass shower, black fixtures and a large mirror, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-10.webp`, thumb: `${DIR}highland-park-adu-remodel-10-sm.webp`, width: 1600, height: 1067, caption: "Double vanity", alt: "A double vanity with black mirrors and fixtures, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-11.webp`, thumb: `${DIR}highland-park-adu-remodel-11-sm.webp`, width: 1600, height: 1041, caption: "Front house", alt: "The remodeled front house with a white truss gable, a covered porch and a wood front door, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-12.webp`, thumb: `${DIR}highland-park-adu-remodel-12-sm.webp`, width: 1600, height: 1067, caption: "New fence and gate", alt: "The front house from the corner, with a new black slat fence and a Legacy Builders yard sign, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-remodel-13.webp`, thumb: `${DIR}highland-park-adu-remodel-13-sm.webp`, width: 1600, height: 1067, caption: "Front porch", alt: "The front porch at golden hour, built by Legacy Builders in Highland Park" },
      ],
    },
    {
      id: "atwater-village-adu-pool",
      short: "ADU + pool",
      title: "ADU, pool and whole-home remodel",
      place: "Atwater Village",
      scope: "A new backyard ADU beside a rebuilt pool, and the main house remodeled inside and out.",
      photos: [
        { src: `${DIR}atwater-village-adu-pool-01.webp`, thumb: `${DIR}atwater-village-adu-pool-01-sm.webp`, width: 1600, height: 1048, caption: "ADU and pool at dusk", alt: "A lit backyard ADU beside the rebuilt pool with fountains at dusk, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-02.webp`, thumb: `${DIR}atwater-village-adu-pool-02-sm.webp`, width: 1600, height: 978, caption: "ADU beside the pool", alt: "The new ADU alongside the rebuilt pool under a blue sky, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-03.webp`, thumb: `${DIR}atwater-village-adu-pool-03-sm.webp`, width: 1600, height: 975, caption: "ADU living room", alt: "An ADU living room opening onto the yard and pool through wide glass doors, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-04.webp`, thumb: `${DIR}atwater-village-adu-pool-04-sm.webp`, width: 1600, height: 979, caption: "ADU living and kitchen", alt: "An open ADU living area with a teal kitchen, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-05.webp`, thumb: `${DIR}atwater-village-adu-pool-05-sm.webp`, width: 1600, height: 964, caption: "Galley kitchen", alt: "A long galley kitchen with open shelves, brass hardware and wood floors, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-06.webp`, thumb: `${DIR}atwater-village-adu-pool-06-sm.webp`, width: 1600, height: 975, caption: "Vaulted living room", alt: "A living room with a vaulted ceiling and a fireplace, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-07.webp`, thumb: `${DIR}atwater-village-adu-pool-07-sm.webp`, width: 1600, height: 982, caption: "Bedroom", alt: "A bedroom opening to a deck through sliding doors, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-08.webp`, thumb: `${DIR}atwater-village-adu-pool-08-sm.webp`, width: 1600, height: 971, caption: "Marble vanity", alt: "A marble vanity with brass sconces, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-09.webp`, thumb: `${DIR}atwater-village-adu-pool-09-sm.webp`, width: 1268, height: 801, caption: "Tiled shower", alt: "A white tiled shower with black fixtures, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-10.webp`, thumb: `${DIR}atwater-village-adu-pool-10-sm.webp`, width: 1600, height: 1067, caption: "Porch and pergola", alt: "The finished craftsman front with a new pergola porch and landscaping, built by Legacy Builders in Atwater Village" },
        { src: `${DIR}atwater-village-adu-pool-11.webp`, thumb: `${DIR}atwater-village-adu-pool-11-sm.webp`, width: 1600, height: 1200, caption: "The backyard before", alt: "Before: an abandoned pool and a run-down back unit, built by Legacy Builders in Atwater Village", stage: 'before' },
        { src: `${DIR}atwater-village-adu-pool-12.webp`, thumb: `${DIR}atwater-village-adu-pool-12-sm.webp`, width: 1600, height: 1200, caption: "ADU and pool, mid-build", alt: "The new ADU in house wrap while the pool shell is rebuilt, built by Legacy Builders in Atwater Village", stage: 'during' },
        { src: `${DIR}atwater-village-adu-pool-13.webp`, thumb: `${DIR}atwater-village-adu-pool-13-sm.webp`, width: 1600, height: 1200, caption: "Porch rebuild", alt: "The front porch being rebuilt, with new windows in, built by Legacy Builders in Atwater Village", stage: 'during' },
      ],
    },
    {
      id: "highland-park-adu-deck",
      short: "ADU + cedar deck",
      title: "Backyard ADU and whole-home remodel",
      place: "Highland Park",
      scope: "A new backyard ADU with a big cedar deck, and the craftsman in front rebuilt top to bottom.",
      photos: [
        { src: `${DIR}highland-park-adu-deck-01.webp`, thumb: `${DIR}highland-park-adu-deck-01-sm.webp`, width: 1284, height: 946, caption: "ADU with cedar deck", alt: "A dark-sided backyard ADU with wide cedar deck steps under a blue sky, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-02.webp`, thumb: `${DIR}highland-park-adu-deck-02-sm.webp`, width: 1116, height: 692, caption: "ADU at golden hour", alt: "The black ADU with its wraparound cedar deck steps at golden hour, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-03.webp`, thumb: `${DIR}highland-park-adu-deck-03-sm.webp`, width: 1106, height: 689, caption: "ADU open plan", alt: "The ADU open living room and kitchen, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-04.webp`, thumb: `${DIR}highland-park-adu-deck-04-sm.webp`, width: 1600, height: 973, caption: "ADU kitchen and laundry", alt: "An ADU kitchen with white cabinets, a stacked washer and dryer and a dining table, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-05.webp`, thumb: `${DIR}highland-park-adu-deck-05-sm.webp`, width: 1284, height: 825, caption: "Black craftsman", alt: "The rebuilt black craftsman with a new lawn and pavers at golden hour, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-06.webp`, thumb: `${DIR}highland-park-adu-deck-06-sm.webp`, width: 1600, height: 998, caption: "Open living room", alt: "An open living room into the kitchen on herringbone floors, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-07.webp`, thumb: `${DIR}highland-park-adu-deck-07-sm.webp`, width: 1116, height: 696, caption: "Waterfall island", alt: "A kitchen with a waterfall quartz island, brass pendants and a herringbone floor, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-08.webp`, thumb: `${DIR}highland-park-adu-deck-08-sm.webp`, width: 1114, height: 693, caption: "Kitchen and dining", alt: "A bright dining room opening into the kitchen island, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-09.webp`, thumb: `${DIR}highland-park-adu-deck-09-sm.webp`, width: 1284, height: 812, caption: "Range and marble", alt: "A professional range with a marble backsplash, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-10.webp`, thumb: `${DIR}highland-park-adu-deck-10-sm.webp`, width: 1600, height: 1110, caption: "The new backyard", alt: "A drone view at sunset over the new backyard and the hills, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-adu-deck-11.webp`, thumb: `${DIR}highland-park-adu-deck-11-sm.webp`, width: 1600, height: 1200, caption: "Day one: ADU layout", alt: "The ADU footprint chalked out behind the old house, with the crew on site, built by Legacy Builders in Highland Park", stage: 'during' },
        { src: `${DIR}highland-park-adu-deck-12.webp`, thumb: `${DIR}highland-park-adu-deck-12-sm.webp`, width: 1600, height: 1200, caption: "Floor framing", alt: "Floor joist framing for the new ADU, built by Legacy Builders in Highland Park", stage: 'during' },
        { src: `${DIR}highland-park-adu-deck-13.webp`, thumb: `${DIR}highland-park-adu-deck-13-sm.webp`, width: 1600, height: 1200, caption: "ADU, sided and primed", alt: "The new ADU sided and primed, with its windows and door in, built by Legacy Builders in Highland Park", stage: 'during' },
      ],
    },
    {
      id: "highland-park-hillside",
      short: "Hillside remodel",
      title: "Hillside home remodel",
      place: "Highland Park",
      scope: "A modern remodel opened up to the view, with folding glass walls onto the deck.",
      photos: [
        { src: `${DIR}highland-park-hillside-01.webp`, thumb: `${DIR}highland-park-hillside-01-sm.webp`, width: 1600, height: 1061, caption: "Great room", alt: "An open living and dining room with a vaulted ceiling and a city view, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-hillside-02.webp`, thumb: `${DIR}highland-park-hillside-02-sm.webp`, width: 1600, height: 1054, caption: "Dining room", alt: "A dining room with folding glass doors to a deck and a view, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-hillside-03.webp`, thumb: `${DIR}highland-park-hillside-03-sm.webp`, width: 1600, height: 1096, caption: "Walnut kitchen", alt: "A walnut kitchen with a waterfall island and a tile backsplash, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-hillside-04.webp`, thumb: `${DIR}highland-park-hillside-04-sm.webp`, width: 1600, height: 1060, caption: "Living room", alt: "A living room opening onto the deck, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-hillside-05.webp`, thumb: `${DIR}highland-park-hillside-05-sm.webp`, width: 1600, height: 847, caption: "Primary bedroom", alt: "A bedroom opening to the deck through folding glass doors, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-hillside-06.webp`, thumb: `${DIR}highland-park-hillside-06-sm.webp`, width: 1078, height: 1562, caption: "Dining nook", alt: "A corner dining nook with windows on the hills, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-hillside-07.webp`, thumb: `${DIR}highland-park-hillside-07-sm.webp`, width: 1096, height: 1388, caption: "Soaking tub", alt: "A freestanding tub beside a window with a tree view, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-hillside-08.webp`, thumb: `${DIR}highland-park-hillside-08-sm.webp`, width: 1110, height: 1424, caption: "Hallway", alt: "A hallway with wood floors and a window over the stairs, built by Legacy Builders in Highland Park" },
        { src: `${DIR}highland-park-hillside-09.webp`, thumb: `${DIR}highland-park-hillside-09-sm.webp`, width: 1600, height: 970, caption: "Street view", alt: "The modern front with a glass garage door and a wood fence, built by Legacy Builders in Highland Park" },
      ],
    },
    {
      id: "mount-washington-remodel",
      short: "Whole-home remodel",
      title: "Whole-home remodel",
      place: "Mount Washington",
      scope: "Bright, open rooms and a new side deck for evenings outside.",
      photos: [
        { src: `${DIR}mount-washington-remodel-01.webp`, thumb: `${DIR}mount-washington-remodel-01-sm.webp`, width: 1600, height: 1066, caption: "Deck at twilight", alt: "A side deck with a string-light pergola at twilight, built by Legacy Builders in Mount Washington" },
        { src: `${DIR}mount-washington-remodel-02.webp`, thumb: `${DIR}mount-washington-remodel-02-sm.webp`, width: 1600, height: 1066, caption: "Living room", alt: "A mid-century living room, built by Legacy Builders in Mount Washington" },
        { src: `${DIR}mount-washington-remodel-03.webp`, thumb: `${DIR}mount-washington-remodel-03-sm.webp`, width: 1280, height: 853, caption: "Dining and kitchen", alt: "A dining area beside a wood cabinet kitchen, built by Legacy Builders in Mount Washington" },
        { src: `${DIR}mount-washington-remodel-04.webp`, thumb: `${DIR}mount-washington-remodel-04-sm.webp`, width: 1024, height: 682, caption: "Kitchen", alt: "A wood cabinet kitchen with stainless appliances, built by Legacy Builders in Mount Washington" },
        { src: `${DIR}mount-washington-remodel-05.webp`, thumb: `${DIR}mount-washington-remodel-05-sm.webp`, width: 1152, height: 768, caption: "Bedroom", alt: "A bedroom with a tall corner window, built by Legacy Builders in Mount Washington" },
      ],
    },
    {
      id: "echo-park-craftsman",
      short: "Craftsman restoration",
      title: "Craftsman restoration",
      place: "Echo Park",
      scope: "An old craftsman brought back to life: new framing, cedar shingles and paint.",
      photos: [
        { src: `${DIR}echo-park-craftsman-01.webp`, thumb: `${DIR}echo-park-craftsman-01-sm.webp`, width: 1600, height: 1200, caption: "Before", alt: "Before: the craftsman with a dry front yard, built by Legacy Builders in Echo Park", stage: 'before' },
        { src: `${DIR}echo-park-craftsman-02.webp`, thumb: `${DIR}echo-park-craftsman-02-sm.webp`, width: 1600, height: 1200, caption: "Opening it up", alt: "The front wall opened up, with old siding coming off, built by Legacy Builders in Echo Park", stage: 'during' },
        { src: `${DIR}echo-park-craftsman-03.webp`, thumb: `${DIR}echo-park-craftsman-03-sm.webp`, width: 1600, height: 1200, caption: "Paint and shingles", alt: "The crew on scaffolding with new paint and shingles, built by Legacy Builders in Echo Park", stage: 'during' },
        { src: `${DIR}echo-park-craftsman-04.webp`, thumb: `${DIR}echo-park-craftsman-04-sm.webp`, width: 1600, height: 1200, caption: "Cedar shingles", alt: "The crew installing cedar shingles at the porch gable, built by Legacy Builders in Echo Park", stage: 'during' },
        { src: `${DIR}echo-park-craftsman-05.webp`, thumb: `${DIR}echo-park-craftsman-05-sm.webp`, width: 1600, height: 1200, caption: "Front, mid-restoration", alt: "The front of the craftsman mid-restoration, with the porch framed, built by Legacy Builders in Echo Park", stage: 'during' },
      ],
    },
  ],
};
