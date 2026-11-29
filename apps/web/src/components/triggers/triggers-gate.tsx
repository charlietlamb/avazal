import { useQuery } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { TriggersOff } from "@/components/triggers/triggers-off";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export function TriggersGate() {
  const features = useQuery(workspaceFeaturesQuery).data;
  if (features === undefined) {
    return null;
  }
  return features.triggers ? <Outlet /> : <TriggersOff />;
}
