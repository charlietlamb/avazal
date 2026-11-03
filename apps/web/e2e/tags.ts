const QUARANTINE = /@quarantine/;
const quarantineOnly = process.env.E2E_QUARANTINE === "only";
const realSlack = Boolean(process.env.E2E_REAL_SLACK);

export const tagFilter = (platformOnly: readonly string[] = []) => {
  if (quarantineOnly) {
    return { grep: QUARANTINE, retries: 2, failOnFlakyTests: false };
  }
  const excluded = [
    "@quarantine",
    ...(realSlack ? [] : ["@real-slack"]),
    ...platformOnly,
  ];
  return {
    grepInvert: new RegExp(excluded.join("|")),
    retries: process.env.CI ? 1 : 0,
    failOnFlakyTests: Boolean(process.env.CI),
  };
};
