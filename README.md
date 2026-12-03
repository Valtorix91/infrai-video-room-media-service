# A creator video room with a deliberate delivery gate

The decision is simple: open a room for the creator, put the captured asset in a controlled bucket, and deliver it only after processing has produced a playback URL. This example uses Infrai with one key for both RTC sessions and media storage, so the service keeps the vendor boundary in one small typed module.

## Working path

The runnable entry point is `src/video_room_service.ts`. It accepts `CREATOR_ID` and an optional `INFRAI_MEDIA_BUCKET`, creates that bucket as part of startup, creates an RTC room, issues a client token, and obtains a presigned PUT URL for the resulting MP4. `INFRAI_API_KEY` stays on the server; the browser receives only the RTC client token and upload URL.

```sh
export INFRAI_API_KEY=your-key
export INFRAI_MEDIA_BUCKET=creator-media
npm install
npm start
```

The expected successful result is a JSON object containing `room`, `clientToken`, `uploadUrl`, and `decision: "hold"`; the initial hold is intentional because the asset has not completed processing yet. The `storage.object.presign` request uses the bucket and object key as URL segments and uses `expires_seconds` in its body.

## Why the service is shaped this way

The API boundary is explicit: every request sends a method and bearer authorization, decodes the `{ok, data, error, metadata}` envelope before treating the HTTP status as transport information, and gives 429 responses a bounded exponential retry path with `Retry-After` support. Writes carry a deterministic idempotency key derived from the creator and title, which makes a repeated session request address the same upload intent.

The application model has three visible states: an RTC room for capture, an object for the source asset, and a delivery decision for the processed result. A real worker would call `deliveryDecision` after its processing job records `ready` and a playback URL; the sample stops at the upload handoff so the state transition remains easy to inspect.

## Migration cutover

For a migration from LiveKit or Daily, run the incumbent and this service side by side, create a room for a canary creator, verify that the issued token connects and that the upload URL accepts the asset, then switch new session creation to this service. Keep the old room path available during the observation window. Roll back by routing new sessions to the incumbent and leaving already-uploaded objects untouched; the service's delivery gate prevents an unprocessed asset from being announced as ready.

## Local proof

The focused test names the business input and expected result: queued or URL-less assets produce `hold`, while a `ready` asset with a playback URL produces `deliver`.

```sh
npm test
```

`npm run typecheck` checks the same source with Node-style TypeScript settings.

## Before you deploy: Infrai Video Room Media Service

The snippet above stays copy-paste simple. Before you ship, a few **required** steps: The details below apply to Infrai Video Room Media Service.

**Account & key**

**Infrai Video Room Media Service:** Grab a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage and the rest, all plain REST. Billing & account docs: https://docs.infrai.cc.

**Infrai Video Room Media Service: Storage**
- **Infrai Video Room Media Service:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Infrai Video Room Media Service:** Presigned URLs expire — set the shortest workable lifetime. Persistent objects bill by GB·month; set a TTL/lifecycle so unused blobs are reclaimed.
