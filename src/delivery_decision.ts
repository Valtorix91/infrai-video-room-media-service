export function deliveryDecision(input: { processingState: "queued" | "ready"; hasPlaybackUrl: boolean }): "deliver" | "hold" {
  return input.processingState === "ready" && input.hasPlaybackUrl ? "deliver" : "hold";
}
