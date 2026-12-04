import type { AiSettings } from "@avazal/schema/mail/ai";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { DRAFT_SETTINGS_FORM } from "@/components/drafts/draft-settings-frame";
import { DraftsToggle } from "@/components/drafts/drafts-toggle";
import { InstructionsForm } from "@/components/drafts/instructions-form";
import type { DraftSettingsActions } from "@/drafts/draft-settings-state";

export function DraftSettingsCard({
  failed,
  instructions,
  onInstructionsChange,
  onSubmit,
  settings,
  update,
}: {
  readonly failed: boolean;
  readonly instructions: string;
  readonly onInstructionsChange: (instructions: string) => void;
  readonly onSubmit: () => void;
  readonly settings: AiSettings;
  readonly update: DraftSettingsActions["update"];
}) {
  return (
    <SettingsFrame.Card>
      <DraftsToggle settings={settings} update={update} />
      <InstructionsForm
        failed={failed}
        formId={DRAFT_SETTINGS_FORM}
        onChange={onInstructionsChange}
        onSubmit={onSubmit}
        value={instructions}
      />
    </SettingsFrame.Card>
  );
}
