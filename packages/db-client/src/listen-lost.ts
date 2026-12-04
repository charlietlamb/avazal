import { Data } from "effect";

export class ListenLost extends Data.TaggedError("ListenLost")<{
  readonly cause: unknown;
  readonly queries: number;
}> {}
