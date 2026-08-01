import {normalizeEvent} from "./event_normalizer.js";
import {getResponseProfile} from "./response_profiles.js";

export class ResponseGateway {
    constructor(openaiOperations, contextBuilder) {
        this.openaiOperations = openaiOperations;
        this.contextBuilder = contextBuilder;
    }

    async decide(payload) {
        const event = normalizeEvent(payload);
        const profile = getResponseProfile(event.profile || this.profileForEvent(event));

        this.contextBuilder.remember(event);

        if (!event.respondable) {
            return {
                action: "silent",
                publicText: "",
                privateReason: "Event is marked non-respondable.",
                confidence: 1,
            };
        }

        const messages = this.contextBuilder.buildMessages(event, profile);
        const decision = await this.openaiOperations.make_decision_call(messages, profile);

        return this.normalizeDecision(decision);
    }

    async respond(payload) {
        const decision = await this.decide(payload);
        return decision.action === "respond" ? decision.publicText : "";
    }

    profileForEvent(event) {
        if (event.type.includes("moderation")) return "moderation";
        if (["subscription", "sub", "raid", "follow", "gift", "user_join"].includes(event.type)) return "event";
        return "chat";
    }

    normalizeDecision(decision) {
        const action = decision?.action === "respond" && decision?.publicText ? "respond" : "silent";
        return {
            action,
            publicText: action === "respond" ? String(decision.publicText).trim().slice(0, 399) : "",
            privateReason: String(decision?.privateReason || ""),
            confidence: Number(decision?.confidence) || 0,
        };
    }
}
