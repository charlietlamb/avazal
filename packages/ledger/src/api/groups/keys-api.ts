import { HttpApiGroup } from "@effect/platform";
import { KeyNotFound, KeyQuotaReached } from "../../schema/key-errors";
import { ApiKey, CreatedKey, KeyCreate, KeyRef, Keys } from "../../schema/keys";
import { operation } from "../operation";

const personal = <const A extends string>(
  action: A,
  summary: string,
  description: string,
  risk: "read" | "inApp"
) =>
  operation("keys", action, {
    summary,
    description,
    scope: null,
    risk,
    personOnly: true,
  });

export class KeysApi extends HttpApiGroup.make("keys")
  .add(
    personal(
      "create",
      "Create an API key",
      "An `avl_` key that acts as you in this organization with the scopes you give it, never more than you hold. The secret is shown once.",
      "inApp"
    )
      .setPayload(KeyCreate)
      .addSuccess(CreatedKey)
      .addError(KeyQuotaReached)
  )
  .add(
    personal(
      "list",
      "List API keys",
      "Your keys in this organization, newest first.",
      "read"
    ).addSuccess(Keys)
  )
  .add(
    personal(
      "revoke",
      "Revoke an API key",
      "Stops one of your keys at once.",
      "inApp"
    )
      .setPayload(KeyRef)
      .addSuccess(ApiKey)
      .addError(KeyNotFound)
  ) {}
