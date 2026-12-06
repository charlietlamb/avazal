import { Config } from "effect";

export const AskConfig = Config.all({
  deriver: Config.boolean("LEDGER_ASK_DERIVER").pipe(Config.withDefault(true)),
  judge: Config.boolean("LEDGER_ASK_JUDGE").pipe(Config.withDefault(false)),
  batch: Config.integer("LEDGER_ASK_BATCH").pipe(Config.withDefault(500)),
  threadCap: Config.integer("LEDGER_ASK_THREAD_CAP").pipe(
    Config.withDefault(5000)
  ),
});
export type AskConfig = Config.Config.Success<typeof AskConfig>;
