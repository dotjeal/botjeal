const params = new URLSearchParams(window.location.search);
const targetOverride = getTargetOverride(params);
const lookbackDays = params.get("lookbackDays");
const muted = parseBoolean(params.get("muted"), true);
const autoplay = parseBoolean(params.get("autoplay"), true);
const showMeta = parseBoolean(params.get("showMeta"), false);
const hideAfterEnd = parseBoolean(params.get("hideAfterEnd"), true);
const endBufferSeconds = clampNumber(parseNumber(params.get("endBufferSeconds"), 2), 0, 30);

const state = {
    currentClipId: "",
    completedClipId: "",
    hideTimer: 0,
    refreshMs: 60_000,
    target: targetOverride.value,
    targetType: targetOverride.type,
};

const elements = {
    emptyState: document.querySelector("#emptyState"),
    stateTitle: document.querySelector("#stateTitle"),
    stateDetail: document.querySelector("#stateDetail"),
    clipStage: document.querySelector("#clipStage"),
    clipVideo: document.querySelector("#clipVideo"),
    clipMeta: document.querySelector("#clipMeta"),
    clipTitle: document.querySelector("#clipTitle"),
    clipByline: document.querySelector("#clipByline"),
    clipLink: document.querySelector("#clipLink"),
};

boot();

async function boot() {
    await loadConfig();
    await refreshClip();
    window.setInterval(refreshClip, state.refreshMs);
}

async function loadConfig() {
    const configUrl = new URL("/api/config", window.location.origin);
    addTargetParams(configUrl, targetOverride);
    if (params.get("interval")) configUrl.searchParams.set("interval", params.get("interval"));

    try {
        const response = await fetch(configUrl);
        const config = await response.json();
        state.target = normalizeLogin(config.target || state.target);
        state.targetType = config.targetType || state.targetType;
        state.refreshMs = Math.max(10, Number(config.refreshSeconds || 60)) * 1000;
    } catch {
        showState("Klipp cannot read its config", "Check that the local overlay server is still running.");
    }
}

async function refreshClip() {
    const url = new URL("/api/latest-clip", window.location.origin);
    addTargetParams(url, {type: state.targetType, value: state.target});
    if (lookbackDays) url.searchParams.set("lookbackDays", lookbackDays);

    try {
        const response = await fetch(url, {cache: "no-store"});
        const payload = await response.json();

        if (!response.ok) {
            throw new Error(payload.error || "Twitch request failed.");
        }

        if (!payload.clip) {
            showState("No recent clips found", `Checked the last ${payload.lookbackDays} day(s) for ${payload.target}.`);
            return;
        }

        showClip(payload.clip);
    } catch (error) {
        showState("Klipp hit a Twitch snag", error.message || "Could not fetch the latest clip.");
    }
}

function getTargetOverride(searchParams) {
    const id = normalizeId(searchParams.get("id") || searchParams.get("userId") || searchParams.get("broadcasterId"));
    if (id) {
        return {type: "id", value: id};
    }

    const login = normalizeLogin(
        searchParams.get("name") ||
        searchParams.get("login") ||
        searchParams.get("user") ||
        searchParams.get("target")
    );

    return {type: login ? "login" : "", value: login};
}

function addTargetParams(url, target) {
    if (!target?.value) return;

    if (target.type === "id") {
        url.searchParams.set("id", target.value);
    } else {
        url.searchParams.set("name", target.value);
    }
}

function showClip(clip) {
    if (hideAfterEnd && state.completedClipId === clip.id) {
        hideOverlay();
        return;
    }

    elements.emptyState.hidden = true;
    elements.clipStage.hidden = false;

    if (state.currentClipId !== clip.id) {
        window.clearTimeout(state.hideTimer);
        state.currentClipId = clip.id;
        state.completedClipId = "";
        elements.clipVideo.pause();
        elements.clipVideo.removeAttribute("src");
        elements.clipVideo.load();
        elements.clipVideo.muted = muted;
        elements.clipVideo.autoplay = autoplay;
        elements.clipVideo.controls = false;
        elements.clipVideo.volume = 1;
        window.requestAnimationFrame(() => {
            if (state.currentClipId !== clip.id) return;
            elements.clipVideo.src = clip.mediaUrl;
            elements.clipVideo.load();
            if (autoplay) {
                elements.clipVideo.play().catch(() => {
                    showState("Clip is ready", "Browser autoplay is blocked. Click play in the source preview.");
                });
            }
        });
        scheduleHideAfterEnd(clip);
    }

    elements.clipTitle.textContent = clip.title || "Untitled clip";
    elements.clipByline.textContent = [
        clip.broadcasterName ? `from ${clip.broadcasterName}` : "",
        clip.creatorName ? `clipped by ${clip.creatorName}` : "",
        clip.createdAt ? formatRelativeTime(clip.createdAt) : "",
    ].filter(Boolean).join(" / ");
    elements.clipLink.href = clip.url;
    elements.clipMeta.hidden = !showMeta;

}

function showState(title, detail) {
    window.clearTimeout(state.hideTimer);
    elements.stateTitle.textContent = title;
    elements.stateDetail.textContent = detail;
    elements.clipStage.hidden = true;
    elements.emptyState.hidden = false;
}

function hideOverlay() {
    elements.clipStage.hidden = true;
    elements.emptyState.hidden = true;
}

function scheduleHideAfterEnd(clip) {
    if (!hideAfterEnd) return;

    const durationSeconds = Number(clip.duration);
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return;

    const hideDelayMs = Math.ceil((durationSeconds + endBufferSeconds) * 1000);
    state.hideTimer = window.setTimeout(() => {
        if (state.currentClipId !== clip.id) return;

        state.completedClipId = clip.id;
        elements.clipVideo.pause();
        elements.clipVideo.removeAttribute("src");
        elements.clipVideo.load();
        hideOverlay();
    }, hideDelayMs);
}

function normalizeLogin(value) {
    return String(value || "").trim().replace(/^@/, "").toLowerCase();
}

function normalizeId(value) {
    const id = String(value || "").trim();
    return /^\d+$/.test(id) ? id : "";
}

function parseNumber(value, defaultValue) {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : defaultValue;
}

function clampNumber(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function parseBoolean(value, defaultValue) {
    if (value === null || value === undefined || value === "") return defaultValue;
    return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function formatRelativeTime(value) {
    const created = new Date(value).getTime();
    const diffSeconds = Math.max(0, Math.round((Date.now() - created) / 1000));

    if (diffSeconds < 60) return "just now";

    const units = [
        ["day", 86_400],
        ["hour", 3_600],
        ["minute", 60],
    ];

    for (const [unit, seconds] of units) {
        const amount = Math.floor(diffSeconds / seconds);
        if (amount > 0) {
            return `${amount} ${unit}${amount === 1 ? "" : "s"} ago`;
        }
    }

    return "";
}
