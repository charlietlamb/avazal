import { generateKeyPairSync } from "node:crypto";
import { ConfigProvider, Effect } from "effect";
import { github, slack } from "./provider-deliveries";

export const extraGithubRepo = github.repo + 1;
export const extraSlackChannel = "CBENCHUNRECORDED";
export const privateSlackChannel = "GBENCHPRIVATE";

export const slackConnections = {
  personal: { id: slack.user, token: "xoxp-bench", bot: false },
  organization: { id: "UBENCHBOT", token: "xoxb-bench", bot: true },
} as const;

const installationToken = "bench-installation-token";
const repositories = [
  { id: github.repo, name: "bench", pushed_at: "2026-12-02T10:00:00Z" },
  { id: extraGithubRepo, name: "unrecorded" },
];
const publicChannels = [
  { id: slack.channel, name: "bench", is_member: true },
  { id: extraSlackChannel, name: "unrecorded", is_member: false },
];
const privateChannel = {
  id: privateSlackChannel,
  name: "bench-private",
  is_private: true,
  is_member: true,
};

const providerResponse = (request: Request) => {
  const auth = request.headers.get("authorization");
  const { pathname } = new URL(request.url);
  switch (`${request.method} ${pathname}`) {
    case `POST /app/installations/${github.installation}/access_tokens`:
      if (auth?.startsWith("Bearer eyJ")) {
        return Response.json({ token: installationToken });
      }
      break;
    case "GET /installation/repositories":
      if (auth === `Bearer ${installationToken}`) {
        return Response.json({
          total_count: repositories.length,
          repositories,
        });
      }
      break;
    case "POST /api/users.conversations":
      if (auth === `Bearer ${slackConnections.personal.token}`) {
        return Response.json({
          ok: true,
          channels: [...publicChannels, privateChannel],
        });
      }
      break;
    case "POST /api/conversations.list":
      if (auth === `Bearer ${slackConnections.organization.token}`) {
        return Response.json({ ok: true, channels: publicChannels });
      }
      break;
    default:
      return new Response(null, { status: 404 });
  }
  return new Response(null, { status: 401 });
};

export const targetProviders = Effect.acquireRelease(
  Effect.sync(() => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const key = privateKey.export({ type: "pkcs8", format: "pem" });
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: providerResponse,
    });
    return { server, key };
  }),
  ({ server }) => Effect.promise(() => server.stop(true))
).pipe(
  Effect.map(({ server, key }) =>
    ConfigProvider.fromMap(
      new Map([
        ["GITHUB_API_ORIGIN", server.url.origin],
        ["GITHUB_APP_PRIVATE_KEY", key],
        ["SLACK_API_URL", new URL("/api", server.url).href],
      ])
    )
  )
);
