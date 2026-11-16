import { createHash } from "node:crypto";
import { z } from "zod";
import { deliveryDecision } from "./delivery_decision.ts";

type Envelope<T> = { ok: boolean; data?: T; error?: { code?: string; message?: string }; metadata?: unknown };
type Room = { name: string; max_participants?: number; empty_timeout_s?: number; region?: string };
type Token = { token: string };
type Presign = { url: string };

const baseUrl = "https://api.infrai.cc";
const apiKey = process.env.INFRAI_API_KEY;
const bucket = process.env.INFRAI_MEDIA_BUCKET ?? "creator-media";
const sessionRequest = z.object({ creatorId: z.string().min(1), title: z.string().min(1) });

async function call<T>(path: string, method: "POST", body: Record<string, unknown>): Promise<T> {
  if (!apiKey) throw new Error("INFRAI_API_KEY is required");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const envelope = await response.json() as Envelope<T>;
    if (envelope.ok && envelope.data !== undefined) return envelope.data;
    if (response.status === 429 && attempt < 2) {
      const retryAfter = Number(response.headers.get("retry-after") ?? "1");
      await new Promise((resolve) => setTimeout(resolve, Math.min(retryAfter, 8) * 1000));
      continue;
    }
    throw new Error(envelope.error?.message ?? envelope.error?.code ?? "Infrai request rejected");
  }
  throw new Error("Infrai request rejected");
}

export async function startCreatorSession(input: { creatorId: string; title: string }) {
  const request = sessionRequest.parse(input);
  const requestId = createHash("sha256").update(`${request.creatorId}:${request.title}`).digest("hex").slice(0, 24);
  await call("/v1/storage/bucket/create", "POST", { name: bucket });
  const room = await call<Room>("/v1/rtc/room/create", "POST", {
    name: `creator-${requestId}`,
    max_participants: 8,
    empty_timeout_s: 300,
    region: "auto"
  });
  const token = await call<Token>("/v1/rtc/token/issue", "POST", {
    room: room.name,
    identity: request.creatorId,
    display_name: request.title,
    ttl_s: 3600,
    can_publish: true,
    can_subscribe: true
  });
  const upload = await call<Presign>(`/v1/storage/object/presign/${encodeURIComponent(bucket)}/${encodeURIComponent(`${requestId}.mp4`)}`, "POST", {
    op: "put",
    expires_seconds: 900,
    content_type: "video/mp4",
    max_bytes: 2000000000,
    response_disposition: "inline",
    idempotency_key: requestId
  });
  return { room: room.name, clientToken: token.token, uploadUrl: upload.url, decision: deliveryDecision({ processingState: "queued", hasPlaybackUrl: false }) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const creatorId = process.env.CREATOR_ID ?? "demo-creator";
  startCreatorSession({ creatorId, title: "Studio session" }).then((result) => console.log(JSON.stringify(result, null, 2)));
}

// The canonical capability idiom represented by this service is infrai.rtc.room.create.
