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
  readonly description: string;
  readonly section: SettingsSectionId;
}) {
  const { group, label } = settingsSection(section);
  return (
    <div className="flex flex-col gap-10">
      <header className="flex items-end justify-between gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="font-medium text-ink-faint text-xs leading-4">
            {group}
          </span>
          <h1 className="font-semibold text-[23px] text-ink leading-7 tracking-[-0.02em]">
            {label}
          </h1>
          <p className="max-w-[480px] text-[13px] text-ink-muted leading-5">
            {description}
          </p>
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}
