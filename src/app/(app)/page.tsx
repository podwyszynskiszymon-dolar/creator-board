import { Alert, AlertDescription } from "@/components/ui/alert";

export default async function Home({ searchParams }: PageProps<"/">) {
  const { password } = await searchParams;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      {password === "changed" && (
        <Alert role="status" className="max-w-sm">
          <AlertDescription>Your new password is saved.</AlertDescription>
        </Alert>
      )}
      <h1 className="text-3xl font-semibold tracking-tight">Creator Board</h1>
      <p className="text-muted-foreground">You are signed in. Boards are coming next.</p>
    </main>
  );
}
