import type {
  LinearAlreadyConnected,
  LinearError,
} from "@avazal/linear/linear-errors";
import { HttpApiError } from "@effect/platform";

export const linearHttpError = (error: LinearError | LinearAlreadyConnected) => {
  switch (error._tag) {
    case "LinearUnauthorized":
      return new HttpApiError.Forbidden();
    case "LinearAlreadyConnected":
      return new HttpApiError.Conflict();
    case "LinearUnavailable":
      return new HttpApiError.ServiceUnavailable();
    default:
      return error satisfies never;
  }
};
