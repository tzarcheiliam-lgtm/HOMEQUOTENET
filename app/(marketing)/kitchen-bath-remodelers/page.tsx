import { kitchenBathIndustry as industry } from '@/content/industries';
import {
  IndustryLandingPage,
  industryMetadata,
} from '@/components/marketing/industry-page';

export const metadata = industryMetadata(industry);

export default function KitchenBathRemodelersPage() {
  return <IndustryLandingPage industry={industry} />;
}
