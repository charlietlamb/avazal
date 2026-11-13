import { HARNESS_INFO, isMirrored } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { Link } from "@tanstack/react-router";
import { PaneSection } from "@/components/agents/pane/pane-section";

const copyFor = (run: RunView, agent: string) => {
  if (run.bound) {
    return `${agent} posts its status, questions and result there. Replies that mention it, or yours, are sent to the run.`;
  }
  return isMirrored(run.harness, run.credentialId)
    ? `Mirrored from this thread. Messages you send here are posted there as you, mentioning ${agent}.`
    : `Started from this thread. ${agent} replies there itself.`;
};

export function SlackBinding({ run }: { readonly run: RunView }) {
  const { source } = run;
  if (source._tag !== "ChatThread") {
    return null;
  }
  const agent = HARNESS_INFO[run.harness].name;
  return (
    <PaneSection title="Slack thread">
      <div className="flex flex-col gap-1.5 rounded-lg border border-border px-3 py-2.5">
        <Link
          className="truncate font-medium text-ink text-label underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
          data-source-link
          search={{
            conversation: source.conversationId,
            ...(source.threadRootId === source.messageId
              ? {}
              : { thread: source.threadRootId }),
            ...(source.messageId === undefined
              ? {}
              : { message: source.messageId }),
          }}
          to="/chat"
        >
          {source.label}
        </Link>
        <p className="text-ink-muted text-xs leading-4.5">
          {copyFor(run, agent)}
        </p>
      </div>
    </PaneSection>
  );
}
