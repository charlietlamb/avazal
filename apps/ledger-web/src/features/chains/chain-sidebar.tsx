import type { ReactNode } from "react";
import type { Chain } from "@/api/contract/chain";
import { DetailRow } from "@/components/detail-row/detail-row";
import { mergeGlyph } from "@/components/icon/glyphs/chain-glyphs";
import { Icon } from "@/components/icon/icon";
import { PersonStack } from "@/components/person-avatar/person-stack";
import { SourceIcon } from "@/components/source-icon/source-icon";
import { chainFacts } from "@/features/chains/chain-facts";
import { factStamp } from "@/features/chains/chain-time";

function Property({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <DetailRow className="h-8" label={label} labelClassName="w-24">
      {children}
    </DetailRow>
  );
}

function Value({ children }: { readonly children: ReactNode }) {
  return <div className="text-ink text-label/4.5">{children}</div>;
}

export function ChainSidebar({ chain }: { readonly chain: Chain }) {
  const { pullRequest, commit, started, shipped } = chainFacts(chain);
  return (
    <aside className="flex w-75 shrink-0 flex-col px-6 py-7 shadow-[inset_0.5px_0_0_var(--color-border-subtle)]">
      <Property label="Ticket">
        <div className="flex items-center gap-1.75">
          <SourceIcon kind="linear" size={14} />
          <Value>{chain.key}</Value>
        </div>
      </Property>
      {pullRequest !== undefined && (
        <Property label="Pull request">
          <div className="flex items-center gap-1.75">
            <Icon className="text-icon" glyph={mergeGlyph} size={13} />
            <Value>#{pullRequest}</Value>
          </div>
        </Property>
      )}
      {commit !== undefined && (
        <Property label="Commit">
          <div className="font-mono text-ink text-xs/4">{commit}</div>
        </Property>
      )}
      <Property label="People">
        <PersonStack people={chain.people} />
      </Property>
      {started !== undefined && (
        <Property label="Started">
          <Value>{factStamp(started)}</Value>
        </Property>
      )}
      {shipped !== undefined && (
        <Property label="Shipped">
          <Value>{factStamp(shipped)}</Value>
        </Property>
      )}
    </aside>
  );
}
