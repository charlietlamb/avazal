import { ShortcutRow } from "@/components/settings/keyboard/shortcut-row";
import { SettingsCard } from "@/components/settings/layout/settings-card";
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
      <SettingsCard>
        {ids.map((id) => (
          <ShortcutRow id={id} key={id} />
        ))}
      </SettingsCard>
    </section>
  );
}
