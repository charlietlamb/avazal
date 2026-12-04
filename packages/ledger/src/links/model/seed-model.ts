import { Schema } from "effect";
import type { RelationClass } from "../../schema/relation";
import { LinkModel } from "./link-model";
import { behaviourOf } from "./relations";
import { seed } from "./seed";

export const seedModel = Schema.decodeUnknownSync(LinkModel)(seed);

export const relationClass = (rel: string): RelationClass =>
  behaviourOf(seedModel, rel);
