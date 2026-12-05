import { Link } from "@tanstack/react-router";
import type { Source } from "@/ledger/api/contract/source";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Panel } from "@/ledger/components/panel/panel";

import {
  canRetireGithubWebhook,
  RetireGitHubWebhook,
} from "@/ledger/features/sources/retire-github-webhook";

export function SourceDetailHeader({ source }: { readonly source: Source }) {
  return (
    <Panel.Header>
      <Link className="text-ink-muted text-sm/5 outline-none" to="/sources">
        Sources
      </Link>
      <Icon className="text-ink-subtle" glyph={chevronRightGlyph} size={12} />
      <Panel.Title className="min-w-0 truncate">{source.name}</Panel.Title>
      {canRetireGithubWebhook(source) ? (
        <div className="ml-auto shrink-0">
          <RetireGitHubWebhook source={source} />
        </div>
      ) : null}
    </Panel.Header>
  );
}
