import { plural } from "@avazal/ui/lib/text/plural";
import { useSuspenseQuery } from "@tanstack/react-query";
import { isRecording, type SlackChannel } from "@/ledger/api/contract/slack";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ScopeChooser } from "@/ledger/features/sources/scope-chooser";
import { ScopeDialog } from "@/ledger/features/sources/scope-dialog";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { useScopeSave } from "@/ledger/features/sources/use-scope-save";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import {
  saveSlackChannelsMutation,
  slackChannelsOptions,
} from "@/ledger/queries/slack-queries";
import { sourceKeys, sourceOptions } from "@/ledger/queries/source-queries";

const itemOf = (channel: SlackChannel): ScopeItem => ({
  id: channel.id,
  name: channel.name,
  glyph: "#",
  selected: isRecording(channel),
  ...(channel.memberCount === undefined
    ? {}
    : { meta: plural(channel.memberCount, "member") }),
});

function SlackMeta({ sourceId }: { readonly sourceId: string }) {
  const { data: source } = useSuspenseQuery(sourceOptions(sourceId));
  return (
    <>
      <SourceIcon className="text-icon" kind="slack" size={14} />
      <div className="min-w-0 truncate font-medium text-ink-muted text-label/4.5">
        {source.name}
      </div>
    </>
  );
}

function SlackChooser({
  sourceId,
  confirmLabel,
  onSaved,
}: {
  readonly sourceId: string;
  readonly confirmLabel: string;
  readonly onSaved: () => void;
}) {
  const { data: session } = useSuspenseQuery(sessionOptions());
  const { data } = useSuspenseQuery(slackChannelsOptions(sourceId));
  const save = useScopeSave({
    mutation: saveSlackChannelsMutation(sourceId),
    refresh: [
      slackChannelsOptions(sourceId).queryKey,
      sourceKeys.detail(sourceId),
      sourceKeys.list(),
    ],
    unit: ["channel", "channels"],
    onSaved,
  });
  return (
    <ScopeChooser
      confirmLabel={confirmLabel}
      disabled={session.role === "member"}
      items={data.items.map(itemOf)}
      noun="channels"
      onLater={onSaved}
      onSave={(ids) => save.mutate(ids)}
      pending={save.isPending}
    />
  );
}

export function SlackScopeDialog({
  sourceId,
  open,
  onOpenChange,
  confirmLabel,
}: {
  readonly sourceId: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly confirmLabel: string;
}) {
  return (
    <ScopeDialog
      meta={<SlackMeta sourceId={sourceId} />}
      onOpenChange={onOpenChange}
      open={open}
      title="Choose channels"
    >
      <SlackChooser
        confirmLabel={confirmLabel}
        onSaved={() => onOpenChange(false)}
        sourceId={sourceId}
      />
    </ScopeDialog>
  );
}
