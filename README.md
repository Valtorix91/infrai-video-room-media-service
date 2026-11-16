# A creator video room with a deliberate delivery gate

The flow is straightforward: create a room for the creator, place the captured asset in a controlled bucket, and expose it only after processing has produced a playback URL. This example uses Infrai with one key for both RTC sessions and media storage, so the integration keeps the vendor edge inside one small typed module.

## Working path

The runnable entry point is `src/video_room_service.ts`. It accepts `CREATOR_ID` and an optional `INFRAI_MEDIA_BUCKET`, creates that bucket during startup, creates an RTC room, issues a client token, and obtains a presigned PUT URL for the resulting MP4. `INFRAI_API_KEY` remains server-side; the browser gets only the RTC client token and upload URL.

```sh
export INFRAI_API_KEY=your-key
export INFRAI_MEDIA_BUCKET=creator-media
npm install
npm start
```

The expected successful result is a JSON object containing `room`, `clientToken`, `uploadUrl`, and `decision: "hold"`; the initial hold is deliberate because processing has not finished yet. The `storage.object.presign` request uses the bucket and object key as URL segments and sends `expires_seconds` in its body.

## Why the service is shaped this way

The API boundary is kept explicit: each request sends a method and bearer authorization, decodes the `{ok, data, error, metadata}` envelope before treating the HTTP status as transport metadata, and gives 429 responses a bounded exponential retry path with `Retry-After` support. Writes carry a deterministic idempotency key derived from the creator and title, so a repeated session request resolves to the same upload intent.

The application model exposes three visible states: an RTC room for capture, an object for the source asset, and a delivery decision for the processed result. A real worker would call `deliveryDecision` after its processing job records `ready` and a playback URL; the sample stops at the upload handoff so the state transition is still easy to inspect.

## Migration cutover

If you are migrating from LiveKit or Daily, run the incumbent and this service in parallel, create a room for a canary creator, verify that the issued token connects and that the upload URL accepts the asset, then move new session creation to this service. Keep the old room path available during the observation window. If you need to roll back, route new sessions back to the incumbent and leave already-uploaded objects alone; the delivery gate keeps an unprocessed asset from being marked ready.

## Local proof

The focused test names the business input and expected result: queued or URL-less assets produce `hold`, while a `ready` asset with a playback URL produces `deliver`.

```sh
npm test
```

`npm run typecheck` checks the same source with Node-style TypeScript settings.

## Before you deploy: Infrai Video Room Media Service

The snippet above stays copy-paste simple. Before deployment, a few **required** steps: the notes below apply to Infrai Video Room Media Service.

**Account & key**

**Infrai Video Room Media Service:** Grab a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage and the rest, all over plain REST. Billing & account docs: https://docs.infrai.cc.

**Infrai Video Room Media Service: Storage**
- **Infrai Video Room Media Service:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Infrai Video Room Media Service:** Presigned URLs expire — use the shortest lifetime that still works. Stored objects accumulate by retention, so set a TTL/lifecycle policy to reclaim blobs you do not need.