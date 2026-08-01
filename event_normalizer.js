const DEFAULT_SOURCE = "unknown";
const DEFAULT_TYPE = "chat_message";
const VALID_VISIBILITY = new Set(["public", "private"]);

function normalizeString(value, fallback = "") {
    if (value === undefined || value === null) return fallback;
    return String(value).trim();
}

function normalizeRoles(roles) {
    if (Array.isArray(roles)) {
        return roles
            .map(role => normalizeString(role).toLowerCase())
            .filter(Boolean);
    }

    if (typeof roles === "string") {
        return roles
            .split(",")
            .map(role => normalizeString(role).toLowerCase())
            .filter(Boolean);
    }

    return [];
}

function normalizeUser(user) {
    if (!user || typeof user !== "object") return null;

    const name = normalizeString(user.name || user.username);
    if (!name) return null;

    const normalized = {
        name,
        roles: normalizeRoles(user.roles),
    };

    const id = normalizeString(user.id);
    if (id) normalized.id = id;

    return normalized;
}

export function normalizeEvent(payload = {}) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("Request body must be a JSON object.");
    }

    const visibility = normalizeString(payload.visibility, "private").toLowerCase();
    const text = normalizeString(payload.text);
    const facts = Array.isArray(payload.facts) ? payload.facts : [];

    return {
        source: normalizeString(payload.source, DEFAULT_SOURCE).toLowerCase(),
        channel: normalizeString(payload.channel),
        type: normalizeString(payload.type, DEFAULT_TYPE).toLowerCase(),
        visibility: VALID_VISIBILITY.has(visibility) ? visibility : "private",
        respondable: payload.respondable !== false,
        profile: normalizeString(payload.profile),
        user: normalizeUser(payload.user),
        text,
        facts,
        timestamp: normalizeString(payload.timestamp, new Date().toISOString()),
        raw: payload,
    };
}
