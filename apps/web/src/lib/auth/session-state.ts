import { NoOrganization } from "@avazal/schema/errors";
import { Option, Schema } from "effect";

type SessionState = "signedIn" | "signedOut" | "unreachable" | "noOrganization";

export interface SessionResult {
  readonly session: SessionState;
  readonly userId?: string;
}

const SessionBody = Schema.Struct({
  user: Schema.Struct({ id: Schema.String }),
});
const decodeSessionBody = Schema.decodeUnknownOption(SessionBody);
const decodeNoOrganization = Schema.decodeUnknownOption(NoOrganization);

const NOT_JSON = Symbol("not json");

const bodyOf = (response: Response): Promise<unknown> =>
  response.json().catch(() => NOT_JSON);

export const state = (session: SessionState): SessionResult => ({ session });

const workspaceSession = async (
  response: Response | null,
  userId: string
): Promise<SessionResult> => {
  if (response?.status === 401) {
    return state("signedOut");
  }
  const missing =
    response?.status === 403 &&
    Option.isSome(decodeNoOrganization(await bodyOf(response)));
  return { session: missing ? "noOrganization" : "signedIn", userId };
};

export const sessionOf = async (
  response: Response | null,
  checkWorkspace: () => Promise<Response | null>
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
    : workspaceSession(await checkWorkspace(), session.value.user.id);
};
