import "server-only";

import { AVATAR_BUCKET, shownName } from "@/lib/schemas/profile";
import type { BoardRole, MemberRole } from "@/lib/schemas/sharing";
import { friendlyDbError, type Result } from "@/server/errors";

import type { Db } from "./boards";

/** Someone on a board, as the app shows them. */
export type Person = {
  id: string;
  name: string;
  /** Only known for members (the address they were invited with) and for yourself. */
  email: string | null;
  avatarUrl: string | null;
  role: BoardRole;
};

const AVATAR_LINK_SECONDS = 60 * 60;

/**
 * Everyone on a board, owner first, with names and photos (row-level security
 * lets people who share a board see each other's name and photo, nothing more),
 * plus the signed-in person's own role.
 */
export async function getBoardPeople(
  db: Db,
  board: { id: string; ownerId: string },
  viewer: { id: string; email: string | null },
): Promise<Result<{ people: Person[]; viewerRole: BoardRole | null }>> {
  const { data: members, error } = await db
    .from("board_members")
    .select("user_id, role, email, created_at")
    .eq("board_id", board.id)
    .order("created_at");
  if (error) return { ok: false, error: friendlyDbError(error) };

  const ids = [board.ownerId, ...members.map((member) => member.user_id)];
  const { data: profiles, error: profileError } = await db
    .from("profiles")
    .select("id, display_name, avatar_path")
    .in("id", ids);
  if (profileError) return { ok: false, error: friendlyDbError(profileError) };
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));

  const paths = profiles.flatMap((profile) => (profile.avatar_path ? [profile.avatar_path] : []));
  const links = new Map<string, string>();
  if (paths.length > 0) {
    const { data } = await db.storage.from(AVATAR_BUCKET).createSignedUrls(paths, AVATAR_LINK_SECONDS);
    for (const item of data ?? []) if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
  }

  const person = (id: string, email: string | null, role: BoardRole): Person => {
    const profile = byId.get(id);
    const shownEmail = id === viewer.id ? viewer.email : email;
    return {
      id,
      name: profile?.display_name ?? (shownEmail ? shownName(null, shownEmail) : role === "owner" ? "Board owner" : "Member"),
      email: shownEmail,
      avatarUrl: profile?.avatar_path ? (links.get(profile.avatar_path) ?? null) : null,
      role,
    };
  };

  const people = [
    person(board.ownerId, null, "owner"),
    ...members.map((member) => person(member.user_id, member.email, member.role as MemberRole)),
  ];
  const viewerRole = people.find((p) => p.id === viewer.id)?.role ?? null;
  return { ok: true, data: { people, viewerRole } };
}

/**
 * Names and photos of the people behind changes in the Activity views. Same
 * sources as getBoardPeople: the profile name, else the start of the address
 * they were invited with. Best effort: someone not found (an account that is
 * gone, or no longer sharing a board with the viewer) is simply left out, and
 * the views say "Someone".
 */
export async function peopleByIds(
  db: Db,
  ids: string[],
): Promise<Map<string, { name: string; avatarUrl: string | null }>> {
  const people = new Map<string, { name: string; avatarUrl: string | null }>();
  if (ids.length === 0) return people;

  const [profiles, members] = await Promise.all([
    db.from("profiles").select("id, display_name, avatar_path").in("id", ids),
    db.from("board_members").select("user_id, email").in("user_id", ids),
  ]);
  if (profiles.error || members.error) {
    console.error("activity people not loaded", { reason: (profiles.error ?? members.error)?.message });
    return people;
  }

  const paths = profiles.data.flatMap((profile) => (profile.avatar_path ? [profile.avatar_path] : []));
  const links = new Map<string, string>();
  if (paths.length > 0) {
    const { data } = await db.storage.from(AVATAR_BUCKET).createSignedUrls(paths, AVATAR_LINK_SECONDS);
    for (const item of data ?? []) if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
  }

  const emailOf = new Map(members.data.map((member) => [member.user_id, member.email]));
  for (const profile of profiles.data) {
    const email = emailOf.get(profile.id) ?? null;
    if (!profile.display_name && !email) continue;
    people.set(profile.id, {
      name: shownName(profile.display_name, email),
      avatarUrl: profile.avatar_path ? (links.get(profile.avatar_path) ?? null) : null,
    });
  }
  return people;
}

export async function changeRole(db: Db, boardId: string, userId: string, role: MemberRole): Promise<Result<null>> {
  const { data, error } = await db
    .from("board_members")
    .update({ role })
    .eq("board_id", boardId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: "Only the board's owner can change roles." };
  return { ok: true, data: null };
}

/** The owner removes someone, or a member leaves (row-level security allows exactly these). */
export async function removeMember(db: Db, boardId: string, userId: string): Promise<Result<null>> {
  const { data, error } = await db
    .from("board_members")
    .delete()
    .eq("board_id", boardId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (data.length === 0) return { ok: false, error: "Not found. They may have left already." };
  return { ok: true, data: null };
}

/** For Claude's list_boards: per board, your role and who is on it (ids and names only). */
export type BoardTeam = { yourRole: BoardRole; people: { id: string; name: string; role: BoardRole }[] };

export async function teamsOfBoards(
  db: Db,
  boards: { id: string; ownerId: string }[],
  viewerId: string,
): Promise<Result<Map<string, BoardTeam>>> {
  const ids = boards.map((board) => board.id);
  const { data: members, error } = ids.length
    ? await db.from("board_members").select("board_id, user_id, role, email").in("board_id", ids)
    : { data: [], error: null };
  if (error) return { ok: false, error: friendlyDbError(error) };

  const personIds = [...new Set([...boards.map((board) => board.ownerId), ...members.map((member) => member.user_id)])];
  const { data: profiles, error: profileError } = await db.from("profiles").select("id, display_name").in("id", personIds);
  if (profileError) return { ok: false, error: friendlyDbError(profileError) };
  const nameOf = new Map(profiles.map((profile) => [profile.id, profile.display_name]));

  const teams = new Map<string, BoardTeam>();
  for (const board of boards) {
    const onBoard = members.filter((member) => member.board_id === board.id);
    const people = [
      { id: board.ownerId, name: nameOf.get(board.ownerId) ?? "Board owner", role: "owner" as const },
      ...onBoard.map((member) => ({
        id: member.user_id,
        name: nameOf.get(member.user_id) ?? shownName(null, member.email),
        role: member.role as MemberRole,
      })),
    ];
    const yourRole = people.find((person) => person.id === viewerId)?.role ?? "viewer";
    teams.set(board.id, { yourRole, people });
  }
  return { ok: true, data: teams };
}
