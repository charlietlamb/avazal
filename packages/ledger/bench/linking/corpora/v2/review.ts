import { existsSync, readdirSync, readFileSync } from "node:fs";
import { Schema } from "effect";
import { type PacketSet, packetDigests } from "./blind-packets";
import { GoldEdge, type Label } from "./label";
import type { V2Split } from "./spec";

const BLIND_FILE = /^blind-.+\.json$/u;
const FAMILIES = [
  ["claude-", "anthropic"],
  ["gpt-", "openai"],
  ["gemini-", "google"],
] as const;

const familyOf = (model: string) =>
  FAMILIES.find(([prefix]) => model.startsWith(prefix))?.[1];

const Blind = Schema.Struct({
  focal: Schema.String,
  verdict: Schema.Literal("link", "none", "ask"),
  targets: Schema.Array(GoldEdge),
  model: Schema.String,
  family: Schema.Literal("anthropic", "openai", "google"),
  packet: Schema.String,
  guide: Schema.optional(Schema.Literal("v2")),
  why: Schema.optional(Schema.String),
}).pipe(
  Schema.filter(
    ({ model, family }) =>
      familyOf(model) === family || `model ${model} is not in family ${family}`
  )
);
export type Blind = typeof Blind.Type;

const Resolved = Schema.Struct({ model: Schema.String, packet: Schema.String });

const Decision = Schema.Struct({
  focal: Schema.String,
  verdict: Schema.Literal("link", "none", "ask"),
  links: Schema.Array(GoldEdge),
  by: Schema.String,
  resolves: Schema.Array(Resolved),
});
export type Decision = typeof Decision.Type;

const PacketSetFile = Schema.Struct({
  kind: Schema.Literal("chat", "pr"),
  sample: Schema.Number.pipe(Schema.between(0, 1)),
  streams: Schema.Number.pipe(Schema.int(), Schema.positive()),
});

export type Digests = ReadonlyMap<string, ReadonlySet<string>>;

export const REPLY_GUIDE_PENDING =
  "reply labelled under guide v1; blind relabel under guide v2 pending";

const staleNote = (stale: readonly Blind[], current: ReadonlySet<string>) =>
  stale.length === 0
    ? ""
    : `; stale: ${stale.map(({ model, packet }) => `${model} on packet ${packet}`).join(", ")}; current packet ${[...current].join(", ") || "none"}; pending blind relabel`;

export const labelsDir = (split: V2Split) =>
  new URL(
    split === "dev" ? "labels/" : `held/${split}/labels/`,
    import.meta.url
  );

const readArray = <A, I>(
  schema: Schema.Schema<A, I>,
  url: URL
): readonly A[] =>
  existsSync(url)
    ? Schema.decodeUnknownSync(Schema.parseJson(Schema.Array(schema)))(
        readFileSync(url, "utf8")
      )
    : [];

export const decodeBlinds = Schema.decodeUnknownSync(
  Schema.parseJson(Schema.Array(Blind))
);

const readBlinds = (dir: URL) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => BLIND_FILE.test(name))
        .toSorted()
        .flatMap((name) =>
          decodeBlinds(readFileSync(new URL(name, dir), "utf8"))
        )
    : [];

const PR_OPENED = /^pr-\d+-opened$/u;

const edgeKeys = (edges: readonly GoldEdge[]) =>
  new Set(edges.map(({ to, rel }) => `${to}\n${rel}`));

const judged = (label: Label) => {
  if (!PR_OPENED.test(label.focal)) {
    return { verdict: label.verdict, links: label.links };
  }
  const links = label.links.filter(({ rel }) => rel === "implements");
  return { verdict: links.length > 0 ? "link" : "none", links };
};

const agrees = (label: Label, blind: Blind) => {
  const { verdict, links } = judged(label);
  const gold = edgeKeys(links);
  const picked = edgeKeys(blind.targets);
  return (
    verdict === blind.verdict &&
    gold.size === picked.size &&
    [...picked].every((key) => gold.has(key))
  );
};

const needsBlind = (label: Label) =>
  label.source === "generator" ||
  (PR_OPENED.test(label.focal) && judged(label).links.length > 0);

const checkDecision = (
  decision: Decision,
  visibleBefore: (target: string, focal: string) => boolean,
  blinds: readonly Blind[],
  digests: Digests
) => {
  const linked = decision.links.length > 0;
  if (linked !== (decision.verdict === "link")) {
    throw new Error(
      `adjudication of ${decision.focal}: verdict ${decision.verdict} with ${decision.links.length} links`
    );
  }
  const unseen = decision.links.filter(
    ({ to }) => !visibleBefore(to, decision.focal)
  );
  if (unseen.length > 0) {
    throw new Error(
      `adjudication of ${decision.focal}: ${unseen.map(({ to }) => to).join(", ")} not visible as of the focal`
    );
  }
  const current = digests.get(decision.focal) ?? new Set<string>();
  const cited = decision.resolves.map(({ model, packet }) =>
    blinds.find(
      (blind) =>
        blind.focal === decision.focal &&
        blind.model === model &&
        blind.packet === packet &&
        current.has(packet)
    )
  );
  const families = new Set(cited.map((blind) => blind?.family));
  const packets = new Set(decision.resolves.map(({ packet }) => packet));
  if (
    cited.length !== 2 ||
    cited.includes(undefined) ||
    families.size !== 2 ||
    packets.size !== 1
  ) {
    throw new Error(
      `adjudication of ${decision.focal}: must cite two current blind labels from different families on one packet`
    );
  }
  return decision;
};

const twoFamilyPackets = (bound: readonly Blind[]) =>
  [...new Set(bound.map(({ packet }) => packet))]
    .map((packet) => bound.filter((blind) => blind.packet === packet))
    .filter((same) => new Set(same.map(({ family }) => family)).size >= 2);

const confirmedBy = (label: Label, bound: readonly Blind[]) =>
  twoFamilyPackets(bound).some((same) =>
    same.every((blind) => agrees(label, blind))
  );

export const applyReview = (
  labels: readonly Label[],
  blinds: readonly Blind[],
  decisions: readonly Decision[],
  visibleBefore: (target: string, focal: string) => boolean,
  digests: Digests,
  replies: ReadonlySet<string> = new Set()
): Label[] => {
  const counted = blinds.filter(
    ({ focal, guide }) => !replies.has(focal) || guide === "v2"
  );
  const decided = new Map(
    decisions.map((decision) => [
      decision.focal,
      checkDecision(decision, visibleBefore, counted, digests),
    ])
  );
  const review = (label: Label): Label => {
    const decision = decided.get(label.focal);
    if (decision) {
      return {
        ...label,
        verdict: decision.verdict,
        links: decision.links,
        source: "adjudicated",
        confidence: 1,
        status: "gold",
        note: `adjudicated by ${decision.by}`,
      };
    }
    if (label.status !== "gold") {
      return label;
    }
    const current = digests.get(label.focal) ?? new Set<string>();
    const mine = blinds.filter(({ focal }) => focal === label.focal);
    const bound = counted.filter(
      ({ focal, packet }) => focal === label.focal && current.has(packet)
    );
    const stale = mine.filter(({ packet }) => !current.has(packet));
    const against = bound.filter((blind) => !agrees(label, blind));
    if (against.length > 0) {
      return {
        ...label,
        status: "disputed",
        note: against
          .map(
            ({ model, verdict, targets, why }) =>
              `${model}: ${verdict} ${targets.map(({ to, rel }) => `${rel} ${to}`).join(", ")} (${why ?? ""})`
          )
          .join("; "),
      };
    }
    if (!needsBlind(label)) {
      return label;
    }
    if (!confirmedBy(label, bound)) {
      return {
        ...label,
        status: "disputed",
        note: `${bound.length} bound blind labels from ${new Set(bound.map(({ family }) => family)).size} families on a current packet, ${stale.length} stale or unbound${staleNote(stale, current)}`,
      };
    }
    return label.source === "generator"
      ? {
          ...label,
          source: "generator+llm",
          confidence: label.verdict === "ask" ? 0.8 : 0.95,
        }
      : label;
  };
  const underGuideV1 = (focal: string) =>
    replies.has(focal) &&
    twoFamilyPackets(
      counted.filter(
        (blind) =>
          blind.focal === focal && digests.get(focal)?.has(blind.packet)
      )
    ).length === 0;
  return labels.map((label) => {
    const out = review(label);
    return underGuideV1(label.focal)
      ? {
          ...out,
          note: [out.note, REPLY_GUIDE_PENDING]
            .filter((part) => part !== undefined)
            .join("; "),
        }
      : out;
  });
};

export const reviewed = (
  split: V2Split,
  labels: readonly Label[],
  inputs: Parameters<typeof packetDigests>[0],
  visibleBefore: (target: string, focal: string) => boolean
) => {
  const dir = labelsDir(split);
  const sets: readonly PacketSet[] = readArray(
    PacketSetFile,
    new URL("packet-sets.json", dir)
  );
  const digests = packetDigests(inputs, labels, sets);
  const replies = new Set(
    inputs
      .filter(({ data }) => typeof data?.threadTs === "string")
      .map(({ idempotencyKey }) => idempotencyKey)
  );
  return {
    digests,
    labels: applyReview(
      labels,
      readBlinds(dir),
      readArray(Decision, new URL("adjudication.json", dir)),
      visibleBefore,
      digests,
      replies
    ),
  };
};
