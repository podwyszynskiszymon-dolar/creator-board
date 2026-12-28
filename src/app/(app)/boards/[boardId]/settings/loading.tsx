import { Block } from "@/components/ui/skeleton";
import { getI18n } from "@/i18n/server";

/**
 * Shown at once while a board's settings load: the back link, the header and
 * the settings boxes (columns, tags, board actions) in the same places as the
 * real page (max-w-3xl, like settings/page.tsx).
 */
export default async function BoardSettingsLoading() {
  const { t } = await getI18n();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-8">
      <p role="status" className="sr-only">
        {t.common.loadingPage}
      </p>
      <div aria-hidden="true" className="flex flex-col gap-6">
        <Block className="h-4 w-28" />
        <div className="flex flex-col gap-2">
          <Block className="h-9 w-56" />
          <Block className="h-4 w-40" />
        </div>
        {[5, 3, 2].map((rows, box) => (
          <div key={box} className="flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-panel dark:border">
            <Block className="h-5 w-32" />
            {Array.from({ length: rows }, (_, row) => (
              <Block key={row} className="h-10 rounded-xl" />
            ))}
          </div>
        ))}
      </div>
    </main>
  );
}
