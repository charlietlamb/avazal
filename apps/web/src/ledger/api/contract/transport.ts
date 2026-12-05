interface Operation {
  readonly input: unknown;
  readonly output: unknown;
}

export type Contract<Operations> = Record<keyof Operations, Operation>;

export type Transport<Operations extends Contract<Operations>> = <
  Name extends keyof Operations,
>(
  name: Name,
  input: Operations[Name]["input"]
) => Promise<Operations[Name]["output"]>;
