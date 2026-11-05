import { rejectionReason } from "@/chat/surface-errors";
import { TableMessage } from "@/components/tasks/table-message";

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
    <div
      className="relative inset-ring inset-ring-border overflow-clip rounded-lg"
      data-design="todo-scroll"
    >
      <TableMessage
        action={{ label: "Try again", run: onRetry }}
        description={
          rejectionReason(error) ??
          "Slack didn't answer in time. Your other tabs still work."
        }
        title={`Couldn't load ${label}`}
      />
    </div>
  );
}
