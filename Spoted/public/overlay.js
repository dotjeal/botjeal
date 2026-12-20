const params = new URLSearchParams(window.location.search);
const hideWhenPaused = parseBoolean(params.get("hideWhenPaused"), false);
const showErrors = parseBoolean(params.get("showErrors"), true);

const state = {
    refreshMs: 5_000,
    currentItemId: "",
};

const elements = {
    state: document.querySelector("#state"),
    stateTitle: document.querySelector("#stateTitle"),
    stateDetail: document.querySelector("#stateDetail"),
    trackStage: document.querySelector("#trackStage"),
    cover: document.querySelector("#cover"),
    trackName: document.querySelector("#trackName"),
    trackArtists: document.querySelector("#trackArtists"),
};

boot();

async function boot() {
    await loadConfig();
    await refreshPlayback();
    window.setInterval(refreshPlayback, state.refreshMs);
}

async function loadConfig() {
    const configUrl = new URL("/api/config", window.location.origin);
    if (params.get("interval")) configUrl.searchParams.set("interval", params.get("interval"));

    try {
        const response = await fetch(configUrl, {cache: "no-store"});
        const config = await response.json();
        state.refreshMs = Math.max(2, Number(config.refreshSeconds || 5)) * 1000;
    } catch {
        showState("Spoted cannot read its config", "Check that the local overlay server is still running.");
    }
}

async function refreshPlayback() {
    try {
        const response = await fetch("/api/currently-playing", {cache: "no-store"});
        const payload = await response.json();

        if (!response.ok) {
            throw new Error(payload.error || "Spotify request failed.");
        }

        if (!payload.item || (hideWhenPaused && !payload.item.isPlaying)) {
            hideOverlay();
            return;
        }

        showTrack(payload.item);
    } catch (error) {
        if (showErrors) {
            showState("Spoted hit a Spotify snag", error.message || "Could not fetch playback.");
        } else {
            hideOverlay();
        }
    }
}

function showTrack(item) {
    if (state.currentItemId !== item.id) {
        elements.cover.src = item.imageUrl || "";
        state.currentItemId = item.id;
    }

    elements.trackName.textContent = item.name || "Unknown track";
    elements.trackArtists.textContent = item.artists?.filter(Boolean).join(" / ") || item.album || "";
    elements.trackStage.classList.toggle("paused", !item.isPlaying);
    elements.state.hidden = true;
    elements.trackStage.hidden = false;
}

function showState(title, detail) {
    elements.stateTitle.textContent = title;
    elements.stateDetail.textContent = detail;
    elements.trackStage.hidden = true;
    elements.state.hidden = false;
}

function hideOverlay() {
    elements.state.hidden = true;
    elements.trackStage.hidden = true;
}

function parseBoolean(value, defaultValue) {
    if (value === null || value === undefined || value === "") return defaultValue;
    return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}
