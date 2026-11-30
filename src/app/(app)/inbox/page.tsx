import { ComingSoon } from "@/components/coming-soon";
import { requireUser } from "@/server/auth";

export const metadata = { title: "Inbox · Creator Board" };

export default async function Page() {
  await requireUser();
  return <ComingSoon title="Inbox" phase="Phase 6" />;
}
