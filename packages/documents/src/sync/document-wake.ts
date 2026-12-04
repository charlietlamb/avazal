import { makeWake, type Wake } from "@avazal/db-client/wake";
import { Context, Effect, Layer } from "effect";

export class DocumentWake extends Context.Tag("@avazal/documents/Wake")<
  DocumentWake,
  { readonly operations: Wake; readonly refresh: Wake }
>() {}

export const DocumentWakeLive = Layer.effect(
  DocumentWake,
  Effect.all({ operations: makeWake, refresh: makeWake })
);
