import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/server/auth";
import { createSupabaseServerClient } from "@/server/db/server-client";
import { getTheme } from "@/server/services/profile";

import { AppearanceForm } from "./appearance-form";

export const metadata = { title: "Appearance · Creator Board" };

export default async function AppearancePage() {
  await requireUser();
  const db = await createSupabaseServerClient();
  const theme = await getTheme(db);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>Saved to your account.</CardDescription>
      </CardHeader>
      <CardContent>
        {theme.ok ? (
          <AppearanceForm current={theme.data} />
        ) : (
          <Alert variant="destructive">
            <AlertDescription>{theme.error}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
