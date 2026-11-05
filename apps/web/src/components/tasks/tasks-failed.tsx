import { rejectionReason } from "@/chat/surface-errors";
import { AlertGlyph } from "@/components/tasks/sheet-icons";
import { TasksEmpty } from "@/components/tasks/tasks-empty";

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
    <TasksEmpty
      action="Try again"
      description={
        rejectionReason(error) ??
        "Slack didn't answer in time. Your other tabs still work."
      }
      icon={<AlertGlyph />}
      onAction={onRetry}
      title={`Couldn't load ${label}`}
    />
  );
}
