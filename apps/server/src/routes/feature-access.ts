import {
  AssistantAccess,
  CalendarAccess,
  GmailAccess,
  TriggersAccess,
  type WorkspaceFeature,
} from "@avazal/schema/workspace-features";
import { Effect, Layer } from "effect";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";
import { makeAuthenticate } from "./authentication";

const featureAccess = (feature: WorkspaceFeature) =>
  Effect.gen(function* () {
    const authenticate = yield* makeAuthenticate;
    const features = yield* WorkspaceFeatures;
    return authenticate.pipe(
      Effect.tap((member) => features.require(member.organizationId, feature))
    );
  });

export const GmailAccessLive = Layer.effect(
  GmailAccess,
  featureAccess("gmail")
);

export const CalendarAccessLive = Layer.effect(
  CalendarAccess,
  featureAccess("calendar")
);

export const AssistantAccessLive = Layer.effect(
  AssistantAccess,
  featureAccess("assistant")
);

export const TriggersAccessLive = Layer.effect(
  TriggersAccess,
  featureAccess("triggers")
);
