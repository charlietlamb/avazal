import { Button } from "@avazal/ui/components/button";
import { ConnectError } from "@/components/mail/connect-error";
import { useMailActions } from "@/mail/mail-actions";

export function ConnectPrompt() {
  const { connect } = useMailActions();
  return (
    <div className="flex flex-col items-start gap-3 px-3 py-2.5">
      <p className="text-[13px] text-ink-faint leading-[18px]">
        Connect Gmail to see your inbox.
      </p>
      <Button onClick={connect} size="mail-sm" variant="brand">
        Connect Gmail
      </Button>
      <ConnectError />
    </div>
  );
}
