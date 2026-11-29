import type { AskAction } from "@avazal/schema/agents/runs/events";
import type { Member } from "@avazal/schema/principal";
import {
  AgentAuthentication,
  KeyRequired,
} from "@avazal/schema/public/agent-authentication";
import {
  operationNamed,
  type PublicOperation,
} from "@avazal/schema/public/catalog";
import { HttpServerRequest } from "@effect/platform";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { INTERNAL_ORIGIN } from "./internal-api";

class PersonCallFailed extends Schema.TaggedError<PersonCallFailed>()(
  "PersonCallFailed",
  { tool: Schema.String, status: Schema.Number, body: Schema.String }
) {}

class PersonCalls extends Context.Tag("@avazal/server/PersonCalls")<
  PersonCalls,
  {
    readonly call: (
      member: Member,
      action: AskAction
    ) => Effect.Effect<unknown, PersonCallFailed>;
  }
>() {}

const callers = new WeakMap<Request, Member>();

const notPerson = () =>
  new KeyRequired({ message: "Only an in-process person call reaches here." });

export const PersonAuthenticationLive = Layer.succeed(
  AgentAuthentication,
  Effect.flatMap(HttpServerRequest.HttpServerRequest, ({ source }) =>
    Option.match(
      Option.fromNullable(
        source instanceof Request ? callers.get(source) : undefined
      ),
      { onNone: () => Effect.fail(notPerson()), onSome: Effect.succeed }
    )
  ).pipe(Effect.withSpan("PersonAuthentication"))
);

const decodeBody = Schema.decodeUnknownOption(Schema.parseJson());

const personOperation = (
  member: Member,
  tool: string
): Effect.Effect<PublicOperation, PersonCallFailed> =>
  Option.match(operationNamed(tool), {
    onNone: () =>
      Effect.fail(
        new PersonCallFailed({ tool, status: 404, body: "unknown operation" })
      ),
    onSome: (operation) =>
      member.agent === undefined
        ? Effect.succeed(operation)
        : Effect.fail(
            new PersonCallFailed({
              tool,
              status: 403,
              body: "only a person's click is a person call",
            })
          ),
  });

export const personCalls = (handler: (request: Request) => Promise<Response>) =>
  PersonCalls.of({
    call: (member, action) =>
      personOperation(member, action.tool).pipe(
        Effect.flatMap((operation) =>
          Effect.gen(function* () {
            const request = new Request(`${INTERNAL_ORIGIN}${operation.path}`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(action.input),
            });
            callers.set(request, member);
            const response = yield* Effect.promise(() => handler(request));
            const body = yield* Effect.promise(() => response.text());
            if (!response.ok) {
              return yield* new PersonCallFailed({
                tool: action.tool,
                status: response.status,
                body,
              });
            }
            return Option.getOrElse(decodeBody(body), () => body);
          })
        ),
        Effect.withSpan("PersonCalls.call"),
        Effect.annotateLogs({ tool: action.tool })
      ),
  });
