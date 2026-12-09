import { AskId } from "../schema/ids";
import { hashedId } from "../store/event-version";

export const askIdOf = (
  orgId: string,
  root: string,
  addressee: string,
  lane?: string
) =>
  AskId.make(
    lane === undefined
      ? hashedId("ask", orgId, root, addressee)
      : hashedId("ask", orgId, root, addressee, lane)
  );
