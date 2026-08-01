# Botjeal Response Gateway

Botjeal is an HTTP-first OpenAI response gateway.

It does not connect directly to Twitch, Kick, YouTube, Velora, or any other streaming platform. External software such as MixItUp, Streamer.bot, OBS tooling, dashboards, or custom scripts listens to events and sends structured JSON to Botjeal.

Botjeal receives that JSON, builds context, calls OpenAI, and returns either:

- plain text through `/v1/respond`
- a structured decision through `/v1/decide`

## Start

On Windows, the helper scripts can run the server in the background:

```bat
start-server.bat
stop-server.bat
```

They store the running process id in `.botjeal.pid` and write logs to `botjeal.out.log` and `botjeal.err.log`.

If Node.js and npm are available on PATH, the direct commands are:

```bash
npm install
npm start
```

Default port:

```text
7345
```

## Environment

```env
OPENAI_API_KEY=your-project-or-service-account-key
MODEL_NAME=gpt-4o-mini
PORT=7345
HISTORY_LENGTH=50
ENABLE_GPT_ROUTE=false
GPT_ROUTE_TOKEN=
```

## JSON Input

```json
{
  "source": "mixitup",
  "channel": "dotjeal",
  "type": "chat_message",
  "visibility": "public",
  "respondable": true,
  "user": {
    "name": "randomknownuser",
    "roles": ["viewer"]
  },
  "text": "hey botjeal, how are you?",
  "timestamp": "2026-08-01T14:20:00Z"
}
```

`visibility` is important:

- `public`: may be acknowledged or quoted publicly.
- `private`: may influence behavior but must not be revealed.

If `visibility` is missing, Botjeal treats the event as private.

## Plain Text Response

```http
POST /v1/respond
Content-Type: application/json
Accept: text/plain
```

Returns only the public line to send.

## Decision Response

```http
POST /v1/decide
Content-Type: application/json
Accept: application/json
```

```json
{
  "action": "respond",
  "publicText": "Welcome in. Keep it friendly and we will get along just fine.",
  "privateReason": "Private risk note present; chose a mild boundary-setting welcome.",
  "confidence": 0.82
}
```

## Legacy Route

`GET /gpt/:text` is disabled by default. Set `ENABLE_GPT_ROUTE=true` to enable it as a compatibility shim.
