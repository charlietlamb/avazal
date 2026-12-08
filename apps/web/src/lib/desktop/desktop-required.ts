import { Data } from "effect";

export class DesktopRequired extends Data.TaggedError("DesktopRequired")<{
  readonly message: string;
}> {}
