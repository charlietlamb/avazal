import { Effect } from "effect";
import { Viewer } from "../../store/viewer";
import { Caller } from "../caller";

export const asViewer = <A, E, R>(read: Effect.Effect<A, E, R>) =>
  Effect.provideServiceEffect(
    read,
    Viewer,
    Effect.map(
      Caller,
      ({ orgId, principal, person, credential, sessionId }) => ({
        orgId,
        principal,
        person,
        ...(credential === "session" && sessionId !== undefined
          ? { sessionId }
          : {}),
      })
    )
  );
