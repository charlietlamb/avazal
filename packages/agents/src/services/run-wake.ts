import { makeWake, type Wake } from "@avazal/db/wake";
import { Context, Layer } from "effect";

export class RunWake extends Context.Tag("@avazal/agents/RunWake")<
  RunWake,
  Wake
>() {}

export const RunWakeLive = Layer.effect(RunWake, makeWake);
