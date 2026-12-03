import { PageSkeleton } from "@/components/ui/skeleton";
import { getI18n } from "@/i18n/server";

/** Shown at once while this page loads (Next.js uses it as the Suspense fallback). */
export default async function Loading() {
  const { t } = await getI18n();
  return <PageSkeleton label={t.common.loadingPage} rows={5} />;
}
