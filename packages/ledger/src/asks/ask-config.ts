import { jevConfig } from "@avazal/jev/jev-live";
import { Config, Option } from "effect";
import { LEDGER_JEV } from "../links/judge/link-judge-live";

export const AskJevConfig = Config.option(jevConfig(LEDGER_JEV));

export const AskConfig = Config.all({
  deriver: Config.boolean("LEDGER_ASK_DERIVER").pipe(Config.withDefault(true)),
  judge: AskJevConfig.pipe(Config.map(Option.isSome)),
  batch: Config.integer("LEDGER_ASK_BATCH").pipe(Config.withDefault(500)),
  threadCap: Config.integer("LEDGER_ASK_THREAD_CAP").pipe(
    Config.withDefault(5000)
  ),
});
export type AskConfig = Config.Config.Success<typeof AskConfig>;
