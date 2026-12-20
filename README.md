# Botjeal

Botjeal is an OpenAI-powered HTTP gateway for live-stream chat and automation. Send it a JSON event from Mix It Up, Streamer.bot, or your own script. It builds context from the event, recent public messages, and the persona in [`file_context.txt`](file_context.txt), then returns a chat reply or a structured decision. Your integration listens for platform events and decides what to post.

The repository also includes two standalone overlays for OBS.

| Component | Purpose | Default local URL |
| --- | --- | --- |
| Botjeal | Generates chat replies and structured decisions | `http://127.0.0.1:7345/` |
| [Klipp](Klipp/README.md) | Plays the newest Twitch clip it finds for a channel | `http://127.0.0.1:7391/klipp` |
| [Spoted](Spoted/README.md) | Displays the current Spotify track, artists, and cover art | `http://127.0.0.1:7392/spoted` |

## Run the gateway

Install Node.js 24 and npm, then clone the repository.

```sh
git clone https://github.com/dotjeal/botjeal.git
cd botjeal
npm ci
```

Copy [`.env.example`](.env.example) to `.env` in the repository root and set `OPENAI_API_KEY`. Start the gateway with `npm start`, then open `http://127.0.0.1:7345/` to check that it is running. Set `PORT` in `.env` to change the port.

Set `MODEL_NAME` in `.env` to select the model for all response profiles. The default is `gpt-6-luna`.

On Windows, [`start-server.bat`](start-server.bat) and [`stop-server.bat`](stop-server.bat) run and stop the gateway in the background.

## Send an event

Run this PowerShell example with the gateway running.

```powershell
$event = @{
    source = 'mixitup'
    channel = 'example_channel'
    type = 'chat_message'
    visibility = 'public'
    user = @{ name = 'example_viewer'; roles = @('viewer') }
    text = 'Hi Botjeal! How is the stream going?'
}

Invoke-RestMethod -Method Post `
    -Uri 'http://127.0.0.1:7345/v1/respond' `
    -ContentType 'application/json' `
    -Body ($event | ConvertTo-Json -Depth 4)
```

| Endpoint | Returns |
| --- | --- |
| `GET /` | Gateway status and available API routes |
| `POST /v1/respond` | Plain-text reply, or an empty body when Botjeal stays silent |
| `POST /v1/decide` | JSON with `action` (`respond` or `silent`), `publicText`, `privateReason`, `confidence`, `webSearchUsed`, and `sources` |

Use `publicText` for chat and keep `privateReason` in your operator tooling. Events with missing or unknown `visibility` default to `private`. Set `respondable` to `false` for events intended to supply context without soliciting a reply.

For Mix It Up troubleshooting, send `"profile": "debug"` to `/v1/decide` and display the result in your operator tooling. With GPT-6 Luna, the debug profile uses low reasoning effort. Routine chat and stream events use `none`.

The gateway can pass private context to OpenAI. Keep API keys and tokens out of event payloads, and run the gateway on a trusted network. The two POST endpoints have no built-in authentication. `GPT_ROUTE_TOKEN` applies only to the optional legacy `GET /gpt/:text` route, which is disabled by default.

## Run the OBS overlays

Each overlay runs independently of the gateway. In the overlay's directory, copy its `.env.example` to `.env`, add the credentials below, then run `npm ci` and `npm start`. Add the corresponding local URL from the table above as a Browser Source in OBS.

- **Klipp** uses `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` from a Twitch developer app. Set `TWITCH_TARGET_LOGIN` to the channel you want to show. See [Klipp's configuration options](Klipp/README.md#options).
- **Spoted** uses `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` from a Spotify developer app. Register `http://127.0.0.1:7392/callback` in the Spotify dashboard and set `SPOTIFY_REDIRECT_URI` in `Spoted/.env` to that exact value. Open `http://127.0.0.1:7392/login` once to connect your account. [Spotify redirect URI requirements](https://developer.spotify.com/personal/documentation/web-api/concepts/redirect_uri)

## Development

Run `npm run check` in the root, `Klipp/`, or `Spoted/` to check that component's JavaScript syntax. See the [project manifest](PROJECT_MANIFEST.md) for the gateway's design and roadmap.
