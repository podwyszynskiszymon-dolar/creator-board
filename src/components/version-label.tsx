import { cn } from "@/lib/utils";

/**
 * A quiet "kanbanOS v0.2.0 · a1b2c3d" line: which version and which deployed
 * commit is running (handy when reporting a bug). Values come from the server
 * (src/server/version.ts); this component only shows them.
 */
export function VersionLabel({
  version,
  build,
  className,
}: {
  version: string;
  build: string;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex items-center gap-1.5 font-mono text-[0.6875rem] tracking-tight text-muted-foreground/70 tabular-nums select-text",
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-caramel" aria-hidden="true" />
      <span>kanbanOS v{version}</span>
      <span aria-hidden="true">·</span>
      <span title={build === "dev" ? undefined : `Build ${build}`}>{build}</span>
    </p>
  );
}
