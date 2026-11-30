import { AccessPending, NoOrganization } from "@avazal/schema/errors";
import { Option, Schema } from "effect";

type SessionState = "signedIn" | "signedOut" | "unreachable" | "waitlisted";

export interface SessionResult {
  readonly session: SessionState;
  readonly userId?: string;
}

const SessionBody = Schema.Struct({
  user: Schema.Struct({ id: Schema.String }),
});
const decodeSessionBody = Schema.decodeUnknownOption(SessionBody);
const decodeAwaitingAccess = Schema.decodeUnknownOption(
  Schema.Union(AccessPending, NoOrganization)
);

const NOT_JSON = Symbol("not json");

const bodyOf = (response: Response): Promise<unknown> =>
  response.json().catch(() => NOT_JSON);

export const state = (session: SessionState): SessionResult => ({ session });

const accessOf = async (response: Response | null, userId: string) =>
  response?.status === 403 &&
  Option.isSome(decodeAwaitingAccess(await bodyOf(response)))
    ? state("waitlisted")
    : { session: "signedIn" as const, userId };

export const sessionOf = async (
  response: Response | null,
  checkAccess: () => Promise<Response | null>
): Promise<SessionResult> => {
  if (response?.status === 401) {
    return state("signedOut");
  }
  if (!response?.ok) {
    return state("unreachable");
  }
  const body = await bodyOf(response);
  if (body === NOT_JSON) {
    return state("unreachable");
  }
  const session = decodeSessionBody(body);
  return Option.isNone(session)
    ? state("signedOut")
    : accessOf(await checkAccess(), session.value.user.id);
};
