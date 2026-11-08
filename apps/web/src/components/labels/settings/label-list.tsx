import { MAX_SMART_LABELS } from "@avazal/schema/mail/ai";
import type { ReactNode } from "react";
import { SettingsCard } from "@/components/settings/layout/settings-card";

export function LabelList({
  children,
  count,
}: {
  readonly children: ReactNode;
  readonly count: number;
}) {
  return (
    <SettingsCard title="Labels" trailing={`${count} of ${MAX_SMART_LABELS}`}>
      {children}
    </SettingsCard>
  );
}
