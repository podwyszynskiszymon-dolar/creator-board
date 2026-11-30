/** Placeholder for pages that are planned but not built yet. */
export function ComingSoon({ title, phase }: { title: string; phase: string }) {
  return (
    <main className="flex flex-1 flex-col gap-2 p-4 md:p-6">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">Coming in {phase}.</p>
    </main>
  );
}
