import {
  PRIVATE_PLACES,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { ChatCircleIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { SharedIcon } from "@/components/chat/chat-icons";

export const PLACES = {
  "@dms": { label: "DMs", icon: ChatCircleIcon },
  "@email": { label: "Email", icon: EnvelopeSimpleIcon },
  "@slack-connect": { label: "Slack Connect", icon: SharedIcon },
} as const;

export type PlaceId = keyof typeof PLACES;

export interface Place {
  readonly id: PlaceId;
  readonly label: string;
}

export const isPlaceToken = (value: string): value is PlaceId =>
  value in PLACES;

export const placesFor = (scope: TriggerScope): readonly Place[] =>
  Object.entries(PLACES).flatMap(([id, { label }]) =>
    isPlaceToken(id) && (scope === "personal" || !PRIVATE_PLACES.includes(id))
      ? [{ id, label }]
      : []
  );
