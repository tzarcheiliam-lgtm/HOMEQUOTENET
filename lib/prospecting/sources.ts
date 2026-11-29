/**
 * The business-data sources Refresh Prospects can search. Client-safe metadata
 * only (the dialog shows these); the fetching code lives in each provider
 * module and is chosen by `id` in lib/prospecting/run.ts.
 *
 * Each source is real data from the provider or nothing: with no key set it
 * is skipped, never faked.
 */

export interface ProspectSource {
  id: 'google_places' | 'yelp';
  label: string;
  /** Server environment variable that turns it on. */
  envVar: string;
  /** One line on what it is good for, shown under the checkbox. */
  hint: string;
}

export const PROSPECT_SOURCES: ProspectSource[] = [
  {
    id: 'google_places',
    label: 'Google Maps',
    envVar: 'GOOGLE_PLACES_API_KEY',
    hint: 'Best coverage: name, phone, website, address and open/closed.',
  },
  {
    id: 'yelp',
    label: 'Yelp',
    envVar: 'YELP_API_KEY',
    hint: 'Finds contractors Google misses. Phone and address, no website.',
  },
];

export type SourceId = ProspectSource['id'];

export function sourceById(id: string): ProspectSource | undefined {
  return PROSPECT_SOURCES.find((s) => s.id === id);
}

/** Every source whose key is in `env`, in priority order. */
export function configuredSources(env: Record<string, string | undefined> = process.env): ProspectSource[] {
  return PROSPECT_SOURCES.filter((s) => !!env[s.envVar]?.trim());
}
