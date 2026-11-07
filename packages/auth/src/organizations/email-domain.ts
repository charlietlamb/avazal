import {
  emailDomain,
  isFreeEmailDomain,
} from "@avazal/schema/mail/sending/email-domain";

export const joinableDomain = (email: string): string | null => {
  const domain = emailDomain(email);
  return domain && !isFreeEmailDomain(domain) ? domain : null;
};
