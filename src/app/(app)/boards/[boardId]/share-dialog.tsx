"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Check, Copy, LogOut, Mail, Share2, UserMinus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { AppSelect } from "@/components/app-select";
import { useToast } from "@/components/toast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLE_LABEL, ROLES, type BoardRole, type MemberRole } from "@/lib/schemas/sharing";
import type { PendingInvite } from "@/server/services/invites";
import type { Person } from "@/server/services/members";

import {
  changeRoleAction,
  inviteAction,
  removeMemberAction,
  revokeInviteAction,
  signUpLinkAction,
} from "../sharing-actions";

const ROLE_OPTIONS = ROLES.map((role) => ({ value: role, label: ROLE_LABEL[role] }));

/**
 * "Share": who is on this board. The owner invites people by email (editor or
 * viewer), changes roles, removes people and withdraws invitations. Members
 * see the list and can leave. Claude can never do any of this.
 */
export function ShareDialog({
  boardId,
  boardName,
  people,
  invites,
  viewerId,
  viewerRole,
}: {
  boardId: string;
  boardName: string;
  people: Person[];
  invites: PendingInvite[];
  viewerId: string;
  viewerRole: BoardRole;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("editor");
  // The last invitation sent from this dialog; url is filled in when the owner asks for a sign-up link.
  const [link, setLink] = useState<{ inviteId: string; email: string; url: string | null; existing: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const isOwner = viewerRole === "owner";

  function run(task: () => Promise<{ error: string | null }>, done: string, after?: () => void) {
    startTransition(async () => {
      const result = await task();
      if (result.error) toast({ message: result.error, tone: "error" });
      else {
        toast({ message: done, tone: "default" });
        after?.();
      }
    });
  }

  function invite(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!address) return;
    startTransition(async () => {
      const result = await inviteAction(boardId, address, role);
      if (result.error) {
        toast({ message: result.error, tone: "error" });
        return;
      }
      setLink(result.inviteId ? { inviteId: result.inviteId, email: address, url: null, existing: false } : null);
      setCopied(false);
      setEmail("");
    });
  }

  function makeLink() {
    if (!link) return;
    startTransition(async () => {
      const result = await signUpLinkAction(link.inviteId);
      if (result.error) {
        toast({ message: result.error, tone: "error" });
        return;
      }
      setLink({ ...link, url: result.link ?? null, existing: result.link === null });
    });
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      toast({ message: "Could not copy. Select the link and copy it by hand.", tone: "error" });
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (setOpen(next), next || setLink(null))}>
      <Dialog.Trigger
        render={
          <Button variant="outline">
            <Share2 aria-hidden="true" /> Share
          </Button>
        }
      />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/30 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[90svh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-2xl border bg-background p-5 shadow-2xl outline-none md:p-6">
          <header className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-lg font-semibold">Share “{boardName}”</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground">
                {isOwner
                  ? "Invite people by email. Editors can change cards, columns and tags; viewers can only look."
                  : "The people on this board."}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </header>

          {isOwner && (
            <form onSubmit={invite} className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor="invite-email" className="sr-only">
                Email address
              </label>
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="invite-email"
                  type="email"
                  autoComplete="off"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.currentTarget.value)}
                  className="pl-9"
                />
              </div>
              <div className="sm:w-36">
                <AppSelect
                  id="invite-role"
                  ariaLabel="What they can do"
                  defaultValue={role}
                  options={ROLE_OPTIONS}
                  onValueChange={(value) => setRole(value as MemberRole)}
                />
              </div>
              <Button type="submit" disabled={pending || email.trim() === ""}>
                Invite
              </Button>
            </form>
          )}

          {link && (
            <div role="status" className="flex flex-col gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
              <p>
                Invitation saved. If <span className="font-medium">{link.email}</span> already has an account, they will
                find it on their Dashboard when they log in.
              </p>
              {link.url ? (
                <>
                  <p>Send them this one-time link to create their account (they choose a password):</p>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={link.url}
                      aria-label="Sign-up link"
                      className="font-mono text-xs"
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <Button type="button" variant="outline" onClick={() => copy(link.url ?? "")} aria-label="Copy sign-up link">
                      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">Anyone with this link can sign in as them, so send it only to them.</p>
                </>
              ) : link.existing ? (
                <p className="text-muted-foreground">They already have an account: no link needed.</p>
              ) : (
                <Button type="button" variant="outline" size="sm" className="self-start" disabled={pending} onClick={makeLink}>
                  No account yet? Make a sign-up link
                </Button>
              )}
            </div>
          )}

          <section aria-labelledby="people-heading" className="flex flex-col gap-2">
            <h3 id="people-heading" className="text-sm font-semibold">
              People ({people.length})
            </h3>
            <ul className="flex flex-col divide-y rounded-xl border">
              {people.map((person) => (
                <li key={person.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                  <Avatar name={person.name} src={person.avatarUrl} decorative />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {person.name}
                      {person.id === viewerId && <span className="text-muted-foreground"> (you)</span>}
                    </span>
                    {person.email && <span className="truncate text-xs text-muted-foreground">{person.email}</span>}
                  </span>
                  {person.role === "owner" || !isOwner ? (
                    <span className="text-sm text-muted-foreground">{ROLE_LABEL[person.role]}</span>
                  ) : (
                    <div className="w-32">
                      <AppSelect
                        id={`role-${person.id}`}
                        ariaLabel={`Role of ${person.name}`}
                        defaultValue={person.role}
                        options={ROLE_OPTIONS}
                        onValueChange={(value) =>
                          run(() => changeRoleAction(boardId, person.id, value), `${person.name}: ${ROLE_LABEL[value as MemberRole]}.`)
                        }
                      />
                    </div>
                  )}
                  {isOwner && person.role !== "owner" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${person.name} from this board`}
                      disabled={pending}
                      onClick={() => run(() => removeMemberAction(boardId, person.id), `${person.name} removed.`)}
                    >
                      <UserMinus aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {isOwner && invites.length > 0 && (
            <section aria-labelledby="invites-heading" className="flex flex-col gap-2">
              <h3 id="invites-heading" className="text-sm font-semibold">
                Waiting for an answer ({invites.length})
              </h3>
              <ul className="flex flex-col divide-y rounded-xl border">
                {invites.map((invite) => (
                  <li key={invite.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">{invite.email}</span>
                    <span className="text-muted-foreground">{ROLE_LABEL[invite.role]}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => run(() => revokeInviteAction(invite.id), `Invitation to ${invite.email} withdrawn.`)}
                    >
                      Withdraw
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!isOwner && (
            <Button
              variant="outline"
              className="self-start text-destructive"
              disabled={pending}
              onClick={() =>
                run(() => removeMemberAction(boardId, viewerId), `You left “${boardName}”.`, () => router.push("/"))
              }
            >
              <LogOut aria-hidden="true" /> Leave this board
            </Button>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
