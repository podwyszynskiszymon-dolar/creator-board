import { Block } from "@/components/ui/skeleton";
import { getI18n } from "@/i18n/server";

/**
 * Shown at once while a board loads: the header, the view switch and three
 * columns of grey cards, in the same places as the real board.
 */
export default async function BoardLoading() {
  const { t } = await getI18n();
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <p role="status" className="sr-only">
        {t.common.loadingPage}
      </p>
      <div aria-hidden="true" className="flex flex-col">
        <div className="flex flex-col gap-3 bg-muted/65 px-4 pt-4 md:px-8 md:pt-6">
          <div className="flex items-center gap-3">
            <Block className="size-11 shrink-0 md:size-13" />
            <Block className="h-8 w-52 max-w-full" />
          </div>
          <div className="h-11 md:h-10" />
        </div>
        <div className="flex gap-3 overflow-hidden p-4 md:px-8 md:py-5">
          {[3, 2, 1].map((cards, column) => (
            <div key={column} className={"flex w-[85vw] max-w-76 shrink-0 flex-col gap-2.5 rounded-2xl bg-muted/65 p-2.5 sm:w-76"}>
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
