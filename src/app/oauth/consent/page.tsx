import { redirect } from "next/navigation";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAuthStatus } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";

import { authorizationIdSchema } from "./authorization-id";
import { ConsentForm } from "./consent-form";
import { AuthLogo } from "../../login/auth-shell";
import { getI18n } from "@/i18n/server";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.allowAccess} · kanbanOS` };
}

/**
 * /oauth/consent?authorization_id=… : Supabase's OAuth server sends you here
 * when an app (Claude) asks to use kanbanOS on your behalf.
 * You must be signed in (with your code, if two-factor is on); then you see who
 * is asking and what it may do, and answer Allow or Deny.
 */
export default async function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  const { t } = await getI18n();
  const { authorization_id: rawId } = await searchParams;
  const id = authorizationIdSchema.safeParse(rawId);
  if (!id.success) return <Message title={t.auth.requestNotFound} text={t.auth.startAgain} />;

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
        title={t.auth.requestExpired}
        text={t.auth.expiredText}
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
          <CardTitle>{t.auth.consentTitle(data.client.name)}</CardTitle>
          <CardDescription>
            {t.auth.consentSignedIn(data.user.email ?? "")}{" "}
            <strong className="text-foreground">{returnHost}</strong>. {t.auth.consentIfNot}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 text-sm">
            <p className="font-medium">{t.auth.consentCan}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              {t.auth.consentCanList.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="font-medium">{t.auth.consentCannot}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              {t.auth.consentCannotList.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-muted-foreground">{t.auth.consentUndo}</p>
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
