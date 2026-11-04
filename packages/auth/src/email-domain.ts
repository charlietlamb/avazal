import { emailDomain, isFreeEmailDomain } from "@avazal/schema/email-domain";

export const joinableDomain = (email: string): string | null => {
  const domain = emailDomain(email);
  return domain && !isFreeEmailDomain(domain) ? domain : null;
};
