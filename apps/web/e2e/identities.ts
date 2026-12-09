import { AGENT_KEYS_PATH } from "@avazal/schema/agents/agent-keys";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { CONNECTIONS_PATH } from "@avazal/schema/agents/connections/connections-api";
import {
  AgentIdentity,
  AgentIdentityId,
  DEFAULT_MODEL,
} from "@avazal/schema/agents/identity";
import { IDENTITIES_PATH } from "@avazal/schema/agents/identity-api";
import {
  type BotStatus,
  botStatus,
} from "@avazal/schema/agents/identity-posting";
import { DEFAULT_IDENTITY_SCOPES } from "@avazal/schema/agents/pick-identity";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { Page, TestInfo } from "@playwright/test";
import { Schema } from "effect";
import { encodeConnection } from "./agents";

export const encodeIdentity = Schema.encodeSync(AgentIdentity);

const WORKSPACE = ChatWorkspaceId.make("chws_e2e");

export const ALL_SCOPES = [
  "chat:write",
  "chat:write.customize",
  "app_mentions:read",
  "channels:history",
  "im:history",
  "im:read",
  "im:write",
];

export const identity = (
  handle: string,
  fields: Partial<AgentIdentity> = {}
): AgentIdentity => ({
  ...DEFAULT_MODEL,
  audience: "owner",
  createdAt: new Date(),
  enabled: true,
  id: AgentIdentityId.make(`agid_e2e_${handle}`),
  instructions: "",
  handle,
  name: handle.charAt(0).toUpperCase() + handle.slice(1),
  ownerUserId: AgentIdentity.fields.ownerUserId.make("user_e2e"),
  permissions: [...DEFAULT_IDENTITY_SCOPES],
  picture: "0123456789ab",
  reach: { _tag: "Owner" },
  transfer: null,
  updatedAt: new Date(),
  ...fields,
});

export const bot = (scopes: readonly string[] | null): BotStatus[] =>
  scopes === null ? [] : [botStatus(WORKSPACE, scopes)];

export interface IdentitiesFake {
  bot: BotStatus[];
  connections: Connection[];
  created: unknown[];
  identities: AgentIdentity[];
  rejectCreate: { field: "handle" | "name"; message: string } | null;
}

export const serveIdentities = async (
  page: Page,
  initial: Partial<IdentitiesFake>
) => {
  const fake: IdentitiesFake = {
    bot: [],
    connections: [],
    created: [],
    identities: [],
    rejectCreate: null,
    ...initial,
  };
  await page.route(`**${IDENTITIES_PATH}`, (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({
        json: fake.identities.map((item) => encodeIdentity(item)),
      });
    }
    fake.created.push(route.request().postDataJSON());
    return fake.rejectCreate === null
      ? route.fulfill({
          json: encodeIdentity(identity("created")),
          status: 201,
        })
      : route.fulfill({
          json: { _tag: "HandleTaken", ...fake.rejectCreate },
          status: 409,
        });
  });
  await page.route("**/v1/agents/bot", (route) =>
    route.fulfill({ json: fake.bot })
  );
  await page.route(`**${AGENT_KEYS_PATH}`, (route) =>
    route.fulfill({ json: [] })
  );
  await page.route(`**${CONNECTIONS_PATH}`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: fake.connections.map((item) => encodeConnection(item)),
        })
      : route.fallback()
  );
  return fake;
};

export const sessionUser = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch("/api/auth/get-session", {
      credentials: "include",
    });
    return ((await response.json()) as { user: { id: string; name: string } })
      .user;
  });

const IDENTITY_SHOTS = "identities";

export const shot = (page: Page, info: TestInfo, name: string, theme: string) =>
  page.screenshot({
    path: info.outputPath(`${IDENTITY_SHOTS}/${name}-${theme}.png`),
  });
