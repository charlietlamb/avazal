import { Button } from "@avazal/ui/components/buttons/button";
import { useState } from "react";
import { KeyboardEditorContext } from "@/components/settings/keyboard/keyboard-editor-context";
import { KeyboardToolbar } from "@/components/settings/keyboard/keyboard-toolbar";
import { ShortcutCard } from "@/components/settings/keyboard/shortcut-card";
import { SingleKeysCard } from "@/components/settings/keyboard/single-keys-card";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import {
  filteredSections,
  NO_FILTER,
  type ShortcutFilter,
} from "@/keyboard/shortcut-filter";
import { useKeyboardEditor } from "@/keyboard/use-keyboard-editor";

export function KeyboardSection() {
  const editor = useKeyboardEditor();
  const [filter, setFilter] = useState<ShortcutFilter>(NO_FILTER);
  const { overrides, spaces } = editor.state;
  const edited = Object.keys(overrides).length;
  const sections = filteredSections(filter, overrides, spaces);
  return (
    <KeyboardEditorContext value={editor}>
      <SettingsSection
        actions={
          <Button
            disabled={edited === 0}
            onClick={editor.actions.resetAll}
            size="mail"
            variant="quiet"
          >
            Reset all
          </Button>
        }
        description="Press ? anywhere to see the shortcuts that work where you are. Changes save as you make them."
        section="keyboard"
      >
        <KeyboardToolbar edited={edited} filter={filter} onFilter={setFilter} />
        <SingleKeysCard />
        {sections.map(({ ids, section }) => (
          <ShortcutCard ids={ids} key={section} section={section} />
        ))}
        {sections.length === 0 ? (
          <p className="px-1 text-ink-faint text-xs leading-4">
            No shortcuts match.
          </p>
        ) : null}
      </SettingsSection>
    </KeyboardEditorContext>
  );
}
