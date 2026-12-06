import { AskId } from "../schema/ids";
import { hashedId } from "../store/event-version";

export const askIdOf = (orgId: string, root: string, addressee: string) =>
  AskId.make(hashedId("ask", orgId, root, addressee));
