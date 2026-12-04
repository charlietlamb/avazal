export const once = <A>(make: () => A) => {
  let value: A | undefined;
  return () => {
    value ??= make();
    return value;
  };
};
