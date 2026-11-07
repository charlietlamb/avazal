import type { AiSettings } from "@avazal/schema/mail/ai";
import { DraftSettingsCard } from "@/components/drafts/draft-settings-card";
import { DraftSettingsFrame } from "@/components/drafts/draft-settings-frame";
import { LeaveGuard } from "@/components/settings/forms/leave-guard";
import type { DraftSettingsActions } from "@/drafts/draft-settings-state";
import { useInstructionsForm } from "@/drafts/use-instructions-form";

export function DraftSettingsEditor({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: DraftSettingsActions["update"];
}) {
  const { dirty, failed, form, instructions, submitting } = useInstructionsForm(
    { settings, update }
  );
  return (
    <DraftSettingsFrame dirty={dirty} saving={submitting}>
      <LeaveGuard unsaved={dirty && !submitting} />
      <DraftSettingsCard
        failed={failed}
        instructions={instructions}
        onInstructionsChange={(value) =>
          form.setFieldValue("instructions", value)
        }
        onSubmit={() => form.handleSubmit()}
        settings={settings}
        update={update}
      />
    </DraftSettingsFrame>
  );
}
