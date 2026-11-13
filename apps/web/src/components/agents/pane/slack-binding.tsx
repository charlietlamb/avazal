import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { PaneSection } from "@/components/agents/pane/pane-section";

export function SlackBinding({ run }: { readonly run: RunView }) {
  if (run.source._tag !== "ChatThread") {
    return null;
  }
  const agent = HARNESS_INFO[run.harness].name;
  return (
    <PaneSection title="Slack thread">
      <div className="flex flex-col gap-1.5 rounded-lg border border-border px-3 py-2.5">
        <p className="truncate font-medium text-ink text-label">
          {run.source.label}
        </p>
        <p className="text-ink-muted text-xs leading-4.5">
          {agent} posts its status, questions and result there. Replies that
          mention it, or yours, are sent to the run.
        </p>
        <p className="text-ink-faint text-xs">
          {run.bound ? "Kept in this thread" : "Not kept in this thread"}
        </p>
      </div>
    </PaneSection>
  );
}
