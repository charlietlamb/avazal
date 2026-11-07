import { DeliveryFailuresLive } from "@avazal/deliverability/repositories/delivery-failures";
import { RecipientSuppressionsLive } from "@avazal/deliverability/repositories/recipient-suppressions";
import { SendingDomainsLive } from "@avazal/deliverability/repositories/sending-domains";
import { DeliveryReportsLive } from "@avazal/deliverability/services/delivery-reports";
import { PostmasterLive } from "@avazal/deliverability/services/postmaster/postmaster";
import { RampHistoriesLive } from "@avazal/deliverability/services/sending/ramp-histories";
import { SendGuardLive } from "@avazal/deliverability/services/sending/send-guard";
import { SendVerdictsLive } from "@avazal/deliverability/services/sending/send-verdicts";
import { SendingHealthLive } from "@avazal/deliverability/services/sending/sending-health";
import { OutboxRepositoryLive } from "@avazal/mail/repositories/outbox/outbox";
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
