import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Menu } from "@/ledger/components/menu/menu";
import type { Editing } from "@/ledger/features/sources/target-tabs";
import { ORGANIZATION_CHANNELS } from "@/ledger/features/sources/targets-dialog";
import { isGithubUrl } from "@/ledger/lib/safe-url";

export function ConnectionMenuItems({
  source,
  active,
  organization,
  opening,
  onReverify,
  onEdit,
}: {
  readonly source: ConnectionSource;
  readonly active: boolean;
  readonly organization: boolean;
  readonly opening: boolean;
  readonly onReverify: () => void;
  readonly onEdit: (editing: Editing) => void;
}) {
  if (source.kind === "slack") {
    return (
      <>
        {active ? (
          <Menu.Item onClick={() => onEdit("personal")}>
            Edit your channels…
          </Menu.Item>
        ) : null}
        {organization ? (
          <Menu.Item onClick={() => onEdit("organization")}>
            {`${ORGANIZATION_CHANNELS.edit}…`}
          </Menu.Item>
        ) : null}
      </>
    );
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
