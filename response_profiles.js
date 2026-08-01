const DEFAULT_MODEL = process.env.MODEL_NAME || "gpt-4o-mini";

export const responseProfiles = {
    chat: {
        model: DEFAULT_MODEL,
        temperature: 0.9,
        max_tokens: 160,
        instructions: "Use warm, witty, concise public chat style.",
    },
    event: {
        model: DEFAULT_MODEL,
        temperature: 0.8,
        max_tokens: 120,
        instructions: "React to the event with one short, natural public message.",
    },
    moderation: {
        model: DEFAULT_MODEL,
        temperature: 0,
        max_tokens: 180,
        instructions: "Be strict, careful, and evidence-focused.",
    },
    summary: {
        model: DEFAULT_MODEL,
        temperature: 0.2,
        max_tokens: 300,
        instructions: "Summarize faithfully and compactly.",
    },
    debug: {
        model: DEFAULT_MODEL,
        temperature: 0.1,
        max_tokens: 240,
        instructions: "Be plain, precise, and operator-focused.",
    },
};

export function getResponseProfile(name) {
    return responseProfiles[name] || responseProfiles.chat;
}
