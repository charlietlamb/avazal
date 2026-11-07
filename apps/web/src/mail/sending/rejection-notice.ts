import type { DomainHealth } from "@avazal/schema/mail/sending/deliverability";

export const lastRejectedAt = (domains: readonly DomainHealth[]) =>
  domains
    .flatMap((health) =>
      health.lastPolicyRejectionAt === undefined
        ? []
        : [health.lastPolicyRejectionAt]
    )
    .reduce<Date | null>(
      (latest, at) => (latest === null || at > latest ? at : latest),
      null
    );

export const parseAcknowledged = (value: string | null) => {
  if (value === null) {
    return null;
  }
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at;
};
