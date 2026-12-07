import { pillClass } from "@avazal/ui/lib/pill";
import { useQuery } from "@tanstack/react-query";
import { GitHubManageLink } from "@/ledger/features/sources/github-manage-link";
import { sourceOptions } from "@/ledger/queries/source-queries";

export function ManageOnGitHub({ sourceId }: { readonly sourceId: string }) {
  const { data: href } = useQuery({
    ...sourceOptions(sourceId),
    select: (source) =>
      source.kind === "github" && source.github.via === "app"
        ? source.github.manageUrl
        : undefined,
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
