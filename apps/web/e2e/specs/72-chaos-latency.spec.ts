import { chaosSuite } from "../chaos";

chaosSuite("chaos-latency", ["calm", "slow", "glacial", "jittery"]);
