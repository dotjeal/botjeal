# Spoted

Spoted is a small Spotify currently-playing overlay for OBS browser sources.

It runs a local HTTP server, keeps Spotify credentials server-side, fetches the current user's playback, and displays the cover, track name, and artists in a transparent browser-source-friendly page.

## Setup

1. Copy `.env.example` to `.env`.
2. Create a Spotify developer app and add this redirect URI exactly:

```text
http://localhost:7392/callback
```

3. Fill in:

```env
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
SPOTIFY_REDIRECT_URI=http://localhost:7392/callback
```

4. Start Spoted:

```bash
npm ci
npm start
```

5. Authorize your Spotify account once:

```text
http://localhost:7392/login
```

OBS browser source URL:

```text
http://localhost:7392/spoted
```

## Options

Environment:

```env
SPOTED_PORT=7392
SPOTED_REFRESH_SECONDS=5
SPOTIFY_REFRESH_TOKEN=
```

Overlay query parameters:

```text
interval=5
hideWhenPaused=true
showErrors=false
```

## Endpoints

- `GET /spoted` - OBS overlay page.
- `GET /overlay` - compatibility alias for the OBS overlay page.
- `GET /login` - one-time Spotify authorization.
- `GET /callback` - Spotify authorization callback.
- `GET /api/currently-playing` - current playback JSON.
- `GET /api/config` - overlay config.
- `GET /health` - local status check.

## Notes

Spoted uses Spotify's Authorization Code flow because reading a user's currently playing track requires the `user-read-currently-playing` scope. After `/login` succeeds, the refresh token is saved to `.spotify-token.json`; that file is local-only and ignored by git.

Spotify's current player API policy text says Spotify content may not be used for non-interactive broadcasting. This tool only displays metadata and artwork locally; check the Spotify Developer Policy for your stream use case.
