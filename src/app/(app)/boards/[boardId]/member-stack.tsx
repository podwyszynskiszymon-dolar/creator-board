"use client";

import { useI18n } from "@/i18n/client";
import { Avatar } from "@/components/ui/avatar";
import type { Person } from "@/server/services/members";

/** Up to 4 overlapping avatars of the people on a board, then "+N". */
export function MemberStack({ people }: { people: Person[] }) {
  const { t } = useI18n();
  const shown = people.slice(0, 4);
  const more = people.length - shown.length;
  return (
    <ul aria-label={t.share.peopleOnBoard(people.length)} className="flex items-center -space-x-2">
      {shown.map((person) => (
        <li key={person.id}>
          <Avatar name={person.name} src={person.avatarUrl} />
        </li>
      ))}
      {more > 0 && (
        <li className="flex size-9 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground ring-2 ring-card">
          +{more}
        </li>
      )}
    </ul>
  );
}
