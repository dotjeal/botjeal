import fs from "fs";
import path from "path";
import {randomBytes} from "crypto";
import {fileURLToPath} from "url";

import dotenv from "dotenv";
import express from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({path: path.join(__dirname, ".env")});

const PORT = parseInteger(process.env.SPOTED_PORT, 7392);
const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || "";
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET || "";
const REDIRECT_URI = process.env.SPOTIFY_REDIRECT_URI || `http://localhost:${PORT}/callback`;
const REFRESH_SECONDS = clamp(parseInteger(process.env.SPOTED_REFRESH_SECONDS, 5), 2, 120);
const TOKEN_STORE_PATH = path.join(__dirname, ".spotify-token.json");
const SCOPES = ["user-read-currently-playing"];

const SPOTIFY_AUTH_URL = "https://accounts.spotify.com/authorize";
const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const SPOTIFY_API_URL = "https://api.spotify.com/v1";

const pendingStates = new Map();
let tokenCache = {
    accessToken: "",
    expiresAt: 0,
    refreshToken: process.env.SPOTIFY_REFRESH_TOKEN || readStoredRefreshToken(),
};

const app = express();

app.use(express.json({limit: "256kb"}));
app.use("/static", express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
    res.json({
        name: "spoted",
        status: "ok",
        overlay: "/spoted",
        legacyOverlay: "/overlay",
        login: "/login",
        callback: "/callback",
        currentlyPlaying: "/api/currently-playing",
        refreshSeconds: REFRESH_SECONDS,
        spotifyConfigured: Boolean(CLIENT_ID && CLIENT_SECRET),
        authorized: Boolean(tokenCache.refreshToken),
    });
});

app.get("/health", (req, res) => {
    res.json({
        ok: true,
        spotifyConfigured: Boolean(CLIENT_ID && CLIENT_SECRET),
        authorized: Boolean(tokenCache.refreshToken),
    });
});

app.get(["/spoted", "/overlay"], (req, res) => {
    res.sendFile(path.join(__dirname, "public", "overlay.html"));
});

app.get("/login", (req, res) => {
    try {
        ensureClientConfigured();

        const state = generateRandomString(24);
        pendingStates.set(state, Date.now() + 10 * 60 * 1000);
        prunePendingStates();

        const url = new URL(SPOTIFY_AUTH_URL);
        url.searchParams.set("response_type", "code");
        url.searchParams.set("client_id", CLIENT_ID);
        url.searchParams.set("scope", SCOPES.join(" "));
        url.searchParams.set("redirect_uri", REDIRECT_URI);
        url.searchParams.set("state", state);

        res.redirect(url.toString());
    } catch (error) {
        const status = error.status || 500;
        res.status(status).send(renderSetupPage("Spoted cannot start Spotify login", error.message));
    }
});

app.get("/callback", async (req, res) => {
    try {
        ensureClientConfigured();

        if (req.query.error) {
            const error = new Error(`Spotify authorization failed: ${req.query.error}`);
            error.status = 400;
            throw error;
        }

        const code = String(req.query.code || "");
        const state = String(req.query.state || "");
        if (!code || !isValidState(state)) {
            const error = new Error("Spotify callback was missing a valid code or state. Start again from /login.");
            error.status = 400;
            throw error;
        }

        pendingStates.delete(state);
        const token = await exchangeAuthorizationCode(code);
        updateTokenCache(token);
        saveRefreshToken(tokenCache.refreshToken);

        res.send(renderSetupPage(
            "Spoted is connected",
            `OBS browser source: http://localhost:${PORT}/spoted`
        ));
    } catch (error) {
        const status = error.status || 500;
        res.status(status).send(renderSetupPage("Spoted could not finish Spotify login", error.message));
    }
});

app.get("/api/config", (req, res) => {
    res.json({
        refreshSeconds: Math.max(2, parseInteger(req.query.interval, REFRESH_SECONDS)),
        authorized: Boolean(tokenCache.refreshToken),
    });
});

app.get("/api/currently-playing", async (req, res) => {
    try {
        ensureReadyForPlayback();

        const playback = await getCurrentlyPlaying();
        res.set("Cache-Control", "no-store");
        res.json({
            item: playback ? toOverlayItem(playback) : null,
            checkedAt: new Date().toISOString(),
        });
    } catch (error) {
        const status = error.status || 500;
        res.status(status).json({
            error: error.message || "Failed to fetch Spotify playback.",
            needsLogin: error.needsLogin || false,
        });
    }
});

app.listen(PORT, () => {
    console.log(`Spoted overlay server running on http://localhost:${PORT}`);
    console.log(`OBS browser source: http://localhost:${PORT}/spoted`);
    if (!CLIENT_ID || !CLIENT_SECRET) {
        console.log("Missing Spotify client credentials. Copy .env.example to .env and fill SPOTIFY_CLIENT_ID/SPOTIFY_CLIENT_SECRET.");
    } else if (!tokenCache.refreshToken) {
        console.log(`Authorize Spotify once at http://localhost:${PORT}/login`);
    }
});

function parseInteger(value, defaultValue) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : defaultValue;
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function ensureClientConfigured() {
    if (!CLIENT_ID || !CLIENT_SECRET) {
        const error = new Error("Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET in Spoted/.env.");
        error.status = 500;
        throw error;
    }
}

function ensureReadyForPlayback() {
    ensureClientConfigured();

    if (!tokenCache.refreshToken) {
        const error = new Error(`Spoted needs Spotify authorization. Open http://localhost:${PORT}/login once, then reload OBS.`);
        error.status = 401;
        error.needsLogin = true;
        throw error;
    }
}

function generateRandomString(size) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    const bytes = randomBytes(size);
    return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function prunePendingStates() {
    const now = Date.now();
    for (const [state, expiresAt] of pendingStates.entries()) {
        if (expiresAt <= now) {
            pendingStates.delete(state);
        }
    }
}

function isValidState(state) {
    prunePendingStates();
    return Boolean(state && pendingStates.has(state));
}

async function exchangeAuthorizationCode(code) {
    const body = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
    });

    return spotifyTokenRequest(body);
}

async function refreshAccessToken() {
    const body = new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: tokenCache.refreshToken,
    });

    const token = await spotifyTokenRequest(body);
    updateTokenCache(token);
    if (token.refresh_token) {
        saveRefreshToken(token.refresh_token);
    }

    return tokenCache.accessToken;
}

async function spotifyTokenRequest(body) {
    const response = await fetch(SPOTIFY_TOKEN_URL, {
        method: "POST",
        headers: {
            "Authorization": `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
    });

    if (!response.ok) {
        const detail = await readErrorDetail(response);
        const error = new Error(`Spotify token request failed (${response.status}): ${detail}`);
        error.status = response.status === 400 || response.status === 401 ? 401 : 502;
        if (detail.includes("invalid_grant")) {
            error.needsLogin = true;
        }
        throw error;
    }

    return response.json();
}

function updateTokenCache(token) {
    tokenCache = {
        accessToken: token.access_token || tokenCache.accessToken,
        expiresAt: Date.now() + Math.max(0, Number(token.expires_in || 3600) - 120) * 1000,
        refreshToken: token.refresh_token || tokenCache.refreshToken,
    };
}

async function getAccessToken() {
    if (tokenCache.accessToken && tokenCache.expiresAt > Date.now() + 60_000) {
        return tokenCache.accessToken;
    }

    return refreshAccessToken();
}

async function spotifyApiRequest(endpoint, retry = true) {
    const token = await getAccessToken();
    const response = await fetch(`${SPOTIFY_API_URL}${endpoint}`, {
        headers: {
            "Authorization": `Bearer ${token}`,
        },
    });

    if (response.status === 204) {
        return null;
    }

    if (response.status === 401 && retry) {
        tokenCache.accessToken = "";
        tokenCache.expiresAt = 0;
        return spotifyApiRequest(endpoint, false);
    }

    if (response.status === 429) {
        const retryAfter = response.headers.get("retry-after");
        const error = new Error(`Spotify rate limit hit${retryAfter ? `; retry after ${retryAfter}s` : ""}.`);
        error.status = 429;
        throw error;
    }

    if (!response.ok) {
        const detail = await readErrorDetail(response);
        const error = new Error(`Spotify API request failed (${response.status}): ${detail}`);
        error.status = response.status >= 500 ? 502 : response.status;
        throw error;
    }

    return response.json();
}

async function getCurrentlyPlaying() {
    return spotifyApiRequest("/me/player/currently-playing?additional_types=track,episode");
}

async function readErrorDetail(response) {
    const text = await response.text();
    if (!text) return response.statusText;

    try {
        const parsed = JSON.parse(text);
        return parsed.error_description || parsed.error?.message || parsed.message || parsed.error || text;
    } catch {
        return text;
    }
}

function readStoredRefreshToken() {
    try {
        const text = fs.readFileSync(TOKEN_STORE_PATH, "utf8");
        const parsed = JSON.parse(text);
        return typeof parsed.refreshToken === "string" ? parsed.refreshToken : "";
    } catch {
        return "";
    }
}

function saveRefreshToken(refreshToken) {
    if (!refreshToken) return;

    fs.writeFileSync(
        TOKEN_STORE_PATH,
        JSON.stringify({
            refreshToken,
            savedAt: new Date().toISOString(),
        }, null, 2)
    );
}

function toOverlayItem(playback) {
    const item = playback.item;
    if (!item) return null;

    const isEpisode = item.type === "episode";
    const images = isEpisode ? item.images : item.album?.images;
    const image = chooseLargestImage(images);

    return {
        id: item.id,
        type: item.type,
        name: item.name || "",
        artists: isEpisode ? [item.show?.name || ""] : (item.artists || []).map((artist) => artist.name),
        album: isEpisode ? item.show?.name || "" : item.album?.name || "",
        imageUrl: image?.url || "",
        imageWidth: image?.width || null,
        imageHeight: image?.height || null,
        isPlaying: Boolean(playback.is_playing),
        progressMs: playback.progress_ms ?? null,
        durationMs: item.duration_ms ?? null,
        externalUrl: item.external_urls?.spotify || "",
        explicit: Boolean(item.explicit),
    };
}

function chooseLargestImage(images) {
    return [...(images || [])]
        .filter((image) => image?.url)
        .sort((left, right) => (right.width || 0) - (left.width || 0))[0] || null;
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function renderSetupPage(title, detail) {
    return `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <style>
        body {
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-items: center;
            background: #111416;
            color: #f4f7f2;
            font-family: "Segoe UI", Arial, sans-serif;
        }
        main {
            width: min(680px, calc(100vw - 40px));
            padding: 28px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            border-radius: 8px;
            background: #171c1c;
        }
        h1 {
            margin: 0 0 10px;
            font-size: 28px;
            letter-spacing: 0;
        }
        p {
            margin: 0;
            color: #b7c1ba;
            font-size: 16px;
            line-height: 1.5;
        }
    </style>
</head>
<body>
    <main>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(detail)}</p>
    </main>
</body>
</html>`;
}
