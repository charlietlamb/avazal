import { Effect } from "effect";
import type { OrgRun } from "../../../../src/links/extract";
import type { LinkInput } from "../../../../src/links/link-input";
import { runsOf } from "../../../../src/links/linker-runs";
import { subjectKind } from "../../../../src/links/subject-kind";
import type { AsOfView, JevClient, LinkApproach } from "../../arena/contract";
import { cuesOf } from "./cues";
import { itemsOf } from "./items";
import { judge } from "./judge";
import { linksOf, traced } from "./links";
import { shortlist } from "./shortlist";
import { unitOf } from "./unit";

export interface TrailConfig {
  readonly bar: number;
  readonly judged: boolean;
  readonly keep: number;
}

const judgedKind = (focal: LinkInput) => {
  const kind = subjectKind(focal.subject);
  if (kind === "pr") {
    return "pr";
  }
  return kind === "message" || kind === "session" ? "message" : undefined;
};

const SOFT = /\/pr-number$/u;

const cuesSplit = (run: OrgRun, focal: LinkInput) => {
  const found = cuesOf(run, focal);
  const chat = subjectKind(focal.subject) === "message";
  const soft = found.filter(({ method }) => chat && SOFT.test(method));
  const firm = found.filter((cue) => !soft.includes(cue));
  return {
    soft: new Set(soft.map(({ target }) => target)),
    links: linksOf(
      focal.subject,
      firm.map(({ target, method }) => ({
        target,
        confidence: 1,
        evidence: [`cue:${method}`],
      }))
    ),
  };
};

const rootCues = (run: OrgRun, view: AsOfView, root: string) => {
  const input = view.events.find(({ subject }) => subject === root);
  return new Set(input ? cuesOf(run, input).map(({ target }) => target) : []);
};

const semantic = (
  run: OrgRun,
  focal: LinkInput,
  view: AsOfView,
  jev: JevClient,
  kind: "message" | "pr",
  config: TrailConfig,
  soft: ReadonlySet<string>
) =>
  Effect.gen(function* () {
    const unit = unitOf(focal, view);
    const pinned = new Set([
      ...soft,
      ...(unit.reply ? rootCues(run, view, unit.root) : []),
    ]);
    const ranked = yield* shortlist(
      unit,
      itemsOf(run.state.index, view, focal),
      config.keep,
      pinned
    );
    const trace = ranked.flatMap(({ item, score }) =>
      item.members.map(({ subject }) =>
        traced(subject, Math.min(1, score), [`shortlist:${score.toFixed(3)}`])
      )
    );
    if (!(config.judged && ranked.length)) {
      return trace;
    }
    const verdict = yield* judge(jev, kind, unit, ranked);
    const best = verdict.scores.reduce((top, row) =>
      row.p > top.p ? row : top
    );
    const chosen = best.p > verdict.none && best.p >= config.bar;
    return [
      ...trace,
      ...(chosen
        ? linksOf(focal.subject, [
            {
              target: best.anchor,
              confidence: best.p,
              evidence: [
                `judge:${best.p.toFixed(3)}`,
                `none:${verdict.none.toFixed(3)}`,
              ],
            },
          ])
        : []),
    ];
  });

export const trail = (name: string, config: TrailConfig): LinkApproach => ({
  name,
  version: `trail-2:${JSON.stringify(config)}`,
  decide: (focal, view, jev) =>
    Effect.gen(function* () {
      const run = runsOf(view.events, { members: view.members }).get(
        view.orgId
      );
      if (!run) {
        return [];
      }
      const { links, soft } = cuesSplit(run, focal);
      const kind = judgedKind(focal);
      return links.length || !kind
        ? links
        : yield* semantic(run, focal, view, jev, kind, config, soft);
    }),
});
