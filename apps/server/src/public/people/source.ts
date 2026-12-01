import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { CurrentMember } from "@avazal/schema/principal";
import type { InvalidId, Unsupported } from "@avazal/schema/public/errors";
import type {
  InvalidCursor,
  Page,
  PageRequest,
} from "@avazal/schema/public/page";
import type {
  PublicPerson,
  PublicUserGroup,
} from "@avazal/schema/public/people";
import type { HttpServerResponse } from "@effect/platform";
import type { Effect } from "effect";
import type { InternalApi } from "../internal-api";

export type PeopleQuery = PageRequest & {
  readonly account?: ChatWorkspaceId | undefined;
  readonly conversation?: ConversationId | undefined;
  readonly groups?: boolean | undefined;
  readonly query?: string | undefined;
  readonly source?: "slack" | "contacts" | undefined;
};

type Services = CurrentMember | InternalApi;
type Answer<A, E> = Effect.Effect<
  A | HttpServerResponse.HttpServerResponse,
  E,
  Services
>;

export interface PeopleSource {
  readonly get: (id: string) => Answer<PublicPerson, InvalidId | Unsupported>;
  readonly list: (
    query: PeopleQuery
  ) => Answer<
    Page<PublicPerson | PublicUserGroup>,
    InvalidCursor | Unsupported
  >;
}
