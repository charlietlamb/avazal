import { useQuery } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { TriggersFrame } from "@/components/triggers/triggers-frame";
import { TriggersOff } from "@/components/triggers/triggers-off";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export function TriggersGate() {
  const features = useQuery(workspaceFeaturesQuery);
  if (features.data !== undefined) {
    return features.data.triggers ? <Outlet /> : <TriggersOff />;
  }
  return (
    <TriggersFrame>
      <div
        className="flex min-h-0 flex-1 flex-col px-(--panel-inset,--spacing(6)) pt-4 pb-6"
        data-design="triggers-gate"
      >
        <SettingsQueryState noun="triggers" query={features}>
          {() => null}
        </SettingsQueryState>
      </div>
    </TriggersFrame>
  );
}
