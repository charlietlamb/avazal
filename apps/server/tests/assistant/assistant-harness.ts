import { AmbientJob } from "@avazal/ambient/domain/jobs";
import type { Session } from "@avazal/testing/auth-session";
import { TestQueue } from "@avazal/testing/aws/test-queue";
import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
} from "@aws-sdk/client-sqs";
import { Array as Arr, Effect, Schema } from "effect";

const decodeJob = Schema.decodeUnknownOption(Schema.parseJson(AmbientJob));

const receiveBatch = Effect.flatMap(TestQueue, (queue) =>
  Effect.promise(async () => {
    const { Messages = [] } = await queue.client.send(
      new ReceiveMessageCommand({
        QueueUrl: queue.queueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: 0,
      })
    );
    await Promise.all(
      Messages.map(({ ReceiptHandle }) =>
        queue.client.send(
          new DeleteMessageCommand({
            QueueUrl: queue.queueUrl,
            ReceiptHandle,
          })
        )
      )
    );
    return Messages;
  })
);

export const queuedJobs = Effect.map(
  Effect.iterate(
    { bodies: [] as readonly string[], done: false },
    {
      while: ({ done }) => !done,
      body: ({ bodies }) =>
        Effect.map(receiveBatch, (messages) => ({
          bodies: [...bodies, ...messages.map(({ Body }) => Body ?? "")],
          done: messages.length === 0,
        })),
    }
  ),
  ({ bodies }) => Arr.getSomes(bodies.map((body) => decodeJob(body)))
);

export const linkSlackConnect = (session: Session) =>
  Effect.promise(async () => {
    const started = await session.post("/api/auth/oauth2/link", {
      providerId: "slack-connect",
      callbackURL: "http://localhost:3005/chat",
    });
    const { url }: { readonly url: string } = await started.json();
    const consent = await fetch(url, { redirect: "manual" });
    const callback = new URL(consent.headers.get("location") ?? "");
    await session.get(`${callback.pathname}${callback.search}`);
  });
