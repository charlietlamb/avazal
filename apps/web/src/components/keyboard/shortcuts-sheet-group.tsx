import { KbdSequence } from "@avazal/ui/components/kbd";
import { splitMatch } from "@avazal/ui/lib/text/split-match";
import { KeyAlternatives } from "@/components/keyboard/key-alternatives";
import type { SheetRow } from "@/keyboard/sheet-sections";
import type { ShortcutSection } from "@/keyboard/shortcuts";

export function ShortcutsSheetGroup({
  needle,
  rows,
  section,
}: {
  readonly needle: string;
  readonly rows: readonly SheetRow[];
  readonly section: ShortcutSection;
}) {
  return (
    <section className="flex flex-col not-first:border-border not-first:border-t pb-2">
      <h3 className="sticky top-0 z-10 bg-raised px-5 pt-3 pb-1.5 text-ink-faint text-xs leading-4">
        {section}
      </h3>
      <dl className="flex flex-col">
        {rows.map(({ id, keys, label }) => {
          const parts = splitMatch(label, needle);
          return (
            <div
              className="flex h-7 items-center justify-between gap-3 px-5"
              key={id}
            >
              <dt className="truncate text-ink-muted text-label leading-4">
                {parts.before}
                <span className="font-semibold text-ink">{parts.match}</span>
                {parts.after}
              </dt>
              <dd>
                <KeyAlternatives>
                  {keys.map((sequence) => (
                    <KbdSequence key={sequence} keys={sequence} />
                  ))}
                </KeyAlternatives>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
