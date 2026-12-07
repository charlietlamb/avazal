import { Context, type Effect, type Option } from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import type {
  KeyNotFound,
  KeyQuotaReached,
  VerifiedKey,
} from "../../schema/key-errors";
import type {
  ApiKey,
  CreatedKey,
  KeyCreate,
  KeyId,
  KeyKind,
} from "../../schema/keys";

export class KeyStore extends Context.Tag("@avazal/ledger/KeyStore")<
  KeyStore,
  {
    readonly create: (
      orgId: string,
      createdBy: string,
      kind: KeyKind,
      input: KeyCreate
    ) => Effect.Effect<CreatedKey, StoreUnavailable | KeyQuotaReached>;
    readonly list: (
      orgId: string,
      createdBy: string
    ) => Effect.Effect<readonly ApiKey[], StoreUnavailable>;
    readonly revoke: (
      orgId: string,
      createdBy: string,
      id: KeyId
    ) => Effect.Effect<ApiKey, StoreUnavailable | KeyNotFound>;
    readonly verify: (
      secret: string
    ) => Effect.Effect<Option.Option<VerifiedKey>, StoreUnavailable>;
  }
>() {}
