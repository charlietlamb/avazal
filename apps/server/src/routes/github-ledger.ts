import {
  LEDGER_GITHUB_SETUP_PATH,
  LEDGER_GITHUB_STATE_PREFIX,
} from "@avazal/config/github-ledger-oauth";
import { HttpServerResponse } from "@effect/platform";
import type { Fetch } from "../http/server-busy";
import { noStoreRedirect } from "./connection-actor";

const WORKSPACE_SETUP_PATH = "/v1/work/connections/github/setup";
const WORKSPACE_EVENTS_PATH = "/webhooks/github/events";
const LEDGER_EVENTS_PATH = "/github/events";
const INSTALLATION_ID = /^[1-9]\d*$/;

const githubSetupRelay = (params: URLSearchParams, siteOrigin: string) => {
  const states = params.getAll("state");
  const state = states.find((candidate) =>
    candidate.startsWith(LEDGER_GITHUB_STATE_PREFIX)
  );
  const ids = params.getAll("installation_id");
  const actions = params.getAll("setup_action");
  const [id] = ids;
  const [action] = actions;
  const update = states.length === 0 && action === "update";
  if (state === undefined && !update) {
    return;
  }
  if (
    (state !== undefined && states.length !== 1) ||
    ids.length > 1 ||
    actions.length > 1 ||
    (id !== undefined && !INSTALLATION_ID.test(id))
  ) {
    return new Response(null, {
      status: 400,
      headers: { "cache-control": "no-store" },
    });
  }
  const target = new URL(LEDGER_GITHUB_SETUP_PATH, siteOrigin);
  if (state !== undefined) {
    target.searchParams.set("state", state);
  }
  if (id !== undefined && action !== "request") {
    target.searchParams.set("installation_id", id);
  }
  if (action !== undefined) {
    target.searchParams.set("setup_action", action);
  }
  return HttpServerResponse.toWeb(noStoreRedirect(target.href));
};

export const withGithubLedger =
  (workspace: Fetch, ledger: Fetch, siteOrigin: string): Fetch =>
  async (request) => {
    const current = new URL(request.url);
    if (request.method === "GET" && current.pathname === WORKSPACE_SETUP_PATH) {
      return (
        githubSetupRelay(current.searchParams, siteOrigin) ?? workspace(request)
      );
    }
    if (
      request.method !== "POST" ||
      current.pathname !== WORKSPACE_EVENTS_PATH
    ) {
      return workspace(request);
    }

    const delivery = new Request(
      new URL(LEDGER_EVENTS_PATH, current),
      request.clone()
    );
    const [workspaceResult, ledgerResult] = await Promise.allSettled([
      Promise.resolve().then(() => workspace(request)),
      Promise.resolve().then(() => ledger(delivery)),
    ]);
    if (workspaceResult.status === "rejected") {
      throw workspaceResult.reason;
    }
    if (!workspaceResult.value.ok) {
      return workspaceResult.value;
    }
    if (ledgerResult.status === "rejected") {
      return new Response(null, { status: 503 });
    }
    return ledgerResult.value.ok ? workspaceResult.value : ledgerResult.value;
  };
