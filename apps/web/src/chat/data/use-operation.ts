import type {
  ChatOperation,
  OperationAvailability,
} from "@avazal/schema/chat/operations/operations";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const UNSUPPORTED: OperationAvailability = { _tag: "Unsupported" };
const BROWSER: OperationAvailability = {
  _tag: "Available",
  transport: "browser",
};

/* The server decides scopes, role and plan; only the desktop app knows whether a Slack session is signed in. */
export function useOperation(operation: ChatOperation): OperationAvailability {
  const { operations } = useChatDirectory();
  const session = useSlackSession();
  const availability = operations?.[operation] ?? UNSUPPORTED;
  return availability._tag === "SessionRequired" && session !== null
    ? BROWSER
    : availability;
}

export const forbiddenReason = (availability: OperationAvailability) =>
  availability._tag === "Forbidden" ? availability.reason : null;
