import { Effect, Option } from "effect";
import { KindUnsupported, SourceNotFound } from "../../intake/intake-errors";
import { IntakeStore } from "../../intake/store/intake-store";
import type { SourceRecord } from "../../intake/store/source-record";
import { AdminRequired, PersonRequired } from "../../schema/api-errors";
import type { CallerShape } from "../caller";
import { connectedKind } from "./source-connectors";

export const notFound = new SourceNotFound({
  hint: "List your sources with sources.list",
});

export const unsupported = (hint: string) => new KindUnsupported({ hint });

export const found = <A>(lookup: Option.Option<A>) =>
  Option.match(lookup, {
    onNone: () => Effect.fail(notFound),
    onSome: Effect.succeed,
  });

type Reader = Pick<CallerShape, "orgId" | "person">;

export const readableBy =
  (caller: Reader) => (source: Pick<SourceRecord, "privateTo">) =>
    source.privateTo === undefined || source.privateTo === caller.person;

export const sourceOf = (caller: Reader, id: string) =>
  Effect.flatMap(IntakeStore, (store) =>
    Effect.flatMap(store.source(caller.orgId, id, true), (lookup) =>
      found(Option.filter(lookup, readableBy(caller)))
    )
  );

export const connectedOf = (source: SourceRecord, hint: string) =>
  Option.match(connectedKind(source.kind), {
    onNone: () => Effect.fail(unsupported(hint)),
    onSome: Effect.succeed,
  });

export const requireAdmin = (caller: CallerShape) =>
  caller.role === "member"
    ? Effect.fail(
        new AdminRequired({
          hint: "Only an organization admin can change what a connected source records.",
        })
      )
    : Effect.void;

export const requireManager = (
  caller: CallerShape,
  source: Pick<SourceRecord, "privateTo">
) => (source.privateTo === undefined ? requireAdmin(caller) : Effect.void);

export const requireAdminSession = (caller: CallerShape) =>
  caller.credential === "session"
    ? requireAdmin(caller)
    : Effect.fail(
        new PersonRequired({
          hint: "Only a signed-in admin can do this, from Sources in the Avazal web app.",
        })
      );
