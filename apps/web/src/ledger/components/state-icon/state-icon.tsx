import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { cn } from "@avazal/ui/lib/utils";
import { Icon } from "@/ledger/components/icon/icon";
import {
  GITHUB_STATE,
  isGithubState,
} from "@/ledger/components/state-icon/github-state";
import type { WorkState } from "@/ledger/components/state-icon/work-state";

export function StateIcon({
  className,
  state,
}: {
  readonly className?: string;
  readonly state: WorkState;
}) {
  if (!isGithubState(state)) {
    return <TodoStatusIcon className={className} status={state} />;
  }
  const { glyph, tone } = GITHUB_STATE[state];
  return (
    <Icon
      className={cn(tone, className)}
      data-state={state}
      glyph={glyph}
      size={14}
    />
  );
}
