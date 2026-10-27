import type { ExternalId } from "@avazal/schema/chat-ids";
import type { ChatList, ListCell, ListColumn } from "@avazal/schema/chat-lists";
import { type DataColumn, DataTable } from "@avazal/ui/components/data-table";
import { setSurfacesUi, useSurfacesUi } from "@/chat/surfaces-ui";
import { ListCell as Cell } from "@/components/chat/tabs/list-cell";

type Item = ChatList["items"][number];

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
  const columns = list.columns.map(
    (column): DataColumn<Item> => ({
      id: column.id,
      header: column.name,
      className: column.primary ? "min-w-40 flex-1" : WIDTH[column.kind],
      cell: (item) => (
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
      ),
    })
  );
  return (
    <DataTable
      columns={columns}
      label={list.title}
      rowKey={(item) => item.id}
      rows={list.items}
      variant="sheet"
    />
  );
}
