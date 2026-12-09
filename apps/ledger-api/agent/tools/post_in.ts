import { isChannel } from "eve/channels";
import { defineDynamic, defineTool } from "eve/tools";
import turn from "../channels/turn";
import { postInSpec } from "../lib/trigger-turn";

const postIn = defineTool({
  ...postInSpec,
  availableInSubagents: false,
  endsTurn: true,
  execute: () => "Avazal will post in those channels.",
});

export default defineDynamic((ctx) =>
  isChannel(ctx.channel, turn) ? postIn : null
);
