import type { Scenario } from "./scenarios-draft";

export const devConversation = {
  "prior-thread-parent": ({ link, post, pull, work }) => {
    const [patch] = pull(
      "layout",
      442,
      "Reserve toolbar space before fonts load"
    );
    const [sibling] = pull("layout", 443, "Increase toolbar icon contrast");
    const root = post(
      "rollout-review",
      `Could someone give this a final pass? ${patch.input.url}`,
      { by: "ela", benchContextOnly: true }
    );
    const initial = post("rollout-review", "I can check it during the break.", {
      root,
      by: "marin",
      benchContextOnly: true,
    });
    const reply = post(
      "rollout-review",
      "Looks good to me now. Shall we go ahead?",
      {
        root,
        by: "marin",
      }
    );
    work([sibling], "neighbor-pr");
    link(
      reply,
      "discusses",
      patch,
      work([patch, root, initial, reply]),
      "prior-thread-parent"
    );
  },
  "prior-channel-root": ({ link, post, pull, work }) => {
    const [patch, ...merge] = pull(
      "media",
      310,
      "Trim silence from voicemail exports",
      undefined,
      "merged"
    );
    const sibling = pull(
      "media",
      311,
      "Normalize voicemail export volume",
      undefined,
      "merged"
    );
    const history = post(
      "producer-desk",
      "For today's review, I only need a decision on removing the dead air at the start of downloaded voicemail.",
      { by: "tess", benchContextOnly: true }
    );
    const noise = post(
      "sound-mix",
      "For today's review, I need approval on leveling the loudness of downloaded voicemail.",
      { by: "luis", benchContextOnly: true }
    );
    const focus = post(
      "producer-desk",
      "I've heard enough. Ship that one if everyone agrees.",
      { by: "luis" }
    );
    const workId = work([patch, ...merge, history, focus]);
    link(focus, "discusses", patch, workId, "prior-channel-root");
    work([...sibling, noise]);
  },
  "prior-author-posts": ({ link, post, pull, work }) => {
    const [patch, ...merge] = pull(
      "freezer",
      64,
      "Hold freezer alarms during planned defrost",
      undefined,
      "merged"
    );
    const sibling = pull(
      "freezer",
      65,
      "Escalate freezer alarms during power failure",
      undefined,
      "merged"
    );
    const history = post(
      "facilities",
      "The freezer alarm should stay quiet during a scheduled defrost.",
      { by: "jon", benchContextOnly: true }
    );
    const corroboration = post(
      "night-crew",
      "The people on call shouldn't get paged for a maintenance thaw.",
      { by: "jon", benchContextOnly: true }
    );
    const noise = post(
      "night-crew",
      "If a freezer loses power, alert the floor supervisor too.",
      { by: "nora", benchContextOnly: true }
    );
    const focus = post(
      "triage",
      "Can someone take the one I was just talking about?",
      { by: "jon" }
    );
    const workId = work([patch, ...merge, history, corroboration, focus]);
    link(focus, "discusses", patch, workId, "prior-author-posts");
    work([...sibling, noise]);
  },
} satisfies Record<string, Scenario>;
