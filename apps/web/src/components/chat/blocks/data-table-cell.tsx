import type { DataCell } from "@/chat/app-content/app-content";
import { ControlView } from "../controls/control-view";
import { RichTextView } from "../rich-text";
export function DataTableCell({
  cell,
  id,
}: {
  readonly cell: DataCell;
  readonly id: string;
}) {
  return cell.control ? (
    <ControlView control={cell.control} id={id} />
  ) : (
    <RichTextView className="text-label leading-5" content={cell.text} />
  );
}
