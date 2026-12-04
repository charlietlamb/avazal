import type { ReactNode } from "react";
import { WorkspaceIcon } from "@/components/workspace-icon/workspace-icon";

export function WorkspaceRow({
  name,
  logo,
  children,
}: {
  readonly children: ReactNode;
  readonly logo: string | null;
  readonly name: string;
}) {
  return (
    <li className="flex h-13 shrink-0 items-center gap-3 pr-2.5 pl-3 not-last:shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]">
      <WorkspaceIcon logo={logo} />
      <span className="grow basis-0 font-medium text-ink text-sm/5">
        {name}
      </span>
      {children}
    </li>
  );
}
