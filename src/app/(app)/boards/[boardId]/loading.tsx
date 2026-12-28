import { Block } from "@/components/ui/skeleton";
import { getI18n } from "@/i18n/server";
import { COLUMN_SURFACE } from "@/lib/palette-styles";
import { cn } from "@/lib/utils";

/**
 * Shown at once while a board loads: the header, the view switch and three
 * columns of grey cards, in the same places as the real board.
 */
export default async function BoardLoading() {
  const { t } = await getI18n();
  return (
    <main className="flex min-h-0 flex-1 flex-col gap-5 p-4 md:p-8">
      <p role="status" className="sr-only">
        {t.common.loadingPage}
      </p>
      <div aria-hidden="true" className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Block className="h-10 w-64 max-w-full" />
          <Block className="h-4 w-32" />
        </div>
        <Block className="h-11 w-96 max-w-full rounded-full" />
        <Block className="h-10 w-full max-w-xl rounded-full" />
        <div className="flex gap-4 overflow-hidden">
          {[3, 2, 1].map((cards, column) => (
            <div key={column} className={cn("flex w-[85vw] max-w-72 shrink-0 flex-col gap-3 rounded-3xl p-3 sm:w-72", COLUMN_SURFACE)}>
              <Block className="h-5 w-24" />
              {Array.from({ length: cards }, (_, index) => (
                <div key={index} className="h-20 rounded-xl bg-card shadow-panel motion-safe:animate-pulse" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
