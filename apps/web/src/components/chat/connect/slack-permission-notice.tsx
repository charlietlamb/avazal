import { Button } from "@avazal/ui/components/buttons/button";
import { startChatConnect } from "@/errors/show-error-toast";

export function SlackPermissionNotice({
  purpose,
}: {
  readonly purpose: string;
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-ink-subtle text-xs">
        Reconnect Slack with permission to {purpose}.
      </p>
      <Button
        onClick={() => startChatConnect("slack")}
        size="mail"
        type="button"
        variant="line"
      >
        Reconnect Slack
      </Button>
    </div>
  );
}
