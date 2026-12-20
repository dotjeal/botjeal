import path from "path";
import {fileURLToPath} from "url";

import dotenv from "dotenv";
import express from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({path: path.join(__dirname, ".env")});

const PORT = parseInteger(process.env.KLIPP_PORT, 7391);
const TWITCH_CLIENT_ID = process.env.TWITCH_CLIENT_ID;
const TWITCH_CLIENT_SECRET = process.env.TWITCH_CLIENT_SECRET;
const DEFAULT_TARGET_LOGIN = normalizeLogin(process.env.TWITCH_TARGET_LOGIN || "");
const DEFAULT_TARGET_ID = normalizeId(process.env.TWITCH_TARGET_ID || "");
const LOOKBACK_DAYS = parseInteger(process.env.KLIPP_LOOKBACK_DAYS, 30);
const WINDOW_MAX_PAGES = parseInteger(process.env.KLIPP_WINDOW_MAX_PAGES, 10);
const REFRESH_SECONDS = parseInteger(process.env.KLIPP_REFRESH_SECONDS, 60);

const HELIX_BASE_URL = "https://api.twitch.tv/helix";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const TWITCH_GRAPHQL_URL = "https://gql.twitch.tv/gql";
const TWITCH_WEB_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";
const CLIP_ACCESS_TOKEN_HASH = "4f35f1ac933d76b1da008c806cd5546a7534dfaff83e033a422a81f24e5991b3";

let tokenCache = {
    accessToken: "",
    expiresAt: 0,
};

const userCache = new Map();
const clipMediaCache = new Map();

const app = express();

app.use(express.json({limit: "256kb"}));
app.use("/static", express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
    res.json({
        name: "klipp",
        status: "ok",
        overlay: "/klipp",
        legacyOverlay: "/overlay",
        latestClip: "/api/latest-clip",
        defaultTarget: getDefaultTarget(),
        refreshSeconds: REFRESH_SECONDS,
    });
});

app.get("/health", (req, res) => {
    res.json({
        ok: true,
        twitchConfigured: Boolean(TWITCH_CLIENT_ID && TWITCH_CLIENT_SECRET),
        defaultTargetConfigured: Boolean(DEFAULT_TARGET_LOGIN || DEFAULT_TARGET_ID),
    });
});

app.get(["/klipp", "/overlay"], (req, res) => {
    res.sendFile(path.join(__dirname, "public", "overlay.html"));
});

app.get("/api/config", (req, res) => {
    const target = getRequestedTarget(req);

    res.json({
        target: target.value,
        targetType: target.type,
        refreshSeconds: Math.max(10, parseInteger(req.query.interval, REFRESH_SECONDS)),
    });
});

app.get("/api/latest-clip", async (req, res) => {
    try {
        ensureConfigured();

        const target = getRequestedTarget(req);
        if (!target.value) {
            return res.status(400).json({
                error: "Missing target. Set TWITCH_TARGET_LOGIN/TWITCH_TARGET_ID or pass ?name=twitch_login or ?id=broadcaster_id.",
            });
        }

        const lookbackDays = clamp(parseInteger(req.query.lookbackDays, LOOKBACK_DAYS), 1, 365);
        const broadcaster = await getBroadcaster(target);
        const clip = await getLatestClipForBroadcaster(broadcaster.id, lookbackDays);

        res.set("Cache-Control", "no-store");
        res.json({
            target: target.value,
            targetType: target.type,
            broadcaster,
            clip,
            checkedAt: new Date().toISOString(),
            lookbackDays,
        });
    } catch (error) {
        const status = error.status || 500;
        res.status(status).json({
            error: error.message || "Failed to fetch latest Twitch clip.",
        });
    }
});

app.get("/api/clip-media/:id", async (req, res) => {
    try {
        const mediaUrl = await getClipMediaUrl(req.params.id);

        res.redirect(302, mediaUrl);
    } catch (error) {
        const status = error.status || 500;
        res.status(status).type("text/plain").send(error.message || "Failed to resolve clip media.");
    }
});

app.listen(PORT, () => {
    console.log(`Klipp overlay server running on http://localhost:${PORT}`);
    console.log(`OBS browser source: http://localhost:${PORT}/klipp`);
    const defaultTarget = getDefaultTarget();
    if (defaultTarget) {
        console.log(`Default Twitch target: ${defaultTarget.type}:${defaultTarget.value}`);
    } else {
        console.log("No default Twitch target set. Use TWITCH_TARGET_LOGIN/TWITCH_TARGET_ID or /klipp?name=login.");
    }
});

function parseInteger(value, defaultValue) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : defaultValue;
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function normalizeLogin(value) {
    return String(value || "")
        .trim()
        .replace(/^@/, "")
        .toLowerCase();
}

function normalizeId(value) {
    const id = String(value || "").trim();
    return /^\d+$/.test(id) ? id : "";
}

function getDefaultTarget() {
    if (DEFAULT_TARGET_ID) {
        return {type: "id", value: DEFAULT_TARGET_ID};
    }

    if (DEFAULT_TARGET_LOGIN) {
        return {type: "login", value: DEFAULT_TARGET_LOGIN};
    }

    return null;
}

function getRequestedTarget(req) {
    const id = normalizeId(req.query.id || req.query.userId || req.query.broadcasterId);
    if (id) {
        return {type: "id", value: id};
    }

    const login = normalizeLogin(req.query.name || req.query.login || req.query.user || req.query.target);
    if (login) {
        return {type: "login", value: login};
    }

    return getDefaultTarget() || {type: "login", value: ""};
}

function ensureConfigured() {
    if (!TWITCH_CLIENT_ID || !TWITCH_CLIENT_SECRET) {
        const error = new Error("Missing TWITCH_CLIENT_ID or TWITCH_CLIENT_SECRET in Klipp/.env.");
        error.status = 500;
        throw error;
    }
}

async function getAppAccessToken() {
    const now = Date.now();
    if (tokenCache.accessToken && tokenCache.expiresAt > now + 60_000) {
        return tokenCache.accessToken;
    }

    const body = new URLSearchParams({
        client_id: TWITCH_CLIENT_ID,
        client_secret: TWITCH_CLIENT_SECRET,
        grant_type: "client_credentials",
    });

    const response = await fetch(TOKEN_URL, {
        method: "POST",
        headers: {"Content-Type": "application/x-www-form-urlencoded"},
        body,
    });

    if (!response.ok) {
        const detail = await readErrorDetail(response);
        const error = new Error(`Twitch token request failed (${response.status}): ${detail}`);
        error.status = 502;
        throw error;
    }

    const data = await response.json();
    tokenCache = {
        accessToken: data.access_token,
        expiresAt: now + Math.max(0, data.expires_in - 120) * 1000,
    };

    return tokenCache.accessToken;
}

async function twitchRequest(endpoint, params, retry = true) {
    const token = await getAppAccessToken();
    const url = new URL(`${HELIX_BASE_URL}${endpoint}`);

    Object.entries(params || {}).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            url.searchParams.set(key, value);
        }
    });

    const response = await fetch(url, {
        headers: {
            "Authorization": `Bearer ${token}`,
            "Client-Id": TWITCH_CLIENT_ID,
        },
    });

    if (response.status === 401 && retry) {
        tokenCache = {accessToken: "", expiresAt: 0};
        return twitchRequest(endpoint, params, false);
    }

    if (!response.ok) {
        const detail = await readErrorDetail(response);
        const error = new Error(`Twitch API request failed (${response.status}): ${detail}`);
        error.status = response.status >= 500 ? 502 : response.status;
        throw error;
    }

    return response.json();
}

async function readErrorDetail(response) {
    const text = await response.text();
    if (!text) return response.statusText;

    try {
        const parsed = JSON.parse(text);
        return parsed.message || parsed.error || text;
    } catch {
        return text;
    }
}

async function getBroadcaster(target) {
    const cacheKey = `${target.type}:${target.value}`;
    const cached = userCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.user;
    }

    const data = await twitchRequest("/users", {
        [target.type === "id" ? "id" : "login"]: target.value,
    });
    const user = data.data?.[0];
    if (!user) {
        const error = new Error(`Twitch user not found: ${target.value}`);
        error.status = 404;
        throw error;
    }

    const broadcaster = {
        id: user.id,
        login: user.login,
        displayName: user.display_name,
        profileImageUrl: user.profile_image_url,
    };

    userCache.set(cacheKey, {
        user: broadcaster,
        expiresAt: Date.now() + 6 * 60 * 60 * 1000,
    });

    return broadcaster;
}

async function getLatestClipForBroadcaster(broadcasterId, lookbackDays) {
    const now = new Date();
    const earliest = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);
    const horizonDays = buildSearchHorizons(lookbackDays);

    for (const days of horizonDays) {
        const startedAt = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
        const clip = pickLatestClip(await getClipsSince(broadcasterId, startedAt), earliest);
        if (clip) return clip;
    }

    const fallbackClip = pickLatestClip(await getClips(broadcasterId), earliest);
    if (fallbackClip) {
        return fallbackClip;
    }

    return null;
}

function buildSearchHorizons(lookbackDays) {
    const horizons = [];
    const shortHorizon = Math.min(lookbackDays, 6);

    for (let days = 1; days <= shortHorizon; days += 1) {
        horizons.push(days);
    }

    if (lookbackDays > shortHorizon) {
        horizons.push(lookbackDays);
    }

    return horizons;
}

function pickLatestClip(clips, earliest) {
    return clips
        .filter((clip) => new Date(clip.created_at) >= earliest)
        .sort((left, right) => new Date(right.created_at) - new Date(left.created_at))
        .map(toOverlayClip)[0] || null;
}

async function getClipsSince(broadcasterId, startedAt) {
    return getClips(broadcasterId, {started_at: toTwitchTimestamp(startedAt)});
}

async function getClips(broadcasterId, extraParams = {}) {
    const clips = [];
    let after = "";

    for (let page = 0; page < WINDOW_MAX_PAGES; page += 1) {
        const data = await twitchRequest("/clips", {
            broadcaster_id: broadcasterId,
            ...extraParams,
            first: "100",
            after,
        });

        clips.push(...(data.data || []));
        after = data.pagination?.cursor || "";

        if (!after) break;
    }

    return clips;
}

function toTwitchTimestamp(date) {
    return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function toOverlayClip(clip) {
    return {
        id: clip.id,
        url: clip.url,
        embedUrl: clip.embed_url,
        mediaUrl: `/api/clip-media/${encodeURIComponent(clip.id)}`,
        broadcasterName: clip.broadcaster_name,
        creatorName: clip.creator_name,
        title: clip.title,
        gameId: clip.game_id,
        language: clip.language,
        thumbnailUrl: clip.thumbnail_url,
        viewCount: clip.view_count,
        createdAt: clip.created_at,
        duration: clip.duration,
    };
}

async function getClipMediaUrl(clipId) {
    const cached = clipMediaCache.get(clipId);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.mediaUrl;
    }

    const body = [
        {
            operationName: "VideoAccessToken_Clip",
            variables: {
                platform: "web",
                slug: clipId,
            },
            extensions: {
                persistedQuery: {
                    version: 1,
                    sha256Hash: CLIP_ACCESS_TOKEN_HASH,
                },
            },
        },
    ];

    const response = await fetch(TWITCH_GRAPHQL_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Client-ID": TWITCH_WEB_CLIENT_ID,
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        const detail = await readErrorDetail(response);
        const error = new Error(`Twitch clip media request failed (${response.status}): ${detail}`);
        error.status = response.status >= 500 ? 502 : response.status;
        throw error;
    }

    const data = await response.json();
    const clip = data?.[0]?.data?.clip;
    const signature = clip?.playbackAccessToken?.signature;
    const token = clip?.playbackAccessToken?.value;
    const sourceUrl = clip?.videoQualities?.[0]?.sourceURL;

    if (!signature || !token || !sourceUrl) {
        const error = new Error(`Twitch clip media not found: ${clipId}`);
        error.status = 404;
        throw error;
    }

    const mediaUrl = new URL(sourceUrl);
    mediaUrl.searchParams.set("sig", signature);
    mediaUrl.searchParams.set("token", token);

    clipMediaCache.set(clipId, {
        mediaUrl: mediaUrl.toString(),
        expiresAt: Date.now() + 55 * 60 * 1000,
    });

    return mediaUrl.toString();
}
