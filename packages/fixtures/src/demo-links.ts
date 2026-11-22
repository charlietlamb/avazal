import { makeId } from "@avazal/schema/ids/make-id";
import { Effect, Random } from "effect";
import { REQUESTS, type RequestKey } from "./story";

export const seededBy = (key: string) => Effect.withRandom(Random.make(key));

const firstId = <const Prefix extends "doc" | "mthr">(
  prefix: Prefix,
  key: string
) => Effect.runSync(makeId(prefix).pipe(seededBy(key)));

export const requestThreadKey = (request: RequestKey) => `request:${request}`;

export const prdKey = (slug: string) => `prd:${slug}`;

export const requestThreadPath = (request: RequestKey) =>
  `/o/${firstId("mthr", requestThreadKey(request))}`;

export const prdPath = (slug: string) => `/o/${firstId("doc", prdKey(slug))}`;

export const PRD_SLUGS = [
  ...new Set(
    Object.values(REQUESTS).flatMap((request) =>
      "prd" in request ? [request.prd] : []
    )
  ),
];
