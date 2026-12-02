import test from "node:test";
import assert from "node:assert/strict";
import {exceptionDelayReady, formatChainTime} from "../src/lib/chainTime";

test("exception readiness uses observed chain time, not the local clock", () => {
  assert.equal(exceptionDelayReady(undefined, 100n, 30n), false);
  assert.equal(exceptionDelayReady(129n, 100n, 30n), false);
  assert.equal(exceptionDelayReady(130n, 100n, 30n), true);
  assert.equal(exceptionDelayReady(200n, 100n, 0n), false);
});

test("timestamps outside the JavaScript date range are shown without crashing", () => {
  assert.equal(formatChainTime(0n), "1970-01-01T00:00:00.000Z");
  assert.equal(formatChainTime(8_640_000_000_001n), "chain timestamp 8640000000001");
});
