import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { cn } from "@avazal/ui/lib/utils";
import { Icon } from "@/ledger/components/icon/icon";
import {
  GITHUB_STATE,
  isGithubState,
} from "@/ledger/components/state-icon/github-state";
import {
  STATE_LABEL,
  type WorkState,
} from "@/ledger/components/state-icon/work-state";

export function StateIcon({
  className,
  state,
}: {
  readonly className?: string;
  readonly state: WorkState;
}) {
  if (!isGithubState(state)) {
    return (
      <TodoStatusIcon
        className={className}
        label={STATE_LABEL[state]}
        status={state}
      />
    );
  }
  const { glyph, label, tone } = GITHUB_STATE[state];
  return (
    <Icon
      aria-hidden={undefined}
      aria-label={label}
      className={cn(tone, className)}
      data-state={state}
      glyph={glyph}
      role="img"
      size={14}
    />
  );
}
