import { CurrentMember, type Member } from "@avazal/schema/principal";
import { Effect } from "effect";
import { answered } from "./chat-errors";

export const answerForMember =
  (api: string) =>
  <A, E, R>(
    operation: string,
    annotations: Readonly<Record<string, unknown>>,
    run: (member: Member) => Effect.Effect<A, E, R>
  ) =>
    Effect.flatMap(CurrentMember, run).pipe(
      answered(`${api}.${operation}`),
      Effect.annotateLogs(annotations)
    );
