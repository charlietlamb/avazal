import { Fragment } from "react";
import type { SourceKind } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";

const iconSize = (kind: SourceKind) => (kind === "vercel" ? 11 : 12);

export function ChainRowSources({
  sources,
}: {
  readonly sources: readonly SourceKind[];
}) {
  return (
    <div className="flex min-w-0 grow basis-0 items-center gap-1.5 overflow-clip max-lg:hidden">
      {sources.map((kind, index) => (
        <Fragment key={kind}>
          {index > 0 && <div className="h-px w-3 shrink-0 bg-line-strong" />}
          <SourceIcon
            className="rounded-[3px]"
            kind={kind}
            size={iconSize(kind)}
          />
        </Fragment>
      ))}
    </div>
  );
}
