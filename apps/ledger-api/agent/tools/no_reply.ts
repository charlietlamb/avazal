import { isChannel } from "eve/channels";
import { defineDynamic } from "eve/tools";
import { noReply } from "eve/tools/no_reply";
import turn from "../channels/turn";

export default defineDynamic((ctx) =>
  isChannel(ctx.channel, turn) ? noReply : null
);
