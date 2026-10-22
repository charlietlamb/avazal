import type { ReactNode } from "react";
import { SettingsList } from "@/components/settings/settings-list";

export function SettingsCard({
  children,
  title,
  trailing,
}: {
  readonly children: ReactNode;
  readonly title?: string;
  readonly trailing?: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <SettingsList>
        {title ? (
          <div className="flex h-10 items-center justify-between gap-4 px-4">
            <h2 className="font-medium text-ink text-label leading-5">
              {title}
            </h2>
            {trailing ? (
              <span className="text-ink-faint text-xs leading-4">
                {trailing}
              </span>
            ) : null}
          </div>
        ) : null}
        {children}
      </SettingsList>
    </section>
  );
}
