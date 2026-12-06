import type { Source } from "@/ledger/api/contract/source";
import { ReconnectButton } from "@/ledger/features/sources/reconnect-button";
import { SlackConnectionMenu } from "@/ledger/features/sources/slack-connection-menu";
import { isRemovable, SourceMenu } from "@/ledger/features/sources/source-menu";

export function SourceConnectionActions({
  source,
}: {
  readonly source: Source;
}) {
  return (
    <>
      {source.status === "disconnected" ? (
        <ReconnectButton sourceId={source.id} />
      ) : null}
      {isRemovable(source) ? <SourceMenu source={source} /> : null}
      {source.kind === "slack" ? <SlackConnectionMenu source={source} /> : null}
    </>
  );
}
