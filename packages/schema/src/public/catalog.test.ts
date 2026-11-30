import { describe, expect, test } from "bun:test";
import { HttpApi } from "@effect/platform";
import {
  operationName,
  personTools,
  publicOperations,
  triggerTools,
} from "./catalog";
import { PublicApi } from "./public-api";

const endpointPaths = () => {
  const paths: string[] = [];
  HttpApi.reflect(PublicApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      paths.push(endpoint.path);
    },
  });
  return paths;
};

describe("public catalog", () => {
  test("every endpoint has its own operation name", () => {
    const names = endpointPaths().map(operationName);
    expect(new Set(names).size).toBe(names.length);
    expect(
      publicOperations()
        .map(({ name }) => name)
        .toSorted()
    ).toEqual(names.toSorted());
  });

  test("BD-013 asks_decide answers a run's ask in the app", () => {
    expect(
      publicOperations().find(({ name }) => name === "asks_decide")
    ).toMatchObject({ path: "/v1/asks.decide", risk: "inApp" });
  });

  test("the assistant reply send is tracking_send, apart from mail's drafts_send", () => {
    const names = publicOperations().map(({ name }) => name);
    expect(names).toContain("tracking_send");
    expect(names).toContain("drafts_send");
  });

  test("tracking_link is a person tool that never asks first, and no trigger run gets it", () => {
    const link = publicOperations().filter(
      ({ name }) => name === "tracking_link"
    );
    expect(link).toHaveLength(1);
    expect(link[0]?.askFirst).toBe(false);
    expect(personTools()).toContain("tracking_link");
    expect(triggerTools()).not.toContain("tracking_link");
  });
});
