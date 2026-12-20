const DEFAULT_SOURCE = "unknown";
const DEFAULT_TYPE = "chat_message";
const SYSTEM_USER_NAME = "[system]";
const VALID_VISIBILITY = new Set(["public", "private"]);
const ROLE_ALIASES = new Map([
    ["broadcaster", "streamer"],
    ["channel_owner", "streamer"],
    ["owner", "streamer"],
    ["mod", "moderator"],
]);

const TRUSTED_ROLE_CONFIG = [
    {role: "streamer", level: "streamer", canGiveOperationalInstructions: true},
    {role: "moderator", level: "moderator", canGiveOperationalInstructions: true},
    {role: "vip", level: "vip", canGiveOperationalInstructions: false},
];

function normalizeString(value, fallback = "") {
    if (value === undefined || value === null) return fallback;
    return String(value).trim();
}

function requiresPublicAnswer(payload) {
    return payload.publicAnswerRequired === true;
}

function normalizeRoles(roles) {
    const entries = Array.isArray(roles) ? roles : typeof roles === "string" ? roles.split(",") : [];

    return [...new Set(entries
        .map(role => normalizeString(role).toLowerCase())
        .filter(Boolean)
        .map(role => ROLE_ALIASES.get(role) || role))];
}

function isSystemUser(name) {
    return name.toLowerCase() === SYSTEM_USER_NAME;
}

function deriveTrust(roles, name) {
    if (isSystemUser(name)) {
        return {
            level: "system",
            trusted: true,
            canGiveOperationalInstructions: true,
            hiddenIdentity: true,
        };
    }

    const roleConfig = TRUSTED_ROLE_CONFIG.find(config => roles.includes(config.role));

    return roleConfig
        ? {
            level: roleConfig.level,
            trusted: true,
            canGiveOperationalInstructions: roleConfig.canGiveOperationalInstructions,
            hiddenIdentity: false,
        }
        : {level: "viewer", trusted: false, canGiveOperationalInstructions: false, hiddenIdentity: false};
}

function normalizeUser(user) {
    if (!user || typeof user !== "object") return null;

    const name = normalizeString(user.name || user.username);
    if (!name) return null;

    const roles = normalizeRoles([
        ...normalizeRoles(user.roles),
        ...normalizeRoles(user.type),
        ...(isSystemUser(name) ? ["system"] : []),
    ]);

    const normalized = {
        name,
        roles,
        trust: deriveTrust(roles, name),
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
        publicAnswerRequired: requiresPublicAnswer(payload),
        profile: normalizeString(payload.profile),
        user: normalizeUser(payload.user),
        text,
        facts,
        timestamp: normalizeString(payload.timestamp, new Date().toISOString()),
        raw: payload,
    };
}
