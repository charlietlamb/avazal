import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Menu } from "@/ledger/components/menu/menu";
import { isGithubUrl } from "@/ledger/lib/safe-url";

export function ConnectionMenuItems({
  source,
  active,
  opening,
  onReverify,
  onEdit,
}: {
  readonly source: ConnectionSource;
  readonly active: boolean;
  readonly opening: boolean;
  readonly onReverify: () => void;
  readonly onEdit: () => void;
}) {
  if (source.kind === "slack") {
    return active ? (
      <Menu.Item onClick={onEdit}>Edit channels…</Menu.Item>
    ) : null;
  }
  if (source.kind !== "github") {
    return null;
  }
  return (
    <>
      {isGithubUrl(source.github.manageUrl) ? (
        <Menu.Item
          render={
            <a href={source.github.manageUrl} rel="noreferrer" target="_blank">
              Manage on GitHub
            </a>
          }
        />
      ) : null}
      {active ? (
        <Menu.Item disabled={opening} onClick={onReverify}>
          Re-verify access
        </Menu.Item>
      ) : null}
    </>
  );
}
