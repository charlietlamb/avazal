import { afterEach } from "bun:test";
import { connectivity } from "@/lib/network/connectivity";

afterEach(() => {
  connectivity.reached();
});
