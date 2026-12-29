import { Palette } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { getI18n, getLanguageChoice } from "@/i18n/server";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getTheme } from "@/server/services/profile";

import { SettingsCard } from "../settings-card";
import { AppearanceForm } from "./appearance-form";

/** The browser tab title, in the app's language. */
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: `${t.titles.appearance} · ${t.titles.settings} · kanbanOS` };
}

export default async function AppearancePage() {
  const user = await requireUser();
  const db = await createSupabaseServerClient();
  const [theme, language, { t, msg }] = await Promise.all([getTheme(db, user.id), getLanguageChoice(), getI18n()]);

  return (
    <SettingsCard icon={Palette} title={t.settings.appearance} description={t.settings.appearanceText} className="max-w-3xl">
      {theme.ok ? (
        <AppearanceForm current={theme.data} language={language} />
      ) : (
        <Alert variant="destructive">
          <AlertDescription>{msg(theme.error)}</AlertDescription>
        </Alert>
      )}
    </SettingsCard>
  );
}
