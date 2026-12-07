const CHECK_SUITE = /^github:([^/]+\/[^/]+)\/check_suite\/([^/]+)$/;

export const checksUrl = (subject: string, sha: unknown) => {
  const suite = CHECK_SUITE.exec(subject);
  return suite && typeof sha === "string"
    ? `https://github.com/${suite[1]}/commit/${sha}/checks?check_suite_id=${suite[2]}`
    : undefined;
};
