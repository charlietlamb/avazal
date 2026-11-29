import type {
  Trigger,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import {
  type DataBlock,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { CalendarBlankIcon, UserIcon } from "@phosphor-icons/react";
import { useNow } from "@/agents/use-now";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { GroupHeader } from "@/components/tasks/table/group-header";
import { ColumnHead } from "@/components/triggers/table/column-head";
import {
  agentColumn,
  DIM,
  LANE,
  nameColumn,
  whenColumn,
} from "@/components/triggers/table/trigger-columns";
import { TriggerNameCell } from "@/components/triggers/table/trigger-name-cell";
import { TriggerOnCell } from "@/components/triggers/table/trigger-on-cell";
import { TriggerReconnect } from "@/components/triggers/table/trigger-reconnect";
import { TriggerRowMenu } from "@/components/triggers/table/trigger-row-menu";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { firstName } from "@/mail/compose/recipients/addresses";
import { lastRunLabel, pauseOf, SCOPE_LABEL } from "@/triggers/trigger-list";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggersTable({
  collapsed,
  empty,
  fields,
  groups,
  meta,
  onRemove,
  onToggleGroup,
}: {
  readonly collapsed: readonly string[];
  readonly empty: { readonly description?: string; readonly title: string };
  readonly fields: ReadonlyMap<string, FilterField>;
  readonly groups: readonly {
    readonly rows: readonly Trigger[];
    readonly scope: TriggerScope;
  }[];
  readonly meta: TriggerMeta;
  readonly onRemove: (trigger: Trigger) => void;
  readonly onToggleGroup: (scope: TriggerScope) => void;
}) {
  const now = useNow();
  const blocks = groups.map(
    ({ rows, scope }): DataBlock<Trigger> => ({
      _tag: "Group",
      key: scope,
      header: (
        <GroupHeader
          count={rows.length}
          label={SCOPE_LABEL[scope]}
          onToggle={() => onToggleGroup(scope)}
          open={!collapsed.includes(scope)}
          quiet={false}
        />
      ),
      rows: collapsed.includes(scope) ? [] : rows,
    })
  );
  const body: DataBlock<Trigger>[] =
    blocks.length === 0
      ? [
          {
            _tag: "Full",
            key: "empty",
            content: (
              <TableMessage
                description={empty.description}
                title={empty.title}
              />
            ),
          },
        ]
      : blocks;
  return (
    <DataTable<Trigger>
      actions={(trigger) =>
        meta.canEdit(trigger) ? (
          <TriggerRowMenu
            onRemove={() => onRemove(trigger)}
            trigger={trigger}
          />
        ) : null
      }
      actionsClassName="w-10 justify-center [&>span]:justify-center"
      body={body}
      className="min-h-0 overflow-y-auto [scrollbar-width:none]"
      columns={[
        nameColumn((trigger) => (
          <TriggerNameCell
            editable={meta.canEdit(trigger)}
            trailing={
              meta.canEdit(trigger) &&
              pauseOf(trigger)?.reason === "key_broken" ? (
                <TriggerReconnect meta={meta} trigger={trigger} />
              ) : null
            }
            trigger={trigger}
          />
        )),
        whenColumn(fields, (trigger) => trigger.when),
        agentColumn((trigger) => meta.harnessOf(trigger.agent)),
        {
          id: "owner",
          width: 120,
          header: <ColumnHead icon={UserIcon} label="Owner" />,
          cell: (trigger) => {
            const owner = meta.ownerOf(trigger.ownerId);
            const name = owner?.name || owner?.email || "Someone";
            return (
              <span className={`${LANE} gap-2 ${DIM}`}>
                <ContactAvatar
                  className="rounded-tile"
                  email={owner?.email ?? trigger.ownerId}
                  image={owner?.image}
                  name={name}
                  size={18}
                />
                <span className="truncate text-ink-body text-label leading-4.5">
                  {firstName(name)}
                </span>
              </span>
            );
          },
        },
        {
          id: "last-run",
          width: 120,
          header: <ColumnHead icon={CalendarBlankIcon} label="Last run" />,
          cell: (trigger) => (
            <span
              className={`${LANE} text-ink-faint text-label leading-4.5 ${DIM}`}
            >
              <span className="truncate">{lastRunLabel(trigger, now)}</span>
            </span>
          ),
        },
        {
          id: "on",
          width: 64,
          header: <ColumnHead label="On" />,
          cell: (trigger) => (
            <span className={LANE}>
              {pauseOf(trigger) === null ? (
                <TriggerOnCell
                  editable={meta.canEdit(trigger)}
                  trigger={trigger}
                />
              ) : (
                <span className="font-medium text-ink-muted text-xs leading-4">
                  Paused
                </span>
              )}
            </span>
          ),
        },
      ]}
      frameClassName="shrink min-h-0"
      frameDesign="triggers-table"
      label="Triggers"
      rowKey={(trigger) => trigger.id}
      rowProps={(trigger) => ({
        "data-design": "trigger-row",
        "data-paused": pauseOf(trigger)?.reason,
        "data-off": trigger.enabled ? undefined : "",
      })}
      variant="contained"
    />
  );
}
