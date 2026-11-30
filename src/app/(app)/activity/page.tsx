import { ComingSoon } from "@/components/coming-soon";
import { requireUser } from "@/server/auth";

export const metadata = { title: "Activity · Creator Board" };

export default async function Page() {
  await requireUser();
  return <ComingSoon title="Activity" phase="Phase 8" />;
}
