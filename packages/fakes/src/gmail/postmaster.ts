import { Option, Schema } from "effect";
import type { Grant } from "./auth/consent";
import { optional, readBody } from "./http/json-body";

export interface FakePostmasterDay {
  readonly date: string;
  readonly dkim?: number;
  readonly dmarc?: number;
  readonly errors?: Readonly<Record<string, number>>;
  readonly spamRate?: number;
  readonly spf?: number;
}

export interface FakeCompliance {
  readonly reason?: string;
  readonly status: "COMPLIANT" | "NEEDS_WORK";
}

export interface PostmasterState {
  readonly compliance: Map<string, FakeCompliance>;
  readonly forbidden: Set<string>;
  readonly published: Set<string>;
  readonly registered: Map<string, { verified: boolean }>;
  readonly stats: Map<string, readonly FakePostmasterDay[]>;
}

export const makePostmasterState = (): PostmasterState => ({
  compliance: new Map(),
  forbidden: new Set(),
  published: new Set(),
  registered: new Map(),
  stats: new Map(),
});

const DOMAIN_SCOPES = [
  "https://www.googleapis.com/auth/postmaster",
  "https://www.googleapis.com/auth/postmaster.domain",
];
const TRAFFIC_SCOPES = [
  "https://www.googleapis.com/auth/postmaster",
  "https://www.googleapis.com/auth/postmaster.traffic.readonly",
];

const DOMAIN_PATH = /^\/v2\/domains\/([^/:]+)(.*)$/;
const AUTH_FILTER = /auth_type\s*=\s*"([^"]+)"/;
const ERROR_TYPE_FILTER = /error_type\s*=\s*"([^"]+)"/;
const ERROR_REASON_FILTER = /error_reason\s*=\s*"([^"]+)"/;

const googleError = (code: number, status: string, reason?: string) =>
  Response.json(
    {
      error: {
        code,
        status,
        message: status,
        details: reason
          ? [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason }]
          : [],
      },
    },
    { status: code }
  );

const scopeMissing = () =>
  googleError(403, "PERMISSION_DENIED", "ACCESS_TOKEN_SCOPE_INSUFFICIENT");

const hasAny = (grant: Grant | undefined, scopes: readonly string[]) =>
  grant !== undefined && scopes.some((scope) => grant.scopes.includes(scope));

const domainResource = (domain: string, verified: boolean) => ({
  name: `domains/${domain}`,
  permission: "OWNER",
  verificationState: verified ? "VERIFIED" : "UNVERIFIED",
});

const MetricDefinition = Schema.Struct({
  name: Schema.String,
  filter: optional(Schema.String),
  baseMetric: optional(
    Schema.Struct({ standardMetric: optional(Schema.String) })
  ),
});
type MetricDefinition = typeof MetricDefinition.Type;

const QueryBody = Schema.Struct({
  metricDefinitions: optional(Schema.Array(MetricDefinition)),
  timeQuery: optional(
    Schema.Struct({
      dateList: optional(
        Schema.Struct({
          dates: optional(
            Schema.Array(
              Schema.Struct({
                day: Schema.Number,
                month: Schema.Number,
                year: Schema.Number,
              })
            )
          ),
        })
      ),
    })
  ),
});
type QueryBody = typeof QueryBody.Type;

const CreateDomainBody = Schema.Struct({ domainId: Schema.String });

const isoOf = (date: { day: number; month: number; year: number }) =>
  `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;

const AUTH_RATES = {
  spf: (day: FakePostmasterDay) => day.spf,
  dkim: (day: FakePostmasterDay) => day.dkim,
  dmarc: (day: FakePostmasterDay) => day.dmarc,
} as const;

const authRate = (filter: string, day: FakePostmasterDay) => {
  const type = AUTH_FILTER.exec(filter)?.[1];
  return type !== undefined && type in AUTH_RATES
    ? AUTH_RATES[type as keyof typeof AUTH_RATES](day)
    : undefined;
};

const errorCount = (filter: string, day: FakePostmasterDay) => {
  const type = ERROR_TYPE_FILTER.exec(filter)?.[1];
  const reason = ERROR_REASON_FILTER.exec(filter)?.[1];
  return type && reason ? day.errors?.[`${type}_${reason}`] : undefined;
};

const metricValue = (definition: MetricDefinition, day: FakePostmasterDay) => {
  const filter = definition.filter ?? "";
  switch (definition.baseMetric?.standardMetric) {
    case "SPAM_RATE":
      return day.spamRate === undefined
        ? undefined
        : { doubleValue: day.spamRate };
    case "AUTH_SUCCESS_RATE": {
      const rate = authRate(filter, day);
      return rate === undefined ? undefined : { doubleValue: rate };
    }
    case "DELIVERY_ERROR_COUNT": {
      const count = errorCount(filter, day);
      return count === undefined ? undefined : { intValue: String(count) };
    }
    default:
      return;
  }
};

const queryStats = (
  postmaster: PostmasterState,
  domain: string,
  body: QueryBody
) => {
  const wanted = new Set((body.timeQuery?.dateList?.dates ?? []).map(isoOf));
  const days = (postmaster.stats.get(domain) ?? []).filter((day) =>
    wanted.has(day.date)
  );
  const domainStats = days.flatMap((day) => {
    const [year, month, date] = day.date.split("-").map(Number);
    return (body.metricDefinitions ?? []).flatMap((definition) => {
      const value = metricValue(definition, day);
      return value === undefined
        ? []
        : [
            {
              name: `domains/${domain}/domainStats/${definition.name}-${day.date}`,
              metric: definition.name,
              date: { year, month, day: date },
              value,
            },
          ];
    });
  });
  return Response.json({ domainStats });
};

interface DomainRoute {
  readonly run: (context: {
    readonly domain: string;
    readonly postmaster: PostmasterState;
    readonly registered: { verified: boolean };
    readonly request: Request;
  }) => Response | Promise<Response>;
  readonly scopes: readonly string[];
  readonly verified: boolean;
}

const complianceResponse = (domain: string, status: FakeCompliance) =>
  Response.json({
    name: `domains/${domain}/complianceStatus`,
    complianceData: {
      domainId: domain,
      deliverabilityStatusVerdict: {
        state: { status: status.status },
        ...(status.reason ? { reason: status.reason } : {}),
      },
    },
  });

const DOMAIN_ROUTES: Readonly<Record<string, DomainRoute | undefined>> = {
  "GET ": {
    scopes: DOMAIN_SCOPES,
    verified: false,
    run: ({ domain, registered }) =>
      Response.json(domainResource(domain, registered.verified)),
  },
  "GET /verificationToken": {
    scopes: DOMAIN_SCOPES,
    verified: false,
    run: ({ domain }) =>
      Response.json({
        name: `domains/${domain}/verificationToken`,
        verificationMethod: "TXT",
        token: `google-site-verification=fake-${domain}`,
      }),
  },
  "POST :verify": {
    scopes: DOMAIN_SCOPES,
    verified: false,
    run: ({ domain, postmaster, registered }) => {
      if (!postmaster.published.has(domain)) {
        return googleError(400, "FAILED_PRECONDITION");
      }
      registered.verified = true;
      return Response.json({});
    },
  },
  "POST /domainStats:query": {
    scopes: TRAFFIC_SCOPES,
    verified: true,
    run: async ({ domain, postmaster, request }) => {
      const body = await readBody(QueryBody, request);
      return Option.isNone(body)
        ? googleError(400, "INVALID_ARGUMENT")
        : queryStats(postmaster, domain, body.value);
    },
  },
  "GET /complianceStatus": {
    scopes: TRAFFIC_SCOPES,
    verified: true,
    run: ({ domain, postmaster }) => {
      const status = postmaster.compliance.get(domain);
      return status === undefined
        ? googleError(404, "NOT_FOUND")
        : complianceResponse(domain, status);
    },
  },
};

const createDomain = async (
  postmaster: PostmasterState,
  grant: Grant | undefined,
  request: Request
) => {
  if (!hasAny(grant, DOMAIN_SCOPES)) {
    return scopeMissing();
  }
  const body = await readBody(CreateDomainBody, request);
  if (Option.isNone(body)) {
    return googleError(400, "INVALID_ARGUMENT");
  }
  const { domainId } = body.value;
  if (postmaster.forbidden.has(domainId)) {
    return googleError(409, "ALREADY_EXISTS");
  }
  const existing = postmaster.registered.get(domainId) ?? { verified: false };
  postmaster.registered.set(domainId, existing);
  return Response.json(domainResource(domainId, existing.verified));
};

const domainRefusal = (
  postmaster: PostmasterState,
  grant: Grant | undefined,
  route: DomainRoute,
  domain: string
) => {
  if (!hasAny(grant, route.scopes)) {
    return scopeMissing();
  }
  if (postmaster.forbidden.has(domain)) {
    return googleError(403, "PERMISSION_DENIED");
  }
  const registered = postmaster.registered.get(domain);
  if (registered === undefined) {
    return googleError(404, "NOT_FOUND");
  }
  return route.verified && !registered.verified
    ? googleError(403, "PERMISSION_DENIED")
    : registered;
};

export const handlePostmaster = (
  postmaster: PostmasterState,
  grant: Grant | undefined,
  request: Request,
  url: URL
): Promise<Response> => {
  if (url.pathname === "/v2/domains" && request.method === "POST") {
    return createDomain(postmaster, grant, request);
  }
  const match = DOMAIN_PATH.exec(url.pathname);
  const route = match
    ? DOMAIN_ROUTES[`${request.method} ${match[2] ?? ""}`]
    : undefined;
  if (!(match && route)) {
    return Promise.resolve(googleError(404, "NOT_FOUND"));
  }
  const domain = decodeURIComponent(match[1] ?? "");
  const registered = domainRefusal(postmaster, grant, route, domain);
  if (registered instanceof Response) {
    return Promise.resolve(registered);
  }
  return Promise.resolve(
    route.run({ domain, postmaster, registered, request })
  );
};
