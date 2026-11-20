import { createHmac } from "node:crypto";

const port = Number(process.argv[2]);
const webhook = process.env.E2E_GITHUB_WEBHOOK_URL;
const secret = process.env.GITHUB_WEBHOOK_SECRET;
if (!(port && webhook && secret)) {
  throw new Error(
    "GitHub fake requires a port, webhook URL and signing secret"
  );
}

const repo = { id: 77, name: "app", owner: { login: "acme" } };
const installation = { id: 42 };
const branch = "dev";
const ref = `refs/heads/${branch}`;
const linked = "1111111111111111111111111111111111111111";
const head = "2222222222222222222222222222222222222222";
const merge = "3333333333333333333333333333333333333333";
const branchCreation = new Date().toISOString();
let branchHead = linked;
let createdAt: string | null = null;
let mergedAt: string | null = null;

const pull = () => ({
  id: 7007,
  number: 7,
  title: "Retry Slack webhooks",
  state: mergedAt ? "closed" : "open",
  merged: mergedAt !== null,
  created_at: createdAt,
  merged_at: mergedAt,
  merge_commit_sha: mergedAt === null ? null : merge,
  base: { ref: "main", repo },
  head: { ref: branch, sha: head, repo },
});

const delivery = async (action: string, url: string, signingSecret: string) => {
  const body = JSON.stringify({
    action,
    installation,
    repository: repo,
    pull_request: pull(),
  });
  const digest = createHmac("sha256", signingSecret).update(body).digest("hex");
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-github-event": "pull_request",
      "x-github-delivery": crypto.randomUUID(),
      "x-hub-signature-256": `sha256=${digest}`,
    },
    body,
  });
  return Response.json(
    { accepted: response.ok },
    { status: response.ok ? 200 : 502 }
  );
};

Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch: (request) => {
    const url = new URL(request.url);
    switch (`${request.method} ${url.pathname}`) {
      case "GET /healthz":
        return Response.json({ ok: true });
      case "POST /control/open":
        branchHead = head;
        createdAt = new Date().toISOString();
        mergedAt = null;
        return delivery("opened", webhook, secret);
      case "POST /control/merge":
        if (createdAt === null || mergedAt !== null) {
          return new Response(null, { status: 409 });
        }
        mergedAt = new Date().toISOString();
        return delivery("closed", webhook, secret);
      case "POST /app/installations/42/access_tokens":
        return Response.json({ token: "fixture-installation-token" });
      case "GET /repositories/77":
      case "GET /repos/acme/app":
        return Response.json(repo);
      case "GET /repos/acme/app/activity":
        return Response.json([{ id: 1, ref, timestamp: branchCreation }]);
      case "GET /repos/acme/app/git/ref/heads/dev":
        return Response.json({ ref, object: { sha: branchHead } });
      case "GET /repos/acme/app/git/matching-refs/heads/dev":
        return Response.json(
          mergedAt ? [] : [{ ref, object: { sha: branchHead } }]
        );
      case "GET /repos/acme/app/pulls": {
        const head = url.searchParams.get("head");
        return Response.json(
          createdAt && !mergedAt && (head === null || head === "acme:dev")
            ? [pull()]
            : []
        );
      }
      case "GET /installation/repositories":
        return Response.json({ repositories: [repo] });
      case "GET /repos/acme/app/branches":
        return Response.json([{ name: branch }, { name: "main" }]);
      case "GET /repos/acme/app/pulls/7":
        return createdAt
          ? Response.json(pull())
          : new Response(null, { status: 404 });
      case `GET /repos/acme/app/compare/${linked}...${head}`:
        return Response.json({ status: "ahead" });
      default:
        return new Response(null, { status: 404 });
    }
  },
});
