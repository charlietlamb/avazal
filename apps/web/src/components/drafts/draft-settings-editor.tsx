import type { AiSettings } from "@avazal/schema/mail-ai";
import { DraftSettingsCard } from "@/components/drafts/draft-settings-card";
import { DraftSettingsFrame } from "@/components/drafts/draft-settings-frame";
import { LeaveGuard } from "@/components/settings/leave-guard";
import { useInstructionsForm } from "@/drafts/use-instructions-form";

export function DraftSettingsEditor({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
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
