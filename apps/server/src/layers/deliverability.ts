import { DeliveryFailuresLive } from "@avazal/deliverability/delivery-failures";
import { DeliveryReportsLive } from "@avazal/deliverability/delivery-reports";
import { PostmasterLive } from "@avazal/deliverability/postmaster";
import { RampHistoriesLive } from "@avazal/deliverability/ramp-histories";
import { RecipientSuppressionsLive } from "@avazal/deliverability/recipient-suppressions";
import { SendGuardLive } from "@avazal/deliverability/send-guard";
import { SendVerdictsLive } from "@avazal/deliverability/send-verdicts";
import { SendingDomainsLive } from "@avazal/deliverability/sending-domains";
import { SendingHealthLive } from "@avazal/deliverability/sending-health";
import { OutboxRepositoryLive } from "@avazal/mail/outbox-repository";
import { Layer } from "effect";

export const SendChecksLive = SendGuardLive.pipe(
  Layer.provideMerge(SendVerdictsLive),
  Layer.provideMerge(RampHistoriesLive),
  Layer.provideMerge(OutboxRepositoryLive),
  Layer.provideMerge(
    Layer.mergeAll(
      SendingDomainsLive,
      DeliveryFailuresLive,
      RecipientSuppressionsLive
    )
  )
);

export const DeliverabilityLive = PostmasterLive.pipe(
  Layer.provideMerge(Layer.mergeAll(SendingHealthLive, DeliveryReportsLive))
);
