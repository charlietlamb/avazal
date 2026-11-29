import { CHAOS_BUGS, chaosSuite } from "../chaos";

chaosSuite("chaos-errors", ["rate-limited", "flaky", "timeouts"], {
  known: [
    {
      profile: "rate-limited",
      journey: "edit a message",
      report: CHAOS_BUGS.writesNotRetried,
    },
    {
      profile: "rate-limited",
      journey: "react to a message",
      report: CHAOS_BUGS.writesNotRetried,
    },
    {
      profile: "rate-limited",
      journey: "upload a file",
      report: CHAOS_BUGS.writesNotRetried,
    },
    {
      profile: "flaky",
      journey: "send a message",
      report: CHAOS_BUGS.sendStuckConfirming,
    },
    {
      profile: "flaky",
      journey: "edit a message",
      report: CHAOS_BUGS.writesNotRetried,
    },
    {
      profile: "flaky",
      journey: "react to a message",
      report: CHAOS_BUGS.writesNotRetried,
    },
    {
      profile: "flaky",
      journey: "upload a file",
      report: CHAOS_BUGS.writesNotRetried,
    },
    {
      profile: "timeouts",
      journey: "edit a message",
      report: CHAOS_BUGS.ownMessageNoActions,
    },
    {
      profile: "timeouts",
      journey: "upload a file",
      report: CHAOS_BUGS.writesNotRetried,
    },
  ],
});
