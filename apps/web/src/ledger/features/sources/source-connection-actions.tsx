import type { Source } from "@/ledger/api/contract/source";
import { ReconnectButton } from "@/ledger/features/sources/reconnect-button";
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
    </>
  );
}
