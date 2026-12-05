import { useMutation } from "@tanstack/react-query";
import { Button } from "@/ledger/components/controls/button";
import { startGitHubMutation } from "@/ledger/queries/github-queries";

export function GitHubReverifyButton({
  installationId,
  label,
}: {
  readonly installationId: string;
  readonly label: string;
}) {
  const verify = useMutation({
    ...startGitHubMutation(),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {verify.isError ? (
        <p className="text-ink-muted text-xs/4" role="alert">
          Couldn’t start verification. Try again.
        </p>
      ) : null}
      <Button
        aria-busy={verify.isPending}
        disabled={verify.isPending || verify.isSuccess}
        onClick={() => verify.mutate(installationId)}
        variant="outline"
      >
        {label}
      </Button>
    </div>
  );
}
