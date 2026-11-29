import { Schema } from "effect";

const WAITLIST_MARK = "+waitlist@";

const AutumnRequest = Schema.Struct({
  id: Schema.optional(Schema.String),
  email: Schema.optional(Schema.String),
  customer_id: Schema.optional(Schema.String),
  feature_id: Schema.optional(
    Schema.Union(Schema.String, Schema.Array(Schema.String))
  ),
  unlimited: Schema.optional(Schema.Boolean),
});
const decodeRequest = Schema.decodeUnknownSync(AutumnRequest);

interface Customer {
  readonly features: Map<string, boolean>;
  readonly waitlisted: boolean;
}

const CUSTOMER_PATH = /^\/v1\/customers\/([^/]+)$/;

export const makeAutumnFake = () => {
  const customers = new Map<string, Customer>();

  const customer = (id: string, email?: string) => {
    const found = customers.get(id);
    if (found !== undefined) {
      return found;
    }
    const created: Customer = {
      features: new Map(),
      waitlisted: email?.includes(WAITLIST_MARK) ?? false,
    };
    customers.set(id, created);
    return created;
  };

  const view = ({ features, waitlisted }: Customer) => ({
    products: waitlisted ? [] : [{ id: "e2e", name: "E2E", status: "active" }],
    features: Object.fromEntries(
      [...features].map(([id, unlimited]) => [
        id,
        { unlimited, usage: 0, included_usage: 0 },
      ])
    ),
  });

  const handle = (path: string, body: typeof AutumnRequest.Type) => {
    const id = body.customer_id ?? body.id ?? "";
    const updated = CUSTOMER_PATH.exec(path)?.[1];
    if (path === "/v1/customers") {
      return view(customer(id, body.email));
    }
    if (updated !== undefined) {
      return view(customer(updated, body.email));
    }
    if (path === "/v1/balances/create") {
      const target = customer(id);
      target.features.set(String(body.feature_id), body.unlimited ?? false);
      return view(target);
    }
    if (path === "/v1/check") {
      const target = customer(id);
      return {
        allowed:
          !target.waitlisted || target.features.has(String(body.feature_id)),
      };
    }
    if (path === "/v1/events.aggregate") {
      return { total: {} };
    }
    return {};
  };

  return async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/healthz") {
      return new Response("ok");
    }
    const text = await request.text();
    return Response.json(
      handle(pathname, decodeRequest(JSON.parse(text || "{}")))
    );
  };
};

if (import.meta.main) {
  const port = Number(process.argv[2]);
  if (!port) {
    throw new Error("Autumn fake requires a port");
  }
  Bun.serve({ hostname: "127.0.0.1", port, fetch: makeAutumnFake() });
}
