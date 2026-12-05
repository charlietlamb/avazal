import type { Chain } from "@/ledger/api/contract/chain";
import { mergeGlyph } from "@/ledger/components/icon/glyphs/chain-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { MonoText } from "@/ledger/components/mono-text/mono-text";
import { Panel } from "@/ledger/components/panel/panel";
import { PersonStack } from "@/ledger/components/person-avatar/person-stack";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { chainFacts } from "@/ledger/features/chains/chain-facts";
import { ChainProperty } from "@/ledger/features/chains/chain-property";
import { ChainPropertyValue } from "@/ledger/features/chains/chain-property-value";
import { factStamp } from "@/ledger/features/chains/chain-time";

export function ChainSidebar({ chain }: { readonly chain: Chain }) {
  const { pullRequest, commit, started, shipped } = chainFacts(chain);
  return (
    <Panel.Aside>
      <ChainProperty label="Ticket">
        <div className="flex items-center gap-1.75">
          <SourceIcon kind="linear" size={14} />
          <ChainPropertyValue>{chain.key}</ChainPropertyValue>
        </div>
      </ChainProperty>
      {pullRequest !== undefined && (
        <ChainProperty label="Pull request">
          <div className="flex items-center gap-1.75">
            <Icon className="text-icon" glyph={mergeGlyph} size={13} />
            <ChainPropertyValue>#{pullRequest}</ChainPropertyValue>
          </div>
        </ChainProperty>
      )}
      {commit !== undefined && (
        <ChainProperty label="Commit">
          <MonoText>{commit}</MonoText>
        </ChainProperty>
      )}
      <ChainProperty label="People">
        <PersonStack people={chain.people} />
      </ChainProperty>
      {started !== undefined && (
        <ChainProperty label="Started">
          <ChainPropertyValue>{factStamp(started)}</ChainPropertyValue>
        </ChainProperty>
      )}
      {shipped !== undefined && (
        <ChainProperty label="Shipped">
          <ChainPropertyValue>{factStamp(shipped)}</ChainPropertyValue>
        </ChainProperty>
      )}
    </Panel.Aside>
  );
}
