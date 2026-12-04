import type { Scenario } from "./scenarios-draft";

export const testConversation = {
  "prior-thread-parent": ({ link, post, pull, work }) => {
    const [task] = pull(
      "metering",
      411,
      "Credit surplus solar generation to tenants"
    );
    const [neighbor] = pull(
      "metering",
      419,
      "Estimate winter energy costs for tenants"
    );
    const start = post(
      "customer-escalations",
      `The account team needs a decision on ${task.input.url} before tomorrow's call.`,
      { by: "cora", benchContextOnly: true }
    );
    const firstReply = post(
      "customer-escalations",
      "I'll bring this to the afternoon review.",
      { root: start, by: "devin", benchContextOnly: true }
    );
    const follow = post(
      "customer-escalations",
      "Could you bump this above the others? They're asking for a date.",
      { root: start, by: "mina" }
    );
    work([neighbor], "neighbor-pr");
    link(
      follow,
      "discusses",
      task,
      work([task, start, firstReply, follow]),
      "prior-thread-parent"
    );
  },
  "prior-channel-root": ({ link, post, pull, work }) => {
    const [task, ...merge] = pull(
      "rail",
      26,
      "Preserve wheelchair reservations during timetable changes",
      undefined,
      "merged"
    );
    const neighbor = pull(
      "rail",
      29,
      "Update station accessibility maps",
      undefined,
      "merged"
    );
    const steer = post(
      "service-desk",
      "For the weekend roster, the hard blocker is passengers losing booked wheelchair spaces when we move departures.",
      { by: "andres", benchContextOnly: true }
    );
    const check = post(
      "service-desk",
      "Who can take the blocker from above before Monday?",
      { by: "jo" }
    );
    const later = post(
      "service-desk",
      "Next agenda item: swap in the new diagrams of step-free station entrances.",
      { by: "bea", benchContextOnly: true }
    );
    const workId = work([task, ...merge, steer, check]);
    link(check, "discusses", task, workId, "prior-channel-root");
    work([...neighbor, later]);
  },
  "prior-author-posts": ({ link, post, pull, work }) => {
    const [patch, ...merge] = pull(
      "studio",
      771,
      "Reopen drawings at their last zoom",
      undefined,
      "merged"
    );
    const neighbor = pull(
      "studio",
      772,
      "Reset drawing rotation before print",
      undefined,
      "merged"
    );
    const wrong = post(
      "planning",
      "For print, remove any rotation left over from editing before sending the page to the printer.",
      { by: "pavel", benchContextOnly: true }
    );
    const first = post(
      "illustration",
      "I want the canvas to open at the same magnification I was working at yesterday.",
      { by: "ruth", benchContextOnly: true }
    );
    const second = post(
      "desk-check",
      "Please check that reopening a drawing doesn't jump back to fit-to-window.",
      { by: "ruth", benchContextOnly: true }
    );
    const choice = post(
      "planning",
      "I can take mine this afternoon if that's still unclaimed.",
      { by: "ruth" }
    );
    const workId = work([patch, ...merge, first, second, choice]);
    link(choice, "discusses", patch, workId, "prior-author-posts");
    work([...neighbor, wrong]);
  },
} satisfies Record<string, Scenario>;
