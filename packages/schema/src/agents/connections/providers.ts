import type { HarnessId } from "@avazal/harnesses/schema/harness";
import { Array as Arr, Option, Order } from "effect";
import { HARNESS_IDS, HARNESS_INFO } from "../runs/catalog";
import { routeOf } from "../runs/routes";
import type { Provider } from "./access";

export interface ApiKey {
  readonly help: string;
  readonly prefixes: readonly [string, ...string[]];
}

export interface OAuthInfo {
  readonly resource: string;
  readonly scopes: readonly string[];
}

export interface ProviderInfo {
  readonly key: ApiKey | null;
  readonly name: string;
  readonly oauth?: OAuthInfo;
}

export const PROVIDERS: Readonly<Record<Provider, ProviderInfo>> = {
  anthropic: {
    name: "Anthropic",
    key: {
      prefixes: ["sk-ant-"],
      help: "https://platform.claude.com/settings/keys",
    },
  },
  openai: {
    name: "OpenAI",
    key: {
      prefixes: ["sk-proj-", "sk-"],
      help: "https://platform.openai.com/api-keys",
    },
  },
  cursor: {
    name: "Cursor",
    key: {
      prefixes: ["cursor_", "key_"],
      help: "https://cursor.com/dashboard/api",
    },
  },
  devin: {
    name: "Devin",
    key: {
      prefixes: ["cog_"],
      help: "https://docs.devin.ai/api-reference/v3/usage-examples",
    },
  },
  capy: {
    name: "Capy",
    key: {
      prefixes: ["capy_"],
      help: "https://docs.capy.ai/api-reference/authentication",
    },
  },
  hoplite: {
    name: "Hoplite",
    key: {
      prefixes: ["hop_"],
      help: "https://hoplite.sh/docs/api/authentication",
    },
    oauth: {
      resource: "https://api.hoplite.sh/mcp",
      scopes: [
        "offline_access",
        "api:read",
        "api:write",
        "project:read",
        "thread:create",
        "thread:read",
        "thread:update",
      ],
    },
  },
  fake: {
    name: "Scripted",
    key: { prefixes: ["fake_"], help: "https://avazal.com" },
  },
};

const HARNESS_OF = Object.fromEntries(
  HARNESS_IDS.map((id) => [HARNESS_INFO[id].provider, id])
) as Readonly<Record<Provider, HarnessId>>;

export const harnessOfProvider = (provider: Provider) => HARNESS_OF[provider];

export const apiKeyOf = (harness: HarnessId) =>
  PROVIDERS[HARNESS_INFO[harness].provider].key;

const keyRoutes = HARNESS_IDS.filter((id) =>
  Option.isSome(routeOf(id, "key"))
).flatMap((harness) => {
  const provider = HARNESS_INFO[harness].provider;
  return (PROVIDERS[provider].key?.prefixes ?? []).map((prefix) => ({
    prefix,
    harness,
  }));
});

const longestFirst = Arr.sort(
  keyRoutes,
  Order.reverse(
    Order.mapInput(
      Order.number,
      (route: { readonly prefix: string }) => route.prefix.length
    )
  )
);

export const harnessOfKey = (key: string): Option.Option<HarnessId> =>
  Option.map(
    Arr.findFirst(longestFirst, ({ prefix }) => key.startsWith(prefix)),
    ({ harness }) => harness
  );
