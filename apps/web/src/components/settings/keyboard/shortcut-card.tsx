import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { ShortcutRow } from "@/components/settings/keyboard/shortcut-row";
import type { ShortcutId, ShortcutSection } from "@/keyboard/shortcuts";

export function ShortcutCard({
  ids,
  section,
}: {
  readonly ids: readonly ShortcutId[];
  readonly section: ShortcutSection;
}) {
  return (
    <section aria-label={section} className="flex flex-col gap-2">
      <h2 className="px-1 font-medium text-ink-faint text-xs leading-4">
        {section}
      </h2>
      <SettingsFrame.Card>
        {ids.map((id) => (
          <ShortcutRow id={id} key={id} />
        ))}
      </SettingsFrame.Card>
    </section>
  );
}
