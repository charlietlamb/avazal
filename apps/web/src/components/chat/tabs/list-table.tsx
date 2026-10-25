import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatList, ListCell, ListColumn } from "@avazal/schema/chat-lists";
import { cn } from "@avazal/ui/lib/utils";
import { setSurfacesUi, useSurfacesUi } from "@/chat/surfaces-ui";
import { ListCell as Cell } from "@/components/chat/tabs/list-cell";

const WIDTH: Readonly<Record<ListColumn["kind"], string>> = {
  text: "w-40",
  select: "w-35",
  person: "w-42.5",
  date: "w-27.5",
  number: "w-24",
  checkbox: "w-20",
  comments: "w-27.5",
  other: "w-30",
};

const columnClass = (column: ListColumn) =>
  column.primary ? "min-w-40 flex-1" : cn(WIDTH[column.kind], "shrink-0");

export function ListTable({
  list,
  onSave,
}: {
  readonly list: ChatList;
  readonly onSave: (
    itemId: ExternalId,
    columnId: string,
    cell: ListCell
  ) => void;
}) {
  const { editingCell } = useSurfacesUi();
  return (
    <div className="flex flex-col overflow-hidden rounded-md ring-1 ring-border ring-inset">
      <div className="flex h-8.5 shrink-0 items-center border-border border-b bg-alpha-4">
        {list.columns.map((column) => (
          <span
            className={cn(
              columnClass(column),
              "truncate px-3 font-medium text-ink-muted text-xs"
            )}
            key={column.id}
          >
            {column.name}
          </span>
        ))}
      </div>
      {list.items.map((item) => (
        <div
          className="flex h-9.5 shrink-0 items-center border-border-subtle border-b last:border-b-0"
          key={item.id}
        >
          {list.columns.map((column) => (
            <span
              className={cn(columnClass(column), "flex h-full min-w-0")}
              key={column.id}
            >
              <Cell
                cell={item.cells[column.id]}
                column={column}
                editing={
                  editingCell?.itemId === item.id &&
                  editingCell.columnId === column.id
                }
                link={list.link}
                onEdit={() =>
                  setSurfacesUi({
                    editingCell: { itemId: item.id, columnId: column.id },
                  })
                }
                onEditEnd={() => setSurfacesUi({ editingCell: null })}
                onSave={(cell) => onSave(item.id, column.id, cell)}
              />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
