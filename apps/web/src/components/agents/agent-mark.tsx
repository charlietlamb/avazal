import type { HarnessId } from "@avazal/harnesses/schema/harness";
import { AVATAR_TONE } from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";

const MARK: Readonly<
  Record<HarnessId, { readonly initial: string; readonly logo?: string }>
> = {
  capy: { initial: "C", logo: "/agents/capy.png" },
  cursor: { initial: "C", logo: "/agents/cursor.png" },
  devin: { initial: "D", logo: "/agents/devin.png" },
  claude: { initial: "C", logo: "/agents/claude.png" },
  codex: { initial: "C", logo: "/agents/codex.png" },
  hoplite: { initial: "H", logo: "/agents/hoplite.png" },
  fake: { initial: "S" },
};

const BOX = {
  12: "size-3 rounded-xs text-5xs font-bold leading-2.5",
  16: "size-4 rounded-xs text-4xs font-medium leading-3",
  18: "size-4.5 rounded-xs text-4xs font-semibold leading-3",
  20: "size-5 rounded-sm text-3xs font-medium leading-3",
  24: "size-6 rounded-sm text-2xs font-medium leading-3.5",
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
        "relative flex shrink-0 select-none items-center justify-center overflow-hidden after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-border-subtle after:ring-inset",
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
