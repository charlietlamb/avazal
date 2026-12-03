import type { ReactNode } from "react";
import {
  type SettingsSectionId,
  settingsSection,
} from "@/settings/settings-sections";

export function SettingsSection({
  actions,
  children,
  description,
  section,
}: {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly description?: string;
  readonly section: SettingsSectionId;
}) {
  const { label } = settingsSection(section);
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-6">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="font-semibold text-ink text-page tracking-heading">
            {label}
          </h1>
          {description ? (
            <p className="text-ink-muted text-label leading-5">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2.5">{actions}</div>
        ) : null}
      </header>
      {children}
    </div>
  );
}
