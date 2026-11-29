import { CHAOS_BUGS, chaosSuite } from "../chaos";
import { SLACK, slackControl } from "../slack";

chaosSuite("chaos-scale", ["calm", "storm"], {
  known: [
    {
      profile: "calm",
      journey: "edit a message",
      report: CHAOS_BUGS.ownMessageNoActions,
    },
    {
      profile: "storm",
      journey: "edit a message",
      report: CHAOS_BUGS.sendStuckConfirming,
    },
  ],
  before: () =>
    slackControl("/generate", {
      seed: 72,
      member: SLACK.alice,
      users: 80,
      channels: 120,
      dms: 20,
      messagesPerChannel: 30,
      threadRate: 0.2,
      reactionRate: 0.3,
    }),
});
