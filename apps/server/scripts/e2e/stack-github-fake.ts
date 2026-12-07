import { createHmac } from "node:crypto";
import { type PullKey, REPOSITORY } from "@avazal/fixtures/story";
import {
  DEMO_BRANCHES,
  DEMO_INSTALLATION_ID,
  DEMO_MERGED_MINUTES_AGO,
  DEMO_REPOSITORY_ID,
  type DemoBranch,
  demoHeadSha,
  demoMergeSha,
  demoPullId,
} from "../../src/dev/seed/demo/github";

const port = Number(process.argv[2]);
const webhook = process.env.E2E_GITHUB_WEBHOOK_URL;
const secret = process.env.GITHUB_WEBHOOK_SECRET;
if (!(port && webhook && secret)) {
  throw new Error(
    "GitHub fake requires a port, webhook URL and signing secret"
  );
}

const repo = {
  id: Number(DEMO_REPOSITORY_ID),
  name: REPOSITORY.name,
  owner: { login: REPOSITORY.owner },
};
const installation = { id: Number(DEMO_INSTALLATION_ID) };
const repoPath = `/repos/${REPOSITORY.full}`;
const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();
const MONTH = 30 * 24 * 60;
const PULL_PATH = /^\/pulls\/(\d+)$/;
const REF_PATH = /^\/git\/(?:matching-refs|ref)\/heads\/(.+)$/;

interface Pull {
  branch: string;
  readonly branchCreatedAt: string;
  branchHead: string;
  createdAt: string | null;
  readonly head: string;
  mergedAt: string | null;
  readonly number: number;
  readonly title: string;
}

const seeded = (
  { number, title, branch }: DemoBranch,
  mergedAt: string | null = null
): Pull => ({
  number,
  title,
  branch,
  branchCreatedAt: minutesAgo(MONTH),
  branchHead: demoHeadSha(number),
  head: demoHeadSha(number),
  createdAt: minutesAgo(MONTH),
  mergedAt,
});

const E2E_PULL = 7;
const pulls = new Map<number, Pull>(
  [
    {
      number: E2E_PULL,
      title: "Retry Slack webhooks",
      branch: "dev",
      branchCreatedAt: new Date().toISOString(),
      branchHead: "1".repeat(40),
      head: "2".repeat(40),
      createdAt: null,
      mergedAt: null,
    },
    ...(Object.keys(DEMO_BRANCHES) as PullKey[]).map((key) => {
      const merged = DEMO_MERGED_MINUTES_AGO[key];
      return seeded(
        DEMO_BRANCHES[key],
        merged === undefined ? null : minutesAgo(merged)
      );
    }),
  ].map((pull) => [pull.number, pull])
);

const isOpen = (pull: Pull) => pull.createdAt !== null && !pull.mergedAt;
const ref = (pull: Pull) => ({
  ref: `refs/heads/${pull.branch}`,
  object: { sha: pull.branchHead },
});
const byBranch = (branch: string | undefined) =>
  [...pulls.values()].find((pull) => pull.branch === branch);

const payload = (pull: Pull) => ({
  id: Number(demoPullId(pull.number)),
  number: pull.number,
  title: pull.title,
  state: pull.mergedAt ? "closed" : "open",
  merged: pull.mergedAt !== null,
  created_at: pull.createdAt,
  merged_at: pull.mergedAt,
  merge_commit_sha: pull.mergedAt === null ? null : demoMergeSha(pull.number),
  base: { ref: "main", repo },
  head: { ref: pull.branch, sha: pull.head, repo },
});

const delivery = async (action: string, pull: Pull) => {
  const body = JSON.stringify({
    action,
    installation,
    repository: repo,
    pull_request: payload(pull),
  });
  const digest = createHmac("sha256", secret).update(body).digest("hex");
  const response = await fetch(webhook, {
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

const owner = { id: 7001, login: REPOSITORY.owner, type: "Organization" };
const installer = { id: 7002, login: "e2e-admin" };

const backTo = (target: string, params: Record<string, string>) => {
  const url = new URL(target);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return Response.redirect(url.href, 302);
};

const install = (url: URL) =>
  backTo(`${process.env.LEDGER_SITE_ORIGIN}/api/ledger/github/setup`, {
    installation_id: String(installation.id),
    setup_action: "install",
    state: url.searchParams.get("state") ?? "",
  });

const authorize = (url: URL) =>
  backTo(url.searchParams.get("redirect_uri") ?? "", {
    code: "fixture-code",
    state: url.searchParams.get("state") ?? "",
  });

const control = (url: URL) =>
  pulls.get(Number(url.searchParams.get("number") ?? E2E_PULL));

const open = (pull: Pull | undefined) => {
  if (pull === undefined) {
    return new Response(null, { status: 404 });
  }
  pull.branchHead = pull.head;
  pull.createdAt = new Date().toISOString();
  pull.mergedAt = null;
  return delivery("opened", pull);
};

const merge = (pull: Pull | undefined) => {
  if (pull === undefined) {
    return new Response(null, { status: 404 });
  }
  if (!isOpen(pull)) {
    return new Response(null, { status: 409 });
  }
  pull.mergedAt = new Date().toISOString();
  return delivery("closed", pull);
};

const repositoryRead = (url: URL) => {
  const path = url.pathname.slice(repoPath.length);
  const pullNumber = PULL_PATH.exec(path)?.[1];
  if (pullNumber !== undefined) {
    const pull = pulls.get(Number(pullNumber));
    return pull?.createdAt
      ? Response.json(payload(pull))
      : new Response(null, { status: 404 });
  }
  const branch = REF_PATH.exec(path)?.[1];
  if (branch !== undefined) {
    const pull = byBranch(branch);
    const live = pull && !pull.mergedAt ? ref(pull) : undefined;
    if (path.startsWith("/git/ref/")) {
      return live ? Response.json(live) : new Response(null, { status: 404 });
    }
    return Response.json(live ? [live] : []);
  }
  if (path.startsWith("/compare/")) {
    return Response.json({ status: "ahead" });
  }
  switch (path) {
    case "":
      return Response.json(repo);
    case "/activity": {
      const pull = byBranch(
        url.searchParams.get("ref")?.replace("refs/heads/", "")
      );
      return Response.json(
        pull
          ? [
              {
                id: pull.number,
                ref: `refs/heads/${pull.branch}`,
                timestamp: pull.branchCreatedAt,
              },
            ]
          : []
      );
    }
    case "/pulls": {
      const head = url.searchParams.get("head");
      return Response.json(
        [...pulls.values()]
          .filter(
            (pull) =>
              isOpen(pull) &&
              (head === null || head === `${repo.owner.login}:${pull.branch}`)
          )
          .map(payload)
      );
    }
    case "/branches":
      return Response.json([
        ...[...pulls.values()]
          .filter((pull) => !pull.mergedAt)
          .map(({ branch }) => ({ name: branch })),
        { name: "main" },
      ]);
    default:
      return new Response(null, { status: 404 });
  }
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
        return open(control(url));
      case "POST /control/merge":
        return merge(control(url));
      case `POST /app/installations/${installation.id}/access_tokens`:
        return Response.json({ token: "fixture-installation-token" });
      case `GET /apps/${process.env.GITHUB_APP_SLUG}/installations/new`:
        return install(url);
      case "GET /login/oauth/authorize":
        return authorize(url);
      case "POST /login/oauth/access_token":
        return Response.json({
          access_token: "fixture-user-token",
          token_type: "bearer",
        });
      case `GET /app/installations/${installation.id}`:
        return Response.json({
          app_id: Number(process.env.GITHUB_APP_ID),
          account: owner,
          repository_selection: "selected",
          suspended_at: null,
        });
      case "GET /user":
        return Response.json(installer);
      case `GET /user/installations/${installation.id}/repositories`:
        return Response.json({ total_count: 1, repositories: [repo] });
      case `GET /user/memberships/orgs/${owner.login}`:
        return Response.json({
          role: "admin",
          state: "active",
          organization: owner,
        });
      case `GET /repositories/${repo.id}`:
        return Response.json(repo);
      case "GET /installation/repositories":
        return Response.json({ repositories: [repo] });
      default:
        return request.method === "GET" &&
          (url.pathname === repoPath || url.pathname.startsWith(`${repoPath}/`))
          ? repositoryRead(url)
          : new Response(null, { status: 404 });
    }
  },
});
