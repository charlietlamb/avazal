import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import type { IdentityAssertion } from "../../schema/identity";
import type { OrganizationId } from "../../schema/ids";
import type {
  EvidenceQuote,
  LinkAssertion,
  LinkRef,
  LinkWritten,
  LogWritten,
} from "../../schema/link";
import type { PeopleQuery, PeopleResult } from "../../schema/people-find";
import type { Viewer } from "../../store/viewer";

export class LinkStore extends Context.Tag("@avazal/ledger/LinkStore")<
  LinkStore,
  {
    readonly assert: (
      orgId: OrganizationId,
      assertions: readonly LinkAssertion[]
    ) => Effect.Effect<readonly LinkWritten[], StoreUnavailable>;
    readonly identify: (
      orgId: OrganizationId,
      assertions: readonly IdentityAssertion[]
    ) => Effect.Effect<readonly LogWritten[], StoreUnavailable>;
    readonly evidence: (
      link: LinkRef
    ) => Effect.Effect<readonly EvidenceQuote[], StoreUnavailable, Viewer>;
    readonly people: (
      query: PeopleQuery
    ) => Effect.Effect<PeopleResult, StoreUnavailable, Viewer>;
  }
>() {}
