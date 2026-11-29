import { CHAOS_BUGS, chaosSuite } from "../chaos";

chaosSuite("chaos-sync", ["partial-pages", "event-chaos", "storm"], {
  known: [
    {
      profile: "event-chaos",
      journey: "edit a message",
      report: CHAOS_BUGS.ownMessageNoActions,
    },
    {
      profile: "event-chaos",
      journey: "react to a message",
      report: CHAOS_BUGS.droppedEventsLate,
    },
    {
      profile: "event-chaos",
      journey: "search",
      report: CHAOS_BUGS.droppedEventsLate,
    },
    {
      profile: "storm",
      journey: "edit a message",
      report: CHAOS_BUGS.sendStuckConfirming,
    },
    {
      profile: "storm",
      journey: "react to a message",
      report: CHAOS_BUGS.writesNotRetried,
    },
    {
      profile: "storm",
      journey: "upload a file",
      report: CHAOS_BUGS.writesNotRetried,
    },
  ],
});
