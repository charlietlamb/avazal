import { useMutation } from "@tanstack/react-query";
import { Button } from "@/ledger/components/controls/button";
import { githubGlyph } from "@/ledger/components/icon/glyphs/source-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { startGitHubMutation } from "@/ledger/queries/github-queries";

export function GitHubConnectButton({
  blocked,
  installationId,
  label = installationId ? "Verify repository access" : "Connect GitHub",
}: {
  readonly blocked?: boolean;
  readonly installationId?: string;
  readonly label?: string;
}) {
  const connect = useMutation({
    ...startGitHubMutation(),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {connect.isError && !blocked ? (
        <p className="text-ink-muted text-xs/4" role="alert">
          {installationId
            ? "Couldn’t start verification. Try again."
            : "Couldn’t start GitHub setup. Try again."}
        </p>
      ) : null}
      <Button
        aria-busy={connect.isPending}
        disabled={blocked || connect.isPending || connect.isSuccess}
        onClick={() => connect.mutate(installationId)}
        variant={installationId ? "outline" : "primary"}
      >
        {installationId ? null : (
          <Icon
            className="[&_path]:fill-current"
            glyph={githubGlyph}
            size={14}
          />
        )}
        {label}
      </Button>
    </div>
  );
}
