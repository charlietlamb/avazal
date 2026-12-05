import { Effect } from "effect";
import type { OrgRun } from "../../../../src/links/extract";
import type { JudgeError } from "../../../../src/links/judge";
import type { LinkInput } from "../../../../src/links/link-input";
import { runsOf } from "../../../../src/links/linker-runs";
import type { EmbedError, LinkEmbedder } from "../../../../src/links/semantic";
import { subjectKind } from "../../../../src/links/subject-kind";
import type {
  AsOfView,
  JevClient,
  LinkApproach,
  LinkDecision,
} from "../../arena/contract";
import { cuesOf } from "./cues";
import { itemsOf } from "./items";
import { judge, judgeParts, type Kind, type Verdict } from "./judge";
import { linksOf, type Pick, traced } from "./links";
import { partsOf } from "./parts";
import { type Ranked, shortlist } from "./shortlist";
import { cuesSplit } from "./split";
import { type Unit, unitOf } from "./unit";

export interface TrailConfig {
  readonly bar: number;
  readonly channelDays: number;
  readonly devFit?: { readonly ticketBar: number };
  readonly inherit: boolean;
  readonly judged: boolean;
  readonly keep: number;
  readonly partKeep: number;
}

interface Context {
  readonly config: TrailConfig;
  readonly jev: JevClient;
  readonly run: OrgRun;
  readonly view: AsOfView;
}

const judgedKind = (
  focal: LinkInput,
  { devFit }: TrailConfig
): Kind | undefined => {
  const kind = subjectKind(focal.subject);
  if (kind === "pr" || (kind === "ticket" && devFit)) {
    return kind;
  }
  return kind === "message" || kind === "session" ? "message" : undefined;
};

const inputOf = (view: AsOfView, subject: string) =>
  view.events.find((input) => input.subject === subject);

const cueTargets = (run: OrgRun, view: AsOfView, subjects: readonly string[]) =>
  subjects.flatMap((subject) => {
    const input = inputOf(view, subject);
    return input ? cuesOf(run, input).map(({ target }) => target) : [];
  });

const pickOf = (bar: number, verdict: Verdict): Pick | undefined => {
  const best = verdict.scores.reduce((top, row) => (row.p > top.p ? row : top));
  return best.p > verdict.none && best.p >= bar
    ? {
        target: best.anchor,
        confidence: best.p,
        evidence: [
          `judge:${best.p.toFixed(3)}`,
          `none:${verdict.none.toFixed(3)}`,
        ],
      }
    : undefined;
};

const traceOf = (ranked: readonly Ranked[]) =>
  ranked.flatMap(({ item, score }) =>
    item.members.map(({ subject }) =>
      traced(subject, Math.min(1, score), [`shortlist:${score.toFixed(3)}`])
    )
  );

const merged = (lists: readonly (readonly Ranked[])[]) => [
  ...new Map(
    lists.flat().map((ranked) => [ranked.item.anchor, ranked] as const)
  ).values(),
];

const listed = (
  { run, view, jev, config }: Context,
  focal: LinkInput,
  unit: Unit,
  parts: readonly string[]
) =>
  Effect.gen(function* () {
    const items = itemsOf(run.state.index, view, focal);
    const ranked = merged(
      yield* Effect.forEach(parts, (part) =>
        shortlist(
          { ...unit, focal: part, context: [] },
          items,
          config.partKeep,
          new Set()
        )
      )
    );
    if (!ranked.length) {
      return [];
    }
    const verdicts = yield* judgeParts(jev, unit, parts, ranked);
    const picks = verdicts.flatMap(
      (verdict) => pickOf(config.bar, verdict) ?? []
    );
    return [
      ...traceOf(ranked),
      ...linksOf(focal.subject, [
        ...new Map(picks.map((pick) => [pick.target, pick])).values(),
      ]),
    ];
  });

const single = (
  { run, view, jev, config }: Context,
  focal: LinkInput,
  unit: Unit,
  kind: Kind,
  soft: ReadonlySet<string>
) =>
  Effect.gen(function* () {
    const pinned = new Set([
      ...soft,
      ...cueTargets(run, view, [
        ...(unit.reply ? [unit.root] : []),
        ...unit.channelRoots,
      ]),
    ]);
    const ranked = yield* shortlist(
      unit,
      itemsOf(run.state.index, view, focal),
      config.keep,
      pinned
    );
    if (!(config.judged && ranked.length)) {
      return traceOf(ranked);
    }
    const bar =
      kind === "ticket" && config.devFit ? config.devFit.ticketBar : config.bar;
    const pick = pickOf(bar, yield* judge(jev, kind, unit, ranked));
    return [...traceOf(ranked), ...linksOf(focal.subject, pick ? [pick] : [])];
  });

const live = (decisions: readonly LinkDecision[]) =>
  decisions.filter(({ abstain }) => !abstain);

type Decided = Effect.Effect<
  readonly LinkDecision[],
  JudgeError | EmbedError,
  LinkEmbedder
>;

const decideIn = (context: Context, focal: LinkInput): Decided =>
  Effect.gen(function* () {
    const fit = Boolean(context.config.devFit);
    const { structural, links, soft } = cuesSplit(context.run, focal, fit);
    const settled =
      fit && subjectKind(focal.subject) === "pr" && structural.length > 0;
    return [
      ...structural,
      ...(settled ? links : yield* decideLinks(context, focal, links, soft)),
    ];
  });

const decideLinks = (
  context: Context,
  focal: LinkInput,
  links: readonly LinkDecision[],
  soft: ReadonlySet<string>
): Decided =>
  Effect.gen(function* () {
    const kind = judgedKind(focal, context.config);
    if (links.length || !kind) {
      return links;
    }
    const unit = unitOf(
      focal,
      context.view,
      context.config.channelDays,
      Boolean(context.config.devFit)
    );
    const root = unit.reply ? inputOf(context.view, unit.root) : undefined;
    if (context.config.inherit && context.config.judged && root) {
      const above = live(yield* decideIn(context, root));
      if (above.length > 1) {
        return [];
      }
      if (above.length === 1 && above[0]) {
        return linksOf(focal.subject, [
          {
            target: above[0].target,
            confidence: above[0].confidence,
            evidence: [`thread:${unit.root}`],
          },
        ]);
      }
    }
    const parts = kind === "message" ? partsOf(unit.focal) : [];
    return context.config.judged && parts.length
      ? yield* listed(context, focal, unit, parts)
      : yield* single(context, focal, unit, kind, soft);
  });

export const trail = (name: string, config: TrailConfig): LinkApproach => ({
  name,
  version: `trail-3:${JSON.stringify(config)}`,
  decide: (focal, view, jev) =>
    Effect.gen(function* () {
      const run = runsOf(view.events, { members: view.members }).get(
        view.orgId
      );
      return run ? yield* decideIn({ run, view, jev, config }, focal) : [];
    }),
});
