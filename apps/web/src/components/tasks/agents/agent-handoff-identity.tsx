import type { AgentChoice } from "@avazal/schema/tasks/agent-claim";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";

export function AgentHandoffIdentity({
  choice,
}: {
  readonly choice: Pick<AgentChoice, "profile" | "target" | "thread">;
}) {
  return (
    <>
      <AgentAvatar profile={choice.profile} size={20} />
      <span className="min-w-0 truncate font-semibold text-ink text-label leading-4.5">
        {choice.thread?.title ?? choice.profile.name}
      </span>
      {choice.target === null ? null : (
        <span className="min-w-0 flex-1 truncate text-ink-muted text-xs leading-[17px]">
          · {choice.target.label}
        </span>
      )}
    </>
  );
}
