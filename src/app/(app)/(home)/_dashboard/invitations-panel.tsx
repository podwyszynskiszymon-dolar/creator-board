"use client";

import { MailOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { BoardIcon } from "@/components/board-icon";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { asPaletteColor, ICON_TILE } from "@/lib/palette-styles";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { MyInvitation } from "@/server/services/invites";

import { acceptInvitationAction, declineInvitationAction } from "../../boards/sharing-actions";
import { Panel } from "./panel";

/** Boards someone invited you to (shown only while there are any). Accepting opens the board. */
export function InvitationsPanel({ invitations }: { invitations: MyInvitation[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  function accept(invitation: MyInvitation) {
    startTransition(async () => {
      const result = await acceptInvitationAction(invitation.id);
      if (result.error) {
        toast({ message: result.error, tone: "error" });
        return;
      }
      toast({ message: t.dashboard.joined(invitation.boardName), tone: "default" });
      if (result.boardId) router.push(`/boards/${result.boardId}`);
    });
  }

  function decline(invitation: MyInvitation) {
    startTransition(async () => {
      const result = await declineInvitationAction(invitation.id);
      toast(result.error ? { message: result.error, tone: "error" } : { message: t.dashboard.declined, tone: "default" });
    });
  }

  return (
    <Panel title={t.dashboard.invitations} icon={MailOpen} className="border-primary/30">
      <ul className="flex flex-col gap-2">
        {invitations.map((invitation) => {
          const color = asPaletteColor(invitation.boardColor);
          return (
            <li key={invitation.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-muted/60 px-3 py-2.5">
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", color ? ICON_TILE[color] : "bg-muted")}>
                <BoardIcon icon={invitation.boardIcon} color={invitation.boardColor} className="size-5 text-current" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{invitation.boardName}</span>
                <span className="text-xs text-muted-foreground">
                  {invitation.ownerName ? `${t.dashboard.from(invitation.ownerName)} · ` : ""}
                  {t.share.roles[invitation.role]}
                </span>
              </span>
              <span className="flex gap-2">
                <Button variant="ghost" disabled={pending} onClick={() => decline(invitation)}>
                  {t.dashboard.decline}
                </Button>
                <Button disabled={pending} onClick={() => accept(invitation)}>
                  {t.dashboard.join}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
