import { agentHost } from "@avazal/ledger/agent/agent-host";
import { defineDynamic, defineInstructions } from "eve/instructions";
import { slackAskerOf } from "../lib/ledger-auth";

const formatIn = (timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone,
  });

const knownZone = (timeZone: string) => {
  try {
    formatIn(timeZone);
    return timeZone;
  } catch {
    return "UTC";
  }
};

export const nowIn = (now: Date, timeZone: string) => {
  const zone = knownZone(timeZone);
  const when = formatIn(zone).format(now);
  return `It is now ${when} in ${zone}, the asker's time zone. Read "today", "this week" and other relative dates in that zone, and give times in it.`;
};

export default defineDynamic(async (ctx) => {
  const auth = ctx.session.auth.current;
  if (!(ctx.turn && auth)) {
    return null;
  }
  const { teamId, userId } = slackAskerOf({
    type: auth.principalType,
    id: auth.principalId,
  });
  const zone = await ctx.memo(["zone", teamId, userId], () =>
    agentHost().timeZone(teamId, userId)
  );
  return defineInstructions({ content: nowIn(ctx.now, zone), role: "user" });
});
