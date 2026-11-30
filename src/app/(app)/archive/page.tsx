import { ComingSoon } from "@/components/coming-soon";
import { requireUser } from "@/server/auth";

export const metadata = { title: "Archive · Creator Board" };

export default async function Page() {
  await requireUser();
  return <ComingSoon title="Archive" phase="Phase 8" />;
}
