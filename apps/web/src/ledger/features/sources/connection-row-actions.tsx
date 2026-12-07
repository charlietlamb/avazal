import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { Menu } from "@/ledger/components/menu/menu";
import { ConnectionActionsMenu } from "@/ledger/features/sources/connection-actions-menu";
import {
  ROW_ACTION,
  ROW_MENU,
} from "@/ledger/features/sources/source-row-slots";
import { useConnectionActions } from "@/ledger/features/sources/use-connection-actions";

export function ConnectionRowActions({
  source,
}: {
  readonly source: ConnectionSource;
}) {
  const actions = useConnectionActions(source);
  if (!actions.connectable) {
    return null;
  }
  const { personal, forOrganization } = actions;
  return (
    <>
      {personal ? (
        <Button
          aria-label={personal.label}
          className={ROW_ACTION}
          disabled={actions.opening}
          onClick={personal.run}
          variant="outline"
        >
          <span className="truncate">{personal.short}</span>
        </Button>
      ) : null}
      {actions.managed || forOrganization ? (
        <div className={ROW_MENU}>
          <ConnectionActionsMenu actions={actions} source={source}>
            {forOrganization ? (
              <Menu.Item
                disabled={actions.opening}
                onClick={forOrganization.run}
              >
                {forOrganization.label}
              </Menu.Item>
            ) : null}
          </ConnectionActionsMenu>
        </div>
      ) : null}
    </>
  );
}
