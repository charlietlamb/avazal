import { Button } from "@avazal/ui/components/button";
import { useMailActions } from "@/mail/mail-actions";

export function ConnectPrompt() {
  const { connect } = useMailActions();
  return (
    <div className="flex flex-col items-start gap-3 px-3 py-2.5">
      <p className="text-ink-faint text-label leading-4.5">
        Connect Gmail to see your inbox.
      </p>
      <Button onClick={connect} size="mail-sm" variant="brand">
        Connect Gmail
      </Button>
    </div>
  );
}
