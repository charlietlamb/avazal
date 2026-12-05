import { Effect } from "effect";
import { runsOf } from "../../../../src/links/linker-runs";
import type { LinkApproach } from "../../arena/contract";
import { cuesOf } from "./cues";
import { linksOf } from "./links";

const VERSION = "trail-1";

const cues: LinkApproach = {
  name: "trail-cues",
  version: VERSION,
  decide: (focal, view) =>
    Effect.sync(() => {
      const run = runsOf(view.events, { members: view.members }).get(
        view.orgId
      );
      return run
        ? linksOf(
            focal.subject,
            cuesOf(run, focal).map(({ target, method }) => ({
              target,
              confidence: 1,
              evidence: [`cue:${method}`],
            }))
          )
        : [];
    }),
};

export const variants: Readonly<Record<string, LinkApproach>> = { cues };

export default cues;
