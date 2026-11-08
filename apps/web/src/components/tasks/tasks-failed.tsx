import { rejectionReason } from "@/chat/surfaces/surface-errors";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { TableAction } from "@/components/tasks/table/table-action";
import { TableFrame } from "@/components/tasks/table/table-frame";

export function TasksFailed({
  error,
  label,
  onRetry,
}: {
  readonly error: unknown;
  readonly label: string;
  readonly onRetry: () => void;
}) {
  return (
    <TableFrame>
      <TableMessage
        action={<TableAction label="Try again" onClick={onRetry} />}
        description={
          rejectionReason(error) ??
          "Slack didn't answer in time. Your other tabs still work."
        }
        title={`Couldn't load ${label}`}
      />
    </TableFrame>
  );
}
