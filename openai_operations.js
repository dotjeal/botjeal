// Import modules
import OpenAI from "openai";

export class OpenAIOperations {
    constructor(file_context, openai_key, model_name, history_length) {
        this.messages = [{role: "system", content: file_context}];
        this.openai = new OpenAI({
            apiKey: openai_key,
        });
        this.model_name = model_name;
        this.history_length = history_length;
    }

    check_history_length() {
        // Use template literals to concatenate strings
        console.log(`Conversations in History: ${((this.messages.length / 2) -1)}/${this.history_length}`);
        if(this.messages.length > ((this.history_length * 2) + 1)) {
            console.log('Message amount in history exceeded. Removing oldest user and agent messages.');
            // Keep the system message and remove the oldest user/assistant pair
            this.messages.splice(1, 2);
        }
    }

    // Helper method to clear conversation history while keeping the system message
    clear_history() {
        if (this.messages.length > 0) {
            const systemMessage = this.messages[0]; // Preserve system message
            this.messages = [systemMessage];
        }
    }

    async make_openai_call(text) {
        try {
            //Add user message to  messages
            this.messages.push({role: "user", content: text});

            //Check if message history is exceeded
            this.check_history_length();

            // Use await to get the response from openai
            const response = await this.openai.chat.completions.create({
                model: this.model_name,
                messages: this.messages,
                temperature: 1,
                max_tokens: 256,
                top_p: 1,
                frequency_penalty: 0,
                presence_penalty: 0,
            });

            // Check if response has choices
            if (response.choices) {
                let agent_response = response.choices[0].message.content;
                console.log(`Agent Response: ${agent_response}`);
                this.messages.push({role: "assistant", content: agent_response});
                return agent_response;
            } else {
                // Handle the case when no choices are returned
                throw new Error("No choices returned from openai");
            }
        } catch (error) {
            // Handle any errors that may occur
            console.error(error);
            return "Sorry, something went wrong. Please try again later.";
        }
    }

    async make_decision_call(messages, profile = {}) {
        const supportsLunaReasoning = this.model_name === "gpt-6-luna" || this.model_name === "gpt-5.6-luna";
        const reasoning = supportsLunaReasoning ? {effort: profile.reasoningEffort ?? "none"} : undefined;
        const reasoningEnabled = reasoning !== undefined && reasoning.effort !== "none";

        try {
            const response = await this.openai.responses.create({
                model: this.model_name,
                input: messages.map(message => ({
                    role: message.role === "system" ? "developer" : message.role,
                    content: message.content,
                })),
                tools: [{type: "web_search"}],
                text: {
                    format: {
                        type: "json_schema",
                        name: "botjeal_decision",
                        strict: true,
                        schema: {
                            type: "object",
                            additionalProperties: false,
                            required: ["action", "publicText", "privateReason", "confidence"],
                            properties: {
                                action: {type: "string", enum: ["respond", "silent"]},
                                publicText: {type: "string"},
                                privateReason: {type: "string"},
                                confidence: {type: "number", minimum: 0, maximum: 1},
                            },
                        },
                    },
                },
                reasoning,
                temperature: reasoningEnabled ? undefined : profile.temperature ?? 0.7,
                max_output_tokens: reasoningEnabled ? 1024 : profile.max_tokens || 180,
                store: false,
            });

            return {
                ...JSON.parse(response.output_text || "{}"),
                webSearchUsed: response.output?.some(item => item.type === "web_search_call") || false,
                sources: this.extractWebSources(response),
            };
        } catch (error) {
            console.error("Decision call failed:", error);
            return {
                action: "silent",
                publicText: "",
                privateReason: "decision call failed",
                confidence: 0,
            };
        }
    }

    extractWebSources(response) {
        const seen = new Set();

        return (response.output || [])
            .flatMap(item => item.content || [])
            .flatMap(content => content.annotations || [])
            .filter(annotation => annotation.type === "url_citation" && annotation.url)
            .map(annotation => ({
                title: String(annotation.title || "Source").trim(),
                url: String(annotation.url).trim(),
            }))
            .filter(source => /^https?:\/\//i.test(source.url) && !seen.has(source.url) && seen.add(source.url));
    }

    async make_openai_call_completion(text) {
        try {
            // Use the chat completion API instead of the deprecated completions API
            const response = await this.openai.chat.completions.create({
              model: this.model_name, // Use the configured model instead of the deprecated one
              messages: [
                {role: "system", content: "You are a helpful assistant."},
                {role: "user", content: text}
              ],
              temperature: 1,
              max_tokens: 256,
              top_p: 1,
              frequency_penalty: 0,
              presence_penalty: 0,
            });

            // Check if response has choices
            if (response.choices) {
                let agent_response = response.choices[0].message.content;
                console.log(`Agent Response: ${agent_response}`);
                return agent_response;
            } else {
                // Handle the case when no choices are returned
                throw new Error("No choices returned from openai");
            }
        } catch (error) {
            // Handle any errors that may occur
            console.error(error);
            return "Sorry, something went wrong. Please try again later.";
        }
    }
}
