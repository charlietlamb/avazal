import { completeSession } from "./hard-agent";
import type { Refs } from "./hard-copy";
import { pushCommit } from "./hard-github";
import type { Plan } from "./hard-plan";
import { gitIdentities } from "./hard-roster";
import { choose, fill, hex, sample } from "./hard-sample";
import type { Shape } from "./hard-shape";
import type { Writer } from "./hard-writer";

export const workEvents = (
  plan: Plan,
  shape: Shape,
  write: Writer,
  refs: Refs,
  headRef: string
) => {
  const { n, book } = plan;
  const identity = choose(gitIdentities(), n, 67);
  return {
    session: shape.session
      ? completeSession(write, {
          at: shape.times.session,
          harness: sample(n, 66, 2) === 0 ? "codex" : "capy",
          id: hex(plan.id, 6),
          index: n,
          title:
            shape.session === "title-key"
              ? fill(choose(book.sessionTitleKey, n, 130), {
                  key: plan.ticketKey,
                })
              : choose(book.sessionPlain, n, 130),
          text: choose(book.sessionText, n, 131),
          ...(shape.session === "prUrl" ? { prUrl: refs.prUrl } : {}),
          ...(shape.session === "branch" ? { branch: headRef } : {}),
        })
      : undefined,
    commit: shape.commit
      ? pushCommit(write, {
          at: shape.times.commit,
          repo: plan.pull.repo,
          branch: headRef,
          actor: identity.actor,
          authorName: identity.name,
          authorEmail: identity.email,
          title: `Work in progress on ${plan.concept.slug.replaceAll("-", " ")}`,
        })
      : undefined,
  };
};
