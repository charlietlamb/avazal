import {
  AGENT_KEYS_PATH,
  CreateAgentKey,
  CreatedAgentKey,
} from "@avazal/schema/agents/agent-keys";
import { AgentIdentity, IdentityDraft } from "@avazal/schema/agents/identity";
import { IDENTITIES_PATH } from "@avazal/schema/agents/identity-api";
import { Schema } from "effect";
import { absorbCookies, apiHeaders } from "../auth/api-session";
import type { CookieJar } from "../auth/cookie-jar";

const KEY_NAME = "Avazal desktop";
const KEY_DAYS = 30;
const NO_CONTENT = 204;

const decodeIdentities = Schema.decodeUnknownPromise(
  Schema.Array(AgentIdentity)
);
const decodeIdentity = Schema.decodeUnknownPromise(AgentIdentity);
const decodeKey = Schema.decodeUnknownPromise(CreatedAgentKey);
const encodeDraft = Schema.encodeSync(IdentityDraft);
const encodeKey = Schema.encodeSync(CreateAgentKey);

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
    return response.status === NO_CONTENT
      ? undefined
      : (response.json() as Promise<unknown>);
  };
  return {
    list: () => call(IDENTITIES_PATH).then(decodeIdentities),
    create: (draft: IdentityDraft) =>
      call(IDENTITIES_PATH, {
        method: "POST",
        body: JSON.stringify(encodeDraft(draft)),
      }).then(decodeIdentity),
    mintKey: (identity: AgentIdentity) =>
      call(`${IDENTITIES_PATH}/${identity.id}/keys`, {
        method: "POST",
        body: JSON.stringify(
          encodeKey({
            name: KEY_NAME,
            scopes: identity.permissions,
            expiresInDays: KEY_DAYS,
            endsWithSession: true,
          })
        ),
      })
        .then(decodeKey)
        .then(({ key, secret }) => ({ id: key.id, secret })),
    revokeKey: (keyId: string) =>
      call(`${AGENT_KEYS_PATH}/${encodeURIComponent(keyId)}`, {
        method: "DELETE",
      }),
  };
};

export type IdentityClient = ReturnType<typeof makeIdentityClient>;
