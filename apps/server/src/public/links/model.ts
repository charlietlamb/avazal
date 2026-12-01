import type {
  BudgetExceeded,
  EffectRejected,
} from "@avazal/schema/ambient/effects";
import type {
  LinkCreateRequest,
  PublicLink,
} from "@avazal/schema/public/links";
import type { Effect } from "effect";
import type { Env, Failure } from "../tasks/model";

type Run<A, E = Failure> = Effect.Effect<A, E, Env>;

export interface LinkPatch {
  readonly emoji?: string | undefined;
  readonly title?: string | undefined;
  readonly url?: string | undefined;
}

/* One way objects are linked: a conversation's bookmarks, documents attached to a task, or a relation between two objects. */
export interface LinkSource {
  readonly create: (
    request: LinkCreateRequest
  ) => Run<PublicLink, Failure | EffectRejected | BudgetExceeded>;
  readonly list: (from: string) => Run<readonly PublicLink[]>;
  readonly remove: (from: string, id: string) => Run<void>;
  readonly update: (
    from: string,
    id: string,
    patch: LinkPatch
  ) => Run<PublicLink>;
}
