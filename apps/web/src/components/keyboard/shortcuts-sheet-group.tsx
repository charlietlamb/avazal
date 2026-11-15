import { KbdSequence } from "@avazal/ui/components/kbd";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { keyGlyphs } from "@avazal/ui/lib/keyboard/key-glyphs";
import { splitMatch } from "@avazal/ui/lib/text/split-match";
import { KeyAlternatives } from "@/components/keyboard/key-alternatives";
import { activeKeysOf } from "@/keyboard/keybindings";
import { onDesktop, useKeyboardSettings } from "@/keyboard/keyboard-store";
import {
  listedShortcuts,
  type ShortcutSection,
  shortcutOf,
} from "@/keyboard/shortcuts";

const matchesKeys = (keys: readonly string[], query: string, text: string) =>
  keys.some((sequence) => sequence.includes(query)) ||
  text.toLowerCase().includes(query);

export function ShortcutsSheetGroup({
  query,
  section,
}: {
  readonly query: string;
  readonly section: ShortcutSection;
}) {
  const settings = useKeyboardSettings();
  const mod = useMetaKeyLabel();
  const needle = query.trim().toLowerCase();
  const rows = listedShortcuts(section)
    .filter((id) => onDesktop || shortcutOf(id).desktopOnly === undefined)
    .map((id) => ({
      id,
      label: shortcutOf(id).label,
      keys: activeKeysOf(id, settings, onDesktop),
    }))
    .filter(
      ({ keys, label }) =>
        keys.length > 0 &&
        (label.toLowerCase().includes(needle) ||
          matchesKeys(
            keys,
            needle,
            keys.map((sequence) => keyGlyphs(sequence, mod).join("")).join(" ")
          ))
    );
  if (rows.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col px-1.5">
      <h3 className="px-3.5 pt-3 pb-1.5 text-ink-faint text-xs leading-4">
        {section}
      </h3>
      <dl className="flex flex-col">
        {rows.map(({ id, keys, label }) => {
          const parts = splitMatch(label, needle);
          return (
            <div
              className="flex h-8 items-center justify-between gap-3 px-3.5"
              key={id}
            >
              <dt className="truncate text-ink-secondary text-label leading-4">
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
