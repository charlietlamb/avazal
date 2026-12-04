import { type Refs, threadOf } from "./hard-copy";
import type { Plan } from "./hard-plan";
import { guestSlack, slackOf } from "./hard-roster";
import { sample } from "./hard-sample";
import type { Shape } from "./hard-shape";
import { postSlack, slackTs } from "./hard-slack";
import { HOT_ORG } from "./hard-world";
import type { Writer } from "./hard-writer";

export const threadEvents = (
  plan: Plan,
  shape: Shape,
  write: Writer,
  refs: Refs
) => {
  const { n, world, author } = plan;
  const place = { team: world.slackTeam, channel: plan.channel };
  const { root, replies } = threadOf(plan, shape, refs);
  const rootSeq = n * 32;
  const rootTs = slackTs(shape.times.root, rootSeq);
  const reviewer =
    world.org === HOT_ORG && sample(n, 48, 100) < 10
      ? guestSlack()
      : slackOf(plan.reviewer);
  return {
    rootTs,
    root: postSlack(write, place, {
      kind: "thread-root",
      at: shape.times.root,
      seq: rootSeq,
      author: slackOf(author),
      text: root.text,
      files: root.files,
    }),
    replies: replies.map((message, index) =>
      postSlack(write, place, {
        kind: `thread-reply-${index}`,
        at: shape.times.replies[index] as number,
        seq: rootSeq + 1 + index,
        rootTs,
        author: message.by === "author" ? slackOf(author) : reviewer,
        text: message.text,
      })
    ),
  };
};
