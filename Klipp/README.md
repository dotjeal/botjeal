# Klipp

Klipp is a small Twitch latest-clip overlay for OBS browser sources.

It runs a local HTTP server, keeps Twitch credentials server-side, fetches a target channel's newest clip, and displays the clip in a transparent browser-source-friendly page.

## Setup

1. Copy `.env.example` to `.env`.
2. Create a Twitch developer app and fill in:

```env
TWITCH_CLIENT_ID=
TWITCH_CLIENT_SECRET=
TWITCH_TARGET_LOGIN=dotjeal
TWITCH_TARGET_ID=
```

3. Start Klipp:

```bash
npm ci
npm start
```

OBS browser source URL:

```text
http://localhost:7391/klipp
```

To override the target from OBS by Twitch login:

```text
http://localhost:7391/klipp?name=somechannel
```

To override by Twitch broadcaster ID:

```text
http://localhost:7391/klipp?id=123456789
```

## Options

Environment:

```env
KLIPP_PORT=7391
KLIPP_LOOKBACK_DAYS=30
KLIPP_WINDOW_MAX_PAGES=10
KLIPP_REFRESH_SECONDS=60
```

Overlay query parameters:

```text
target=somechannel
name=somechannel
login=somechannel
user=somechannel
id=123456789
userId=123456789
broadcasterId=123456789
interval=30
lookbackDays=14
muted=true
autoplay=true
showMeta=false
hideAfterEnd=true
endBufferSeconds=2
```

Clips use a native video element and autoplay muted by default. Add `muted=false` if your OBS/browser source allows autoplay with sound.
Clips hide by default after their Twitch-reported duration plus a 2-second buffer. Add `hideAfterEnd=false` to leave the finished player visible.
The metadata bar is hidden by default to keep Twitch's player fully visible for autoplay checks. Add `showMeta=true` if you want the title/byline bar.

## Endpoints

- `GET /klipp` - OBS overlay page.
- `GET /overlay` - compatibility alias for the OBS overlay page.
- `GET /api/latest-clip` - latest clip JSON.
- `GET /api/config` - overlay config.
- `GET /health` - local status check.

## Notes

Twitch returns clip lists by view count when querying by broadcaster. Klipp checks short recent horizons first, then falls back to broader clip pages and sorts the returned clips by `created_at` so the overlay shows the most recent clip it can find.
