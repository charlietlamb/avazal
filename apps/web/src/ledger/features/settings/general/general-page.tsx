import { Panel } from "@/ledger/components/panel/panel";
import { GeneralForm } from "@/ledger/features/settings/general/general-form";

export function GeneralPage() {
  return (
    <Panel>
      <Panel.Header />
      <GeneralForm />
    </Panel>
  );
}
