import type { IndustryPage } from '@/content/types';
import { poolIndustry } from './pool';
import { generalContractorsIndustry } from './general-contractors';
import { roofingIndustry } from './roofing';
import { fencingIndustry } from './fencing';
import { hvacIndustry } from './hvac';
import { aduIndustry } from './adu-builders';
import { kitchenBathIndustry } from './kitchen-bath-remodelers';

export {
  poolIndustry,
  generalContractorsIndustry,
  roofingIndustry,
  fencingIndustry,
  hvacIndustry,
  aduIndustry,
  kitchenBathIndustry,
};

/**
 * Menu, footer, sitemap and homepage card order. Add a new industry here and
 * it appears everywhere at once. Focus trades (pool, roofing, ADU) come first.
 */
export const industries: IndustryPage[] = [
  poolIndustry,
  roofingIndustry,
  aduIndustry,
  generalContractorsIndustry,
  kitchenBathIndustry,
  hvacIndustry,
  fencingIndustry,
];
