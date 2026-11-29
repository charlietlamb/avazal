import { createHash } from "node:crypto";

interface Pending {
  readonly challenge: string;
  readonly clientId: string;
  readonly redirectUri: string;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

export const fakeHoplite = () => {
  const codes = new Map<string, Pending>();
  const access = new Set<string>();
  const refresh = new Set<string>();
  const counts = { registered: 0, refreshed: 0, issued: 0 };
  let lifetime = 3600;

  const issue = () => {
    counts.issued += 1;
    const tokens = {
      access_token: `oat_${counts.issued}`,
      refresh_token: `ort_${counts.issued}`,
    };
    access.add(tokens.access_token);
    refresh.add(tokens.refresh_token);
    return json({
      ...tokens,
      token_type: "Bearer",
      expires_in: lifetime,
      scope: "offline_access thread:create",
    });
  };

  const token = (form: URLSearchParams) => {
    if (form.get("grant_type") === "authorization_code") {
      const pending = codes.get(form.get("code") ?? "");
      codes.delete(form.get("code") ?? "");
      const challenge = createHash("sha256")
        .update(form.get("code_verifier") ?? "")
        .digest("base64url");
      return pending?.challenge === challenge &&
        pending.clientId === form.get("client_id") &&
        pending.redirectUri === form.get("redirect_uri")
        ? issue()
        : json({ error: "invalid_grant" }, 400);
    }
    const presented = form.get("refresh_token") ?? "";
    if (!refresh.delete(presented)) {
      return json({ error: "invalid_grant" }, 400);
    }
    counts.refreshed += 1;
    return issue();
  };

  const mcp = (request: Request) => {
    const bearer = request.headers.get("authorization")?.replace("Bearer ", "");
    if (!access.has(bearer ?? "")) {
      return new Response("Unauthorized", { status: 401 });
    }
    const body = {
      ok: true,
      status: 200,
      body: { ok: true, projects: [{ id: "p1", name: "acme/demo" }] },
    };
    return json({
      jsonrpc: "2.0",
      id: 1,
      result: { content: [{ type: "text", text: JSON.stringify(body) }] },
    });
  };

  const server = Bun.serve({
    port: 0,
    fetch: async (request) => {
      const url = new URL(request.url);
      const base = url.origin;
      switch (url.pathname) {
        case "/.well-known/oauth-protected-resource/mcp":
          return json({
            resource: `${base}/mcp`,
            authorization_servers: [`${base}/auth`],
          });
        case "/.well-known/oauth-authorization-server/auth":
          return json({
            issuer: `${base}/auth`,
            authorization_endpoint: `${base}/auth/authorize`,
            token_endpoint: `${base}/auth/token`,
            registration_endpoint: `${base}/auth/register`,
            code_challenge_methods_supported: ["S256"],
          });
        case "/auth/register":
          counts.registered += 1;
          return json({ client_id: `dcr_${counts.registered}` }, 201);
        case "/auth/authorize": {
          const code = `code_${codes.size}_${Date.now()}`;
          const redirect = new URL(url.searchParams.get("redirect_uri") ?? "");
          codes.set(code, {
            challenge: url.searchParams.get("code_challenge") ?? "",
            clientId: url.searchParams.get("client_id") ?? "",
            redirectUri: redirect.href,
          });
          redirect.search = new URLSearchParams({
            code,
            state: url.searchParams.get("state") ?? "",
          }).toString();
          return Response.redirect(redirect.href, 302);
        }
        case "/auth/token":
          return token(new URLSearchParams(await request.text()));
        case "/mcp":
          return mcp(request);
        default:
          return new Response("Not Found", { status: 404 });
      }
    },
  });

  return {
    url: server.url.origin,
    counts,
    expiresIn: (seconds: number) => {
      lifetime = seconds;
    },
    revokeAll: () => {
      access.clear();
      refresh.clear();
    },
    stop: () => server.stop(true),
  };
};
