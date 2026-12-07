import type { EventView } from "@/ledger/api/contract/event";

const DEPLOY =
  /^(?:github\.(?:deployment|preview)|(?:vercel|slack)\.deployment)\./;
const SUCCEEDED = new Set([
  "github.deployment.success",
  "github.preview.success",
  "vercel.deployment.succeeded",
  "slack.deployment.succeeded",
]);
const STAGING = /^stag(?:e|ing)\b/i;
const PRODUCTION = /^prod(?:uction)?(?![a-z])/i;

const DEPLOY_TIERS = ["Preview", "Staging", "Production"] as const;

type DeployTier = (typeof DEPLOY_TIERS)[number];

export interface ChainDeploy {
  readonly targets: number;
  readonly tier: DeployTier;
  readonly url?: string;
}

export const isDeploy = ({ type }: EventView) => DEPLOY.test(type);

const environmentOf = ({ data }: EventView) =>
  String(data?.environment ?? data?.target ?? "");

const appOf = (event: EventView) =>
  `${String(event.data?.repo ?? event.data?.project ?? "")}:${environmentOf(event)}`;

const tierOf = (event: EventView): DeployTier => {
  const environment = environmentOf(event);
  if (
    event.type.startsWith("github.deployment.") ||
    PRODUCTION.test(environment)
  ) {
    return "Production";
  }
  return STAGING.test(environment) ? "Staging" : "Preview";
};

const rank = (event: EventView) => DEPLOY_TIERS.indexOf(tierOf(event));

export const chainDeploy = (
  items: readonly EventView[]
): ChainDeploy | undefined => {
  const live = items.filter(({ type }) => SUCCEEDED.has(type));
  if (live.length === 0) {
    return;
  }
  const furthest = Math.max(...live.map(rank));
  const reached = live.filter((event) => rank(event) === furthest);
  const url = reached.findLast((event) => event.url)?.url;
  return {
    tier: DEPLOY_TIERS[furthest] ?? "Preview",
    targets: new Set(reached.map(appOf)).size,
    ...(url ? { url } : {}),
  };
};
