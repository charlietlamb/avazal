import { CreatedAgentKey } from "@avazal/schema/agents/agent-keys";
import {
  AgentIdentity,
  type IdentityDraft,
} from "@avazal/schema/agents/identity";
import { Schema } from "effect";
import { absorbCookies, apiHeaders } from "../auth/api-session";
import type { CookieJar } from "../auth/cookie-jar";

const ROOT = "/v1/agents/identities";
const KEY_NAME = "Avazal desktop";
const KEY_DAYS = 30;

const decodeIdentities = Schema.decodeUnknownPromise(
  Schema.Array(AgentIdentity)
);
const decodeIdentity = Schema.decodeUnknownPromise(AgentIdentity);
const decodeKey = Schema.decodeUnknownPromise(CreatedAgentKey);

class IdentityRequestFailed extends Error {
  readonly status: number;

  constructor(status: number, path: string) {
    super(`${path} answered ${status}`);
    this.status = status;
  }
}

export const makeIdentityClient = (apiUrl: string, jar: CookieJar) => {
  const call = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(new URL(path, apiUrl), {
      ...init,
      headers: {
        ...apiHeaders(jar),
        "content-type": "application/json",
        ...init.headers,
      },
    });
    absorbCookies(jar, response);
    if (!response.ok) {
      throw new IdentityRequestFailed(response.status, path);
    }
    return response.json() as Promise<unknown>;
  };
  return {
    list: () => call(ROOT).then(decodeIdentities),
    create: (draft: IdentityDraft) =>
      call(ROOT, { method: "POST", body: JSON.stringify(draft) }).then(
        decodeIdentity
      ),
    mintKey: (identity: AgentIdentity) =>
      call(`${ROOT}/${identity.id}/keys`, {
        method: "POST",
        body: JSON.stringify({
          name: KEY_NAME,
          scopes: identity.permissions,
          expiresInDays: KEY_DAYS,
        }),
      })
        .then(decodeKey)
        .then((created) => created.secret),
  };
};

export type IdentityClient = ReturnType<typeof makeIdentityClient>;
