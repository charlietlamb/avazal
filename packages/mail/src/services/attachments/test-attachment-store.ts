import {
  makeTestBucket,
  type TestBucketShape,
} from "@avazal/testing/aws/test-bucket";
import { Context, Effect, Layer } from "effect";
import { AttachmentStore } from "./attachment-store";
import { s3AttachmentStore } from "./s3-attachment-store";

export class TestAttachmentBucket extends Context.Tag(
  "@avazal/mail/TestAttachmentBucket"
)<TestAttachmentBucket, TestBucketShape>() {}

const Resources = Layer.scoped(TestAttachmentBucket, makeTestBucket);

export const TestAttachmentStore = Layer.effect(
  AttachmentStore,
  Effect.flatMap(TestAttachmentBucket, ({ client, bucket }) =>
    s3AttachmentStore(client, bucket)
  )
).pipe(Layer.provideMerge(Resources));
