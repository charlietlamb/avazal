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

export const sharedRels: ReadonlySet<LinkRel> = new Set(["ships", "contains"]);

export const methodPriors: Readonly<Partial<Record<LinkMethod, number>>> = {
  "closing-word": 0.99,
  "magic-word": 0.98,
  "title-key": 0.98,
  "branch-key": 0.97,
  url: 0.97,
  key: 0.95,
  "pr-number": 0.5,
};

export const priorOf = (method: LinkMethod, rel: LinkRel) =>
  rel === "mentions" ? 0.5 : (methodPriors[method] ?? 1);

export interface LinkPolicyShape {
  readonly abstainBelow: number;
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
  judgeBelow: 0.92,
  suggestAbove: 0.5,
  autoAcceptAbove: Option.none(),
  judgeBatch: 4,
};

export const LinkPolicyDefault = Layer.succeed(LinkPolicy, defaultPolicy);

export const LinkPolicyLive = Layer.effect(
  LinkPolicy,
  Config.all({
    abstainBelow: Config.number("LEDGER_LINK_ABSTAIN_BELOW").pipe(
      Config.withDefault(defaultPolicy.abstainBelow)
    ),
    judgeBelow: Config.number("LEDGER_LINK_JUDGE_BELOW").pipe(
      Config.withDefault(defaultPolicy.judgeBelow)
    ),
    suggestAbove: Config.number("LEDGER_LINK_SUGGEST_ABOVE").pipe(
      Config.withDefault(defaultPolicy.suggestAbove)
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

export const isTrusted = (
  policy: LinkPolicyShape,
  link: { readonly tier: EdgeTier; readonly confidence: number }
) =>
  trustedTiers.has(link.tier) ||
  (link.tier === "inferred" &&
    Option.exists(policy.autoAcceptAbove, (bar) => link.confidence >= bar));

export const bridges = (
  policy: LinkPolicyShape,
  link: {
    readonly tier: EdgeTier;
    readonly rel: LinkRel;
    readonly confidence: number;
  }
) => link.rel !== "mentions" && isTrusted(policy, link);
