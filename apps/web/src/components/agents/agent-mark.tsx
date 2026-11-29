import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AVATAR_TONE } from "@avazal/ui/lib/styles/avatar-styles";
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
  hoplite: { initial: "H" },
  fake: { initial: "S" },
};

const BOX = {
  12: "size-3 rounded-[3px] text-5xs font-bold leading-2.5",
  16: "size-4 rounded-xs text-4xs font-medium leading-3",
  20: "size-5 rounded-sm text-3xs font-medium leading-3",
  32: "size-8 rounded-md text-sm font-medium leading-5",
} as const;

export function AgentMark({
  className,
  harness,
  size = 16,
}: {
  readonly className?: string;
  readonly harness: HarnessId;
  readonly size?: keyof typeof BOX;
}) {
  const { initial, logo } = MARK[harness];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 select-none items-center justify-center overflow-hidden ring-1 ring-border-subtle",
        AVATAR_TONE.cobalt,
        BOX[size],
        className
      )}
    >
      {initial}
      {logo === undefined ? null : (
        <img
          alt=""
          className="absolute inset-0 size-full object-cover"
          height={size}
          src={logo}
          width={size}
        />
      )}
    </span>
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
