import { ChatRejected } from "@avazal/schema/chat-api";
import { Option, Schema } from "effect";
import { ApiError } from "@/lib/api";

const decodeRejected = Schema.decodeUnknownOption(ChatRejected);
const TRAILING_PERIOD = /\.$/;

export const rejectionReason = (error: unknown): string | null =>
  error instanceof ApiError
    ? Option.getOrNull(
        Option.map(decodeRejected(error.body), (rejected) =>
          rejected.reason.replace(TRAILING_PERIOD, "")
        )
      )
    : null;
