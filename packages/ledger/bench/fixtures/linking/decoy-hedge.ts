import { describeDecoy } from "./decoy-describe";
import { assemble, type Built } from "./hard-built";
import type { ItemEvents } from "./hard-item-events";
import { conceptOf, type Plan } from "./hard-plan";
import { slackOf } from "./hard-roster";
import { choose, fill, sample } from "./hard-sample";
import { after, type Shape } from "./hard-shape";
import { postSlack } from "./hard-slack";
import { writerFor } from "./hard-writer";

export const hedgeDecoy = (
  plan: Plan,
  shape: Shape,
  parts: ItemEvents
): Built => {
  const { n, book, world, lead } = plan;
  const write = writerFor(world.org, `${plan.id}-decoy-hedge`);
  const pool = plan.category === "explicit-url" ? book.hedgeUrl : book.hedgeKey;
  const hedge = fill(choose(pool, n, 107), {
    url: parts.refs.prUrl,
    key: plan.ticketKey,
  });
  const other = conceptOf(book, plan.conceptIndex + 2);
  const root = postSlack(
    write,
    { team: world.slackTeam, channel: plan.channel },
    {
      kind: "thread-root",
      at: after(shape.times.root, 30 + sample(n, 109, 1400)),
      seq: n * 32 + 16,
      author: slackOf(lead),
      text: fill(choose(book.hedgeFrames, n, 108), { other: other.ask, hedge }),
    }
  );
  return assemble(
    describeDecoy(plan, "hedge", "hedged-mention", {
      thread: root.input.subject,
    }),
    [root],
    []
  );
};
