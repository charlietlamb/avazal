import { pillClass } from "@avazal/ui/lib/pill";
import { useQuery } from "@tanstack/react-query";
import { GitHubManageLink } from "@/ledger/features/sources/github-manage-link";
import { githubStatusOptions } from "@/ledger/queries/github-queries";

export function ManageOnGitHub({
  installationId,
}: {
  readonly installationId: string;
}) {
  const { data: href } = useQuery({
    ...githubStatusOptions(),
    select: ({ connections }) =>
      connections.find(
        (connection) => connection.installationId === installationId
      )?.manageUrl,
  });
  return href === undefined ? null : (
    <GitHubManageLink
      className={pillClass({ variant: "action" })}
      href={href}
      iconSize={10}
    >
      Manage on GitHub
    </GitHubManageLink>
  );
}
