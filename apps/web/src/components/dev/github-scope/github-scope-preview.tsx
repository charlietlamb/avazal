import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { GitHubConnection } from "@/ledger/api/contract/github";
import { Button } from "@/ledger/components/controls/button";
import { GitHubScopeDialog } from "@/ledger/features/sources/github-scope-dialog";
import { githubReposOptions } from "@/ledger/queries/github-queries";

const CONNECTION: GitHubConnection = {
  installationId: "1",
  account: "charlietlamb",
  manageUrl: "https://github.com/settings/installations/1",
  repositories: 3,
  status: "live",
};

const REPOS = [
  { id: "1", name: "avazal", selected: true, pushedAt: "2026-12-05T10:00:00Z" },
  { id: "2", name: "infra", selected: true, pushedAt: "2026-12-04T10:00:00Z" },
  { id: "3", name: "docs", selected: true },
  { id: "4", name: "design-tokens", selected: false },
  { id: "5", name: "marketing-site", selected: false },
  { id: "6", name: "mobile", selected: false },
  { id: "7", name: "scratch", selected: false },
];

export function GitHubScopePreview() {
  const client = useQueryClient();
  const [open, setOpen] = useState(true);
  client.setQueryData(
    githubReposOptions("1").queryKey,
    (current) => current ?? { items: REPOS, scope: DEFAULT_GITHUB_SCOPE }
  );
  return (
    <div className="flex h-screen items-center justify-center bg-panel">
      <Button onClick={() => setOpen(true)} variant="outline">
        Open
      </Button>
      <GitHubScopeDialog
        confirmLabel="Start recording"
        connection={CONNECTION}
        manager
        onOpenChange={setOpen}
        open={open}
      />
    </div>
  );
}
