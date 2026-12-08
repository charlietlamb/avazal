import {
  Context,
  Effect,
  Layer,
  Queue,
  Schema,
  type Scope,
  Stream,
} from "effect";

export class SlackSocketFailed extends Schema.TaggedError<SlackSocketFailed>()(
  "SlackSocketFailed",
  { reason: Schema.String }
) {}

export interface LiveSocket {
  readonly frames: Stream.Stream<string>;
  readonly send: (text: string) => Effect.Effect<void>;
}

export class SlackSocket extends Context.Tag("@avazal/desktop/SlackSocket")<
  SlackSocket,
  {
    readonly open: (
      url: string
    ) => Effect.Effect<LiveSocket, SlackSocketFailed, Scope.Scope>;
  }
>() {}

type Headers = Readonly<Record<string, string>>;

const openFailed = () => new SlackSocketFailed({ reason: "open" });

const connect = (
  url: string,
  headers: Headers,
  inbox: Queue.Queue<string | null>
) =>
  Effect.try({
    try: () => new WebSocket(url, { headers }),
    catch: openFailed,
  }).pipe(
    Effect.flatMap((socket) =>
      Effect.async<WebSocket, SlackSocketFailed>((resume) => {
        socket.addEventListener("message", (event) => {
          Queue.unsafeOffer(inbox, String(event.data));
        });
        socket.addEventListener("close", () => {
          Queue.unsafeOffer(inbox, null);
        });
        socket.addEventListener("open", () => resume(Effect.succeed(socket)), {
          once: true,
        });
        socket.addEventListener("error", () => resume(openFailed()), {
          once: true,
        });
        return Effect.sync(() => socket.close());
      })
    )
  );

export const slackSocketLayer = (
  headersFor: (url: string) => Promise<Headers>
) =>
  Layer.succeed(
    SlackSocket,
    SlackSocket.of({
      open: (url) =>
        Effect.gen(function* () {
          const headers = yield* Effect.tryPromise({
            try: () => headersFor(url),
            catch: () => new SlackSocketFailed({ reason: "session" }),
          });
          const inbox = yield* Queue.unbounded<string | null>();
          const socket = yield* Effect.acquireRelease(
            connect(url, headers, inbox),
            (open) => Effect.sync(() => open.close())
          );
          return {
            frames: Stream.fromQueue(inbox).pipe(
              Stream.takeWhile((frame): frame is string => frame !== null)
            ),
            send: (text) =>
              Effect.sync(() => {
                if (socket.readyState === WebSocket.OPEN) {
                  socket.send(text);
                }
              }),
          };
        }),
    })
  );
