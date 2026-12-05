import { Context } from "effect";

export class PublicOrigin extends Context.Tag("@avazal/ledger/PublicOrigin")<
  PublicOrigin,
  string
>() {}
