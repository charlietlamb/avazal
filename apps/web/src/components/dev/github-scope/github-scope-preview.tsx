import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { GithubAppSource, Target } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { GitHubScopeDialog } from "@/ledger/features/sources/github-scope-dialog";
import { sourceOptions } from "@/ledger/queries/source-queries";
import { targetsOptions } from "@/ledger/queries/target-queries";

const SOURCE: GithubAppSource = {
  id: "src_preview",
  kind: "github",
  name: "charlietlamb",
  status: "live",
  enabled: true,
  owner: { id: "per_preview", name: "Charlie" },
  visibility: "workspace",
  createdAt: "2026-12-01T10:00:00Z",
  github: {
    via: "app",
    installationId: "1",
    account: "charlietlamb",
    manageUrl: "https://github.com/settings/installations/1",
    repositories: 3,
    scope: DEFAULT_GITHUB_SCOPE,
  },
};

const REPOS: Target[] = [
  { id: "1", name: "avazal", recorded: true, pushedAt: "2026-12-05T10:00:00Z" },
  { id: "2", name: "infra", recorded: true, pushedAt: "2026-12-04T10:00:00Z" },
  { id: "3", name: "docs", recorded: true },
  { id: "4", name: "design-tokens", recorded: false },
  { id: "5", name: "marketing-site", recorded: false },
  { id: "6", name: "mobile", recorded: false },
  { id: "7", name: "scratch", recorded: false },
];

export function GitHubScopePreview() {
  const client = useQueryClient();
  const [open, setOpen] = useState(true);
  client.setQueryData(
    sourceOptions(SOURCE.id).queryKey,
    (current) => current ?? SOURCE
  );
  client.setQueryData(
    targetsOptions(SOURCE.id).queryKey,
    (current) => current ?? REPOS
  );
  return (
    <div className="flex h-screen items-center justify-center bg-panel">
      <Button onClick={() => setOpen(true)} variant="outline">
        Open
      </Button>
      <GitHubScopeDialog
        confirmLabel="Start recording"
        onOpenChange={setOpen}
        open={open}
        source={SOURCE}
      />
    </div>
  );
}
