import { DataTable } from "@avazal/ui/components/tables/data-table";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { GroupHeader } from "@/components/tasks/table/group-header";
import {
  agentColumn,
  nameColumn,
  whenColumn,
} from "@/components/triggers/table/trigger-columns";
import { TriggerNameCell } from "@/components/triggers/table/trigger-name-cell";
import {
  TRIGGER_TEMPLATES,
  type TriggerTemplate,
} from "@/triggers/trigger-draft";

export function TriggerTemplatesTable({
  fields,
}: {
  readonly fields: ReadonlyMap<string, FilterField>;
}) {
  const [open, setOpen] = useState(true);
  return (
    <DataTable<TriggerTemplate>
      actions={(template) => (
        <Link
          className={buttonVariants({
            variant: "hairline",
            size: "compact-sm",
          })}
          search={{ template: template.id }}
          to="/settings/triggers/new"
        >
          Use
        </Link>
      )}
      actionsClassName="w-16 justify-center [&>span]:justify-center"
      actionsReveal="always"
      body={[
        {
          _tag: "Group",
          key: "templates",
          header: (
            <GroupHeader
              count={TRIGGER_TEMPLATES.length}
              label="Start from a template"
              onToggle={() => setOpen(!open)}
              open={open}
              quiet={false}
            />
          ),
          rows: open ? TRIGGER_TEMPLATES : [],
        },
      ]}
      columns={[
        nameColumn((template) => (
          <TriggerNameCell editable={false} trigger={template} />
        )),
        whenColumn(fields, (template) => template.when),
        agentColumn((template) => template.harness),
      ]}
      frameDesign="triggers-templates"
      label="Trigger templates"
      rowKey={(template) => template.id}
      variant="contained"
    />
  );
}
