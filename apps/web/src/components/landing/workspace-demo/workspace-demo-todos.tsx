import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import {
  type DataBlock,
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import {
  type TodoStatus,
  TodoStatusIcon,
} from "@avazal/ui/components/todo-status/todo-status-icon";
import { cn } from "@avazal/ui/lib/utils";
import { ListChecksIcon } from "@phosphor-icons/react";
import {
  type DemoPerson,
  dan,
  ines,
  sarah,
  YOU,
} from "@/components/landing/demo/demo-people";
import { GroupHeader } from "@/components/tasks/table/group-header";
import { ContactAvatar } from "@/contacts/contact-avatar";

interface Todo {
  readonly assignee: DemoPerson;
  readonly due: string;
  readonly status: TodoStatus;
  readonly title: string;
}

const COLUMNS: readonly DataColumn<Todo>[] = [
  {
    id: "title",
    header: "Name",
    cell: ({ status, title }) => (
      <span
        className={cn(
          "flex min-w-0 items-center gap-2.5 pl-3 text-label",
          status === "done" ? "text-ink-muted" : "text-ink"
        )}
      >
        <TodoStatusIcon status={status} />
        <span className="truncate">{title}</span>
      </span>
    ),
  },
  {
    id: "assignee",
    header: "Assignee",
    className: "hidden w-26 px-3 @sm:flex",
    cell: ({ assignee }) => (
      <>
        <ContactAvatar
          email={assignee.id}
          image={assignee.image}
          name={assignee.name}
          size={16}
        />
        <span className="truncate text-ink-secondary text-label">
          {assignee.name}
        </span>
      </>
    ),
  },
  {
    id: "due",
    header: "Due",
    className: "w-17 px-3",
    cell: ({ due }) => <span className="text-ink-muted text-label">{due}</span>,
  },
];

const GROUPS: readonly { label: string; rows: readonly Todo[] }[] = [
  {
    label: "Open",
    rows: [
      {
        assignee: sarah,
        due: "Jan 12",
        status: "doing",
        title: "Review the final copy",
      },
      {
        assignee: YOU,
        due: "Jan 12",
        status: "doing",
        title: "Send the preview",
      },
      {
        assignee: dan,
        due: "Jan 13",
        status: "todo",
        title: "Publish the field guide",
      },
    ],
  },
  {
    label: "Done",
    rows: [
      {
        assignee: ines,
        due: "Jan 12",
        status: "done",
        title: "Choose the cover photo",
      },
      {
        assignee: dan,
        due: "Jan 12",
        status: "done",
        title: "Check the mobile crop",
      },
    ],
  },
];

const BODY: readonly DataBlock<Todo>[] = GROUPS.map(({ label, rows }) => ({
  _tag: "Group",
  key: label,
  header: (
    <GroupHeader
      count={rows.length}
      label={label}
      onToggle={() => undefined}
      open
      quiet={false}
    />
  ),
  rows,
}));

export function WorkspaceDemoTodos() {
  return (
    <>
      <HeaderBar className="border-border-subtle" size="pane">
        <ListChecksIcon aria-hidden className="size-4 shrink-0 text-icon" />
        <HeaderBar.Title>Field guide to-dos</HeaderBar.Title>
      </HeaderBar>
      <div className="@container flex min-h-0 flex-1 flex-col px-3 py-4 sm:px-6">
        <DataTable
          body={BODY}
          className="min-h-0 overflow-y-auto [&_th:first-child]:pl-3"
          columns={COLUMNS}
          label="Field guide to-dos"
          rowKey={(todo) => todo.title}
          variant="contained"
        />
      </div>
    </>
  );
}
