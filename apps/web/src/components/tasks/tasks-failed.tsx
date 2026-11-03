import { Notice } from "@avazal/ui/components/notice";
import { rejectionReason } from "@/chat/surface-errors";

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
    <div className="flex min-h-0 flex-1 items-center justify-center p-6">
      <Notice variant="failure">
        <Notice.Icon />
        <Notice.Body>
          <Notice.Title>{`Couldn't load ${label}`}</Notice.Title>
          <Notice.Text>
            {rejectionReason(error) ??
              "Slack didn't answer in time. Your other tabs still work."}
          </Notice.Text>
        </Notice.Body>
        <Notice.Action onClick={onRetry}>Try again</Notice.Action>
      </Notice>
    </div>
  );
}
