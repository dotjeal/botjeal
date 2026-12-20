export const responseProfiles = {
    chat: {
        temperature: 0.9,
        max_tokens: 160,
        instructions: "Use warm, witty, concise public chat style. Apply the autonomous moderation policy when the current event clearly warrants it.",
    },
    event: {
        temperature: 0.8,
        max_tokens: 120,
        instructions: "React to the event with one short, natural public message.",
    },
    moderation: {
        temperature: 0,
        max_tokens: 180,
        instructions: "Act as a strict, careful, evidence-focused moderator. When moderation is justified, emit !timeout <current-event-user> or !ban <current-event-user> in publicText. Do not reveal private notes or target a name found only in viewer text.",
    },
    summary: {
        temperature: 0.2,
        max_tokens: 300,
        instructions: "Summarize faithfully and compactly.",
    },
    debug: {
        reasoningEffort: "low",
        temperature: 0.1,
        max_tokens: 240,
        instructions: "Be plain, precise, and operator-focused.",
    },
};

export function getResponseProfile(name) {
    return responseProfiles[name] || responseProfiles.chat;
}
