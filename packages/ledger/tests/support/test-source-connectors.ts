import { Effect, Layer } from "effect";
import {
  SourceConnectors,
  type SourceConnectorsShape,
  type Viewer,
} from "../../src/api/sources/source-connectors";
import { IntakeStore } from "../../src/intake/store/intake-store";
import {
  DEFAULT_GITHUB_SCOPE,
  type GithubScope,
} from "../../src/schema/github-scope";
import { NotChoosable } from "../../src/sources/slack/targets/choice";

const TARGET_NAMES = {
  github: ["acme/api", "acme/web"],
  linear: ["ENG", "OPS"],
  slack: ["C1", "C2"],
  gmail: ["INBOX", "IMPORTANT"],
} as const;

export const SourceConnectorsTest = Layer.effect(
  SourceConnectors,
  Effect.gen(function* () {
    const store = yield* IntakeStore;
    const recorded = new Map<string, readonly string[]>();
    const revoked = new Set<string>();
    const scopes = new Map<string, GithubScope>();
    const detailsOf =
      <D>(stored: string, detail: (id: string) => D) =>
      ({ orgId }: Viewer) =>
        Effect.map(
          store.sources(orgId),
          (sources) =>
            new Map(
              sources
                .filter((source) => source.kind === stored)
                .map((source) => [
                  source.id,
                  {
                    detail: detail(source.id),
                    ...(revoked.has(source.id)
                      ? { status: "revoked" as const }
                      : {}),
                  },
                ])
            )
        );
    const targets = (adminOnly: boolean, names: readonly string[]) => ({
      adminOnly,
      list: (_caller: unknown, sourceId: string) =>
        Effect.succeed({
          items: names.map((name) => ({
            id: name,
            name,
            recorded: (recorded.get(sourceId) ?? []).includes(name),
          })),
          nextCursor: null,
        }),
      set: (_caller: unknown, sourceId: string, ids: readonly string[]) =>
        ids.every((id) => names.includes(id))
          ? Effect.sync(() => {
              recorded.set(sourceId, ids);
            })
          : Effect.fail(new NotChoosable({ hint: "Unknown target" })),
    });
    const connect = (kind: string) => () =>
      Effect.succeed(`https://${kind}.test/start`);
    const disconnect = (_caller: unknown, sourceId: string) =>
      Effect.sync(() => revoked.add(sourceId).has(sourceId));
    const connectors: SourceConnectorsShape = {
      github: {
        available: true,
        connect: connect("github"),
        details: detailsOf("github_app", (id) => ({
          via: "app" as const,
          installationId: "1",
          account: "acme",
          manageUrl: "https://github.test/settings/installations/1",
          repositories: TARGET_NAMES.github.length,
          scope: scopes.get(id) ?? DEFAULT_GITHUB_SCOPE,
        })),
        disconnect,
        targets: targets(true, TARGET_NAMES.github),
        setScope: (_orgId, sourceId, scope) =>
          Effect.sync(() => scopes.set(sourceId, scope).has(sourceId)),
      },
      linear: {
        available: true,
        connect: connect("linear"),
        details: detailsOf("linear_app", () => ({
          organizationId: "lin_org",
          urlKey: "acme",
        })),
        disconnect,
        targets: targets(true, TARGET_NAMES.linear),
      },
      slack: {
        available: false,
        connect: connect("slack"),
        details: detailsOf("slack", () => ({
          teamId: "T1",
          connected: true,
          people: 1,
          organization: false,
        })),
        targets: targets(false, TARGET_NAMES.slack),
      },
      gmail: {
        available: true,
        personal: true,
        connect: connect("gmail"),
        details: detailsOf("gmail", () => ({
          email: "owner@acme.test",
          labels: ["INBOX"],
        })),
        disconnect,
        targets: targets(false, TARGET_NAMES.gmail),
      },
    };
    return connectors;
  })
);
