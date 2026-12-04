import { Panel } from "@/components/panel/panel";
import { GeneralForm } from "@/features/settings/general/general-form";

export function GeneralPage() {
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>General</Panel.Title>
      </Panel.Header>
      <GeneralForm />
    </Panel>
  );
}
