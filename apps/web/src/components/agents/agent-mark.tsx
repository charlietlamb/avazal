import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const MARK: Readonly<
  Record<HarnessId, { readonly initial: string; readonly logo?: string }>
> = {
  capy: { initial: "C", logo: "/agents/capy.png" },
  cursor: { initial: "C", logo: "/agents/cursor.png" },
  devin: { initial: "D", logo: "/agents/devin.png" },
  claude: { initial: "C", logo: "/agents/claude.png" },
  codex: { initial: "C", logo: "/agents/codex.png" },
  fake: { initial: "S" },
};

const RADIUS = {
  16: "rounded-xs",
  20: "rounded-sm",
  32: "rounded-md",
} as const;

export function AgentMark({
  className,
  harness,
  size = 16,
}: {
  readonly className?: string;
  readonly harness: HarnessId;
  readonly size?: keyof typeof RADIUS;
}) {
  const { initial, logo } = MARK[harness];
  return (
    <Avatar
      aria-hidden="true"
      className={cn(RADIUS[size], "ring-1 ring-border-subtle", className)}
      size={size}
    >
      {logo === undefined ? null : <Avatar.Image alt="" src={logo} />}
      <Avatar.Fallback tone="cobalt">{initial}</Avatar.Fallback>
    </Avatar>
  );
}

export function AgentLabel({
  children,
  harness,
}: {
  readonly children: ReactNode;
  readonly harness: HarnessId;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <AgentMark harness={harness} />
      <span className="truncate">{children}</span>
    </span>
  );
}
