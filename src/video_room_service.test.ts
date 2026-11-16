import test from "node:test";
import assert from "node:assert/strict";
import { deliveryDecision } from "./delivery_decision.ts";

test("delivery waits for a processed asset and a playback URL", () => {
  assert.equal(deliveryDecision({ processingState: "queued", hasPlaybackUrl: true }), "hold");
  assert.equal(deliveryDecision({ processingState: "ready", hasPlaybackUrl: false }), "hold");
  assert.equal(deliveryDecision({ processingState: "ready", hasPlaybackUrl: true }), "deliver");
});
