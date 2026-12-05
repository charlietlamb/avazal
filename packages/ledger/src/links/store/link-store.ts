import { Context, type Effect } from "effect";
import type {
  BatchTooLarge,
  EventNotFound,
  StoreUnavailable,
} from "../../schema/errors";
import type { IdentityAssertion } from "../../schema/identity";
import type { EventId, OrganizationId } from "../../schema/ids";
import type {
  EvidenceQuote,
  LinkAssertion,
  LinkRef,
  LinkWritten,
  LogWritten,
} from "../../schema/link";
import type { EventLink } from "../../schema/links-list";
import type { PeopleQuery, PeopleResult } from "../../schema/people-find";
import type {
  IdentityJoin,
  IdentityQuery,
  PeopleMerge,
} from "../../schema/people-list";
import type { Viewer } from "../../store/viewer";

export const MAX_LINK_BATCH = 500;

export class LinkStore extends Context.Tag("@avazal/ledger/LinkStore")<
  LinkStore,
  {
    readonly assert: (
      orgId: OrganizationId,
      assertions: readonly LinkAssertion[]
    ) => Effect.Effect<
      readonly LinkWritten[],
      BatchTooLarge | StoreUnavailable
    >;
    readonly identify: (
      orgId: OrganizationId,
      assertions: readonly IdentityAssertion[]
    ) => Effect.Effect<readonly LogWritten[], StoreUnavailable>;
    readonly merge: (
      orgId: OrganizationId,
      pair: PeopleMerge,
      decision: Pick<IdentityAssertion, "method" | "decidedBy">
    ) => Effect.Effect<number, StoreUnavailable>;
    readonly evidence: (
      link: LinkRef
    ) => Effect.Effect<readonly EvidenceQuote[], StoreUnavailable, Viewer>;
    readonly eventLinks: (
      event: EventId
    ) => Effect.Effect<
      readonly EventLink[],
      StoreUnavailable | EventNotFound,
      Viewer
    >;
    readonly identities: (
      query: IdentityQuery
    ) => Effect.Effect<readonly IdentityJoin[], StoreUnavailable, Viewer>;
    readonly people: (
      query: PeopleQuery
    ) => Effect.Effect<PeopleResult, StoreUnavailable, Viewer>;
  }
>() {}
