import { Schema } from "effect";

const WAITLIST_MARK = "+waitlist@";

const AutumnRequest = Schema.Struct({
  id: Schema.optional(Schema.String),
  email: Schema.optional(Schema.String),
  customer_id: Schema.optional(Schema.String),
  entity_id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  feature_id: Schema.optional(
    Schema.Union(Schema.String, Schema.Array(Schema.String))
  ),
  unlimited: Schema.optional(Schema.Boolean),
});
const decodeRequest = Schema.decodeUnknownSync(AutumnRequest);
const AutumnEntity = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(Schema.String),
  feature_id: Schema.NullOr(Schema.String),
});
const decodeEntity = Schema.decodeUnknownSync(AutumnEntity);

interface Customer {
  denied: ReadonlySet<string>;
  readonly features: Map<string, boolean>;
  readonly waitlisted: boolean;
}

const CUSTOMER_PATH = /^\/v1\/customers\/([^/]+)$/;
const ENTITY_PATH = /^\/v1\/customers\/([^/]+)\/entities(?:\/([^/]+))?$/;

export const makeAutumnFake = () => {
  const customers = new Map<string, Customer>();
  const entities = new Map<string, Map<string, typeof AutumnEntity.Type>>();

  const customer = (id: string, email?: string) => {
    const found = customers.get(id);
    if (found !== undefined) {
      return found;
    }
    const created: Customer = {
      denied: new Set(),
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
    if (path === "/e2e/deny") {
      customer(id).denied = new Set([body.feature_id ?? []].flat());
      return {};
    }
    if (path === "/v1/check") {
      const target = customer(id);
      const feature = String(body.feature_id);
      return {
        allowed:
          !target.denied.has(feature) &&
          (!target.waitlisted || target.features.has(feature)),
      };
    }
    if (path === "/v1/events.aggregate") {
      return { total: {} };
    }
    return {};
  };

  const handleEntity = (
    customerId: string,
    entityId: string,
    body: typeof AutumnRequest.Type,
    creating: boolean
  ) => {
    const customerEntities =
      entities.get(customerId) ?? new Map<string, typeof AutumnEntity.Type>();
    if (creating) {
      const entity = decodeEntity({
        id: body.id ?? body.entity_id,
        name: body.name,
        feature_id: body.feature_id ?? null,
      });
      customerEntities.set(entity.id, entity);
      entities.set(customerId, customerEntities);
      return Response.json(entity);
    }
    const entity = customerEntities.get(entityId);
    return entity === undefined
      ? Response.json({ code: "entity_not_found" }, { status: 404 })
      : Response.json(entity);
  };

  return async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/healthz") {
      return new Response("ok");
    }
    const text = await request.text();
    const body = decodeRequest(JSON.parse(text || "{}"));
    const entityPath = ENTITY_PATH.exec(pathname);
    if (
      entityPath !== null ||
      pathname === "/v1/entities.get" ||
      pathname === "/v1/entities.create"
    ) {
      return handleEntity(
        decodeURIComponent(entityPath?.[1] ?? body.customer_id ?? ""),
        decodeURIComponent(entityPath?.[2] ?? body.entity_id ?? ""),
        body,
        pathname === "/v1/entities.create" ||
          (entityPath !== null && request.method === "POST")
      );
    }
    return Response.json(handle(pathname, body));
  };
};

if (import.meta.main) {
  const port = Number(process.argv[2]);
  if (!port) {
    throw new Error("Autumn fake requires a port");
  }
  Bun.serve({ hostname: "127.0.0.1", port, fetch: makeAutumnFake() });
}
