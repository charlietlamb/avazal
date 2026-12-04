import { Config, Context, Layer, Option } from "effect";
import type { EdgeTier, LinkMethod, LinkRel } from "./link";

export const clusterRels: ReadonlySet<LinkRel> = new Set([
  "fixes",
  "refs",
  "reply_to",
  "child_of",
  "merged_as",
  "from",
  "discusses",
  "implements",
]);

export const sharedRels: ReadonlySet<LinkRel> = new Set([
  "ships",
  "contains",
  "touches",
]);

export const methodPriors: Readonly<Record<LinkMethod, number>> = {
  "closing-word": 0.99,
  "magic-word": 0.98,
  "title-key": 0.98,
  "branch-key": 0.97,
  branch: 0.95,
  url: 0.97,
  key: 0.95,
  "pr-number": 0.5,
  thread: 0.999,
  "subject-path": 0.999,
  sha: 0.99,
  "session-payload": 0.99,
  account: 1,
  "verified-email": 0.99,
  human: 1,
  score: 0,
  judge: 0,
  "work-cluster": 0,
};

export const mentionPriors: Readonly<Partial<Record<LinkMethod, number>>> = {
  url: 0.98,
  key: 0.76,
  "pr-number": 0.5,
};

export const priorOf = (method: LinkMethod, rel: LinkRel) =>
  rel === "mentions" ? (mentionPriors[method] ?? 0.5) : methodPriors[method];

export interface LinkPolicyShape {
  readonly abstainBelow: number;
  readonly acceptMargin: number;
  readonly autoAcceptAbove: Option.Option<number>;
  readonly judgeBatch: number;
  readonly judgeBelow: number;
  readonly suggestAbove: number;
}

export class LinkPolicy extends Context.Tag("@avazal/ledger/LinkPolicy")<
  LinkPolicy,
  LinkPolicyShape
>() {}

export const defaultPolicy: LinkPolicyShape = {
  abstainBelow: 0.08,
  acceptMargin: 0.6,
  judgeBelow: 0.92,
  suggestAbove: 0.5,
  autoAcceptAbove: Option.none(),
  judgeBatch: 4,
};

export const LinkPolicyDefault = Layer.succeed(LinkPolicy, defaultPolicy);

const numberOr = (name: string, fallback: number) =>
  Config.number(name).pipe(Config.withDefault(fallback));

export const LinkPolicyLive = Layer.effect(
  LinkPolicy,
  Config.all({
    abstainBelow: numberOr(
      "LEDGER_LINK_ABSTAIN_BELOW",
      defaultPolicy.abstainBelow
    ),
    acceptMargin: numberOr(
      "LEDGER_LINK_ACCEPT_MARGIN",
      defaultPolicy.acceptMargin
    ),
    judgeBelow: numberOr("LEDGER_LINK_JUDGE_BELOW", defaultPolicy.judgeBelow),
    suggestAbove: numberOr(
      "LEDGER_LINK_SUGGEST_ABOVE",
      defaultPolicy.suggestAbove
    ),
    autoAcceptAbove: Config.option(
      Config.number("LEDGER_LINK_AUTO_ACCEPT_ABOVE")
    ),
    judgeBatch: Config.integer("LEDGER_LINK_JUDGE_BATCH").pipe(
      Config.withDefault(defaultPolicy.judgeBatch)
    ),
  })
);

const trustedTiers: ReadonlySet<EdgeTier> = new Set([
  "verified",
  "asserted",
  "extracted",
  "confirmed",
]);

export interface TieredLink {
  readonly confidence: number;
  readonly rel: LinkRel;
  readonly tier: EdgeTier;
}

export const isTrusted = (policy: LinkPolicyShape, link: TieredLink) =>
  link.rel !== "mentions" &&
  (trustedTiers.has(link.tier) ||
    (link.tier === "inferred" &&
      Option.exists(policy.autoAcceptAbove, (bar) => link.confidence >= bar)));

export const bridges = (policy: LinkPolicyShape, link: TieredLink) =>
  clusterRels.has(link.rel) && isTrusted(policy, link);

export const follows = (policy: LinkPolicyShape, link: TieredLink) =>
  (clusterRels.has(link.rel) || sharedRels.has(link.rel)) &&
  isTrusted(policy, link);
