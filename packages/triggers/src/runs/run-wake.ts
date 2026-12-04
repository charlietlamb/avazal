import { makeWake, type Wake } from "@avazal/db-client/wake";
import { Context, Layer } from "effect";

export class RunWake extends Context.Tag("@avazal/triggers/RunWake")<
  RunWake,
  Wake
>() {}

export const RunWakeLive = Layer.effect(RunWake, makeWake);
