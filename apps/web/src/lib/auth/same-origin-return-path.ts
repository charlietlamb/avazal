export const sameOriginReturnPath = (path: string, origin: string) => {
  const target = URL.parse(path, origin);
  return path.startsWith("/") &&
    !path.startsWith("//") &&
    target?.origin === origin &&
    !target.pathname.startsWith("//")
    ? path
    : "/";
};
