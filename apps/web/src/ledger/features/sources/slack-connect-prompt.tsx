import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { SlackNotice } from "@/ledger/features/sources/slack-notice";
import type { Editing } from "@/ledger/features/sources/target-tabs";
import { useConnectionActions } from "@/ledger/features/sources/use-connection-actions";

const CONNECT_PROMPT = {
  personal: {
    title: "Add the channels you’re in",
    body: "Connect your own Slack to record private and Slack Connect channels you’re a member of.",
    note: "Nothing is posted and no app joins your channels",
  },
  organization: {
    title: "Record public channels for everyone",
    body: "Connect the Avazal bot to capture public channels nobody connected is in and to send trigger DMs. You pick each channel, and the app visibly joins it.",
    note: "Slack shows “Avazal joined” in each channel you pick",
  },
} as const satisfies Record<
  Editing,
  { title: string; body: string; note: string }
>;

export function SlackConnectPrompt({
  source,
  via,
}: {
  readonly source: ConnectionSource;
  readonly via: Editing;
}) {
  const actions = useConnectionActions(source);
  const connect =
    via === "organization" ? actions.forOrganization : actions.personal;
  const copy = CONNECT_PROMPT[via];
  return (
    <section className="flex flex-col items-start gap-3 rounded-lg p-5 ring-1 ring-border-subtle ring-inset">
      <div className="flex flex-col gap-1">
        <h3 className="font-medium text-ink text-sm/5">{copy.title}</h3>
        <p className="text-pretty text-ink-muted text-label/4.5">{copy.body}</p>
      </div>
      <SlackNotice via={via}>{copy.note}</SlackNotice>
      {connect === undefined ? null : (
        <Button
          className="mt-1"
          disabled={actions.opening}
          onClick={connect.run}
          variant={via === "organization" ? "outline" : "primary"}
        >
          {connect.label}
        </Button>
      )}
    </section>
  );
}
