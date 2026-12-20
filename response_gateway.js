import {normalizeEvent} from "./event_normalizer.js";
import {getResponseProfile} from "./response_profiles.js";

function isCommandMessage(text) {
    return String(text || "").trimStart().startsWith("!");
}

export class ResponseGateway {
    constructor(openaiOperations, contextBuilder) {
        this.openaiOperations = openaiOperations;
        this.contextBuilder = contextBuilder;
    }

    async decide(payload) {
        const event = normalizeEvent(payload);
        const profile = getResponseProfile(event.profile || this.profileForEvent(event));

        if (isCommandMessage(event.text)) {
            return {
                action: "silent",
                publicText: "",
                privateReason: "Event begins with a command marker.",
                confidence: 1,
                webSearchUsed: false,
                sources: [],
            };
        }

        this.contextBuilder.remember(event);

        if (event.publicAnswerRequired && event.visibility !== "public") {
            return {
                action: "silent",
                publicText: "",
                privateReason: "A public answer was requested for a private event.",
                confidence: 1,
                webSearchUsed: false,
                sources: [],
            };
        }

        if (!event.respondable && !event.publicAnswerRequired) {
            return {
                action: "silent",
                publicText: "",
                privateReason: "Event is marked non-respondable.",
                confidence: 1,
                webSearchUsed: false,
                sources: [],
            };
        }

        const messages = this.contextBuilder.buildMessages(event, profile);
        const decision = await this.openaiOperations.make_decision_call(messages, profile);

        return this.normalizeDecision(decision, event);
    }

    async respond(payload) {
        const decision = await this.decide(payload);
        return decision.action === "respond" ? decision.publicText : "";
    }

    profileForEvent(event) {
        if (event.type.includes("moderation")) return "moderation";
        if (event.type === "info" && event.publicAnswerRequired) return "event";
        if (["subscription", "sub", "raid", "follow", "gift", "user_join"].includes(event.type)) return "event";
        return "chat";
    }

    normalizeDecision(decision, event = {}) {
        const modelResponded = decision?.action === "respond" && decision?.publicText;
        const publicAnswerRequired = event.publicAnswerRequired && event.visibility === "public";
        const action = modelResponded || publicAnswerRequired ? "respond" : "silent";
        const publicText = modelResponded
            ? String(decision.publicText).trim().slice(0, 399)
            : publicAnswerRequired ? "Acknowledged." : "";

        return {
            action,
            publicText,
            privateReason: modelResponded
                ? String(decision?.privateReason || "")
                : publicAnswerRequired ? "Public answer fallback applied." : String(decision?.privateReason || ""),
            confidence: Number(decision?.confidence) || 0,
            webSearchUsed: Boolean(decision?.webSearchUsed),
            sources: Array.isArray(decision?.sources)
                ? decision.sources.slice(0, 8).map(source => ({
                    title: String(source?.title || "Source").trim().slice(0, 240),
                    url: String(source?.url || "").trim(),
                })).filter(source => /^https?:\/\//i.test(source.url))
                : [],
        };
    }
}
