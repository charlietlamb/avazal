import { Data } from "effect";

export class AuthRequestError extends Data.TaggedError("AuthRequestError")<{
  readonly code: string | null;
  readonly message: string;
  readonly status: number;
}> {
  constructor(message: string, status: number, code: string | null = null) {
    super({ code, message, status });
  }
}

interface AuthResult<Data> {
  readonly data: Data | null;
  readonly error: {
    readonly code?: string | undefined;
    readonly message?: string | undefined;
    readonly status: number;
  } | null;
}

export const unwrap = async <Data>(
  call: Promise<AuthResult<Data>>
): Promise<Data> => {
  const { data, error } = await call;
  if (error) {
    throw new AuthRequestError(
      error.message ?? "Something went wrong.",
      error.status,
      error.code ?? null
    );
  }
  return data as Data;
};
