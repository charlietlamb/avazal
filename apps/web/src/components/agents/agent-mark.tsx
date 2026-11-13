import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { cn } from "@avazal/ui/lib/utils";

const MARK: Readonly<
  Record<HarnessId, { readonly initial: string; readonly logo?: string }>
> = {
  capy: { initial: "C", logo: "/agents/capy.png" },
  devin: { initial: "D", logo: "/agents/devin.png" },
  claude: { initial: "C", logo: "/agents/claude.png" },
  fake: { initial: "S" },
};

const RADIUS = { 16: "rounded-xs", 20: "rounded-sm" } as const;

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
      className={cn(RADIUS[size], className)}
      size={size}
    >
      {logo === undefined ? null : <Avatar.Image alt="" src={logo} />}
      <Avatar.Fallback tone="cobalt">{initial}</Avatar.Fallback>
    </Avatar>
  );
}
