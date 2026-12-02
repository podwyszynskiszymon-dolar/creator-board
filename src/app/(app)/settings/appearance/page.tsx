import { Palette } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getTheme } from "@/server/services/profile";

import { SettingsCard } from "../settings-card";
import { AppearanceForm } from "./appearance-form";

export const metadata = { title: "Appearance · Settings · Creator Board" };

export default async function AppearancePage() {
  await requireUser();
  const db = await createSupabaseServerClient();
  const theme = await getTheme(db);

  return (
    <SettingsCard icon={Palette} title="Appearance" description="Light or dark, and the accent colour. Saved to your account." className="max-w-3xl">
      {theme.ok ? (
        <AppearanceForm current={theme.data} />
      ) : (
        <Alert variant="destructive">
          <AlertDescription>{theme.error}</AlertDescription>
        </Alert>
      )}
    </SettingsCard>
  );
}
