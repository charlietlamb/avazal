import type { ReactNode } from "react";

export function SettingsFrameRoot({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="@container min-w-0 flex-1 overflow-y-auto">
      <div className="@xl:px-18 px-4 @xl:py-14 py-8">
        <div className="mx-auto max-w-170">
          <div className="max-w-160">{children}</div>
        </div>
      </div>
    </div>
  );
}
