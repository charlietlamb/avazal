import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useShare } from "@/access/share-context";
import { granteeLabel } from "@/access/share-recipients";
import { ApiError } from "@/lib/network/api";

const REASON: Readonly<Record<number, string>> = {
  400: "They can't be given access to this.",
  403: "You can no longer share this.",
  404: "It was deleted or you lost access to it.",
  409: "It's shared with as many people as it can be. Remove someone first.",
  429: "Too many changes at once. Wait a moment and try again.",
};

const reasonOf = (error: Error, fallback: string) =>
  (error instanceof ApiError ? REASON[error.status] : undefined) ?? fallback;

export function ShareFailure() {
  const { meta, state } = useShare();
  if (meta.share.error !== null) {
    const to =
      state.recipient === null
        ? "them"
        : granteeLabel(state.recipient.to, state.recipient.name);
    return (
      <DialogFrame.Failure
        reason={reasonOf(
          meta.share.error,
          "Slack didn't answer. Share tries again and never posts the card twice."
        )}
        title={`Couldn't share with ${to}`}
      />
    );
  }
  if (meta.change.error !== null) {
    return (
      <DialogFrame.Failure
        reason={reasonOf(meta.change.error, "Try the change again.")}
        title="Couldn't change access"
      />
    );
  }
  return null;
}
