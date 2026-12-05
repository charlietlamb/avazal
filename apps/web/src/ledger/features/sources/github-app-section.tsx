import type { GitHubConnection } from "@/ledger/api/contract/github";
import { Button } from "@/ledger/components/controls/button";
import { SourceTile } from "@/ledger/components/source-icon/source-tile";
import { GitHubInstallation } from "@/ledger/features/sources/github-installation";

export function GitHubAppSection({
  connections,
  canReverify,
  manager,
  message,
  retry,
}: {
  readonly canReverify: boolean;
  readonly connections: readonly GitHubConnection[];
  readonly manager: boolean;
  readonly message: string;
  readonly retry?: () => void;
}) {
  return (
    <section
      aria-labelledby="github-app-title"
      className="mb-4 rounded-lg shadow-[inset_0_0_0_1px_var(--color-border)]"
    >
      <div className="flex items-center gap-2.5 px-4 py-3">
        <SourceTile kind="github" size={32} />
        <div className="min-w-0 grow">
          <h2 className="font-medium text-ink text-sm/5" id="github-app-title">
            GitHub App
          </h2>
          <p className="text-ink-muted text-xs/4">{message}</p>
        </div>
        {retry ? (
          <Button onClick={retry} variant="outline">
            Retry
          </Button>
        ) : null}
      </div>
      {connections.length ? (
        <ul>
          {connections.map((connection) => (
            <GitHubInstallation
              canReverify={canReverify}
              connection={connection}
              key={connection.installationId}
              manager={manager}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
