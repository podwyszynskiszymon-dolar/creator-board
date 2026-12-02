import { redirect } from "next/navigation";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAuthStatus } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

import { authorizationIdSchema } from "./authorization-id";
import { ConsentForm } from "./consent-form";
import { AuthLogo } from "../../login/auth-shell";

export const metadata = { title: "Allow access · Creator Board" };

/**
 * /oauth/consent?authorization_id=… : Supabase's OAuth server sends you here
 * when an app (Claude) asks to use Creator Board on your behalf.
 * You must be signed in (with your code, if two-factor is on); then you see who
 * is asking and what it may do, and answer Allow or Deny.
 */
export default async function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  const { authorization_id: rawId } = await searchParams;
  const id = authorizationIdSchema.safeParse(rawId);
  if (!id.success) return <Message title="Request not found" text="Start the connection from Claude again." />;

  // Come back here after signing in (login passes "next" through the two-factor step too).
  const here = `/oauth/consent?authorization_id=${encodeURIComponent(id.data)}`;
  const status = await getAuthStatus();
  if (status === "signed-out") redirect(`/login?next=${encodeURIComponent(here)}`);
  if (status === "needs-second-factor") redirect(`/login/verify?next=${encodeURIComponent(here)}`);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id.data);
  if (error || !data) {
    return (
      <Message
        title="Request expired"
        text="This request has expired or was already answered. Start the connection from Claude again."
      />
    );
  }
  // Already allowed before: Supabase answers with the return address straight away.
  if (!("authorization_id" in data)) redirect(data.redirect_url);

  // The app name is chosen by whoever registered the app; the return address cannot be faked.
  const returnHost = new URL(data.redirect_uri).host;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-10">
      <AuthLogo />
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Allow {data.client.name} to use Creator Board?</CardTitle>
          <CardDescription>
            Signed in as {data.user.email}. After you answer, you go back to{" "}
            <strong className="text-foreground">{returnHost}</strong>. If that is not the app you just connected, choose
            Deny.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 text-sm">
            <p className="font-medium">It will be able to:</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              <li>see your boards, columns, tags and cards</li>
              <li>create and change boards, columns, tags and cards, and move cards</li>
              <li>remove checklist items, links or tags from a card (it asks you first)</li>
            </ul>
            <p className="font-medium">It will never be able to:</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              <li>delete or archive cards, boards, columns or tags</li>
              <li>see your password, or change your account</li>
            </ul>
            <p className="text-muted-foreground">
              Every change it makes appears in Activity as made by Claude, and you can undo it there.
            </p>
          </div>
          <ConsentForm authorizationId={data.authorization_id} />
        </CardContent>
      </Card>
    </main>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-10">
      <AuthLogo />
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{text}</CardDescription>
        </CardHeader>
      </Card>
    </main>
  );
}
