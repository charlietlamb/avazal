import { Config, Option } from "effect";
import { LedgerJevConfig } from "../links/judge/link-judge-live";

export const AskConfig = Config.all({
  deriver: Config.boolean("LEDGER_ASK_DERIVER").pipe(Config.withDefault(true)),
  judge: LedgerJevConfig.pipe(Config.map(Option.isSome)),
  batch: Config.integer("LEDGER_ASK_BATCH").pipe(Config.withDefault(500)),
  threadCap: Config.integer("LEDGER_ASK_THREAD_CAP").pipe(
    Config.withDefault(5000)
  ),
});
export type AskConfig = Config.Config.Success<typeof AskConfig>;
