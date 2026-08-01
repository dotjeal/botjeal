# Botjeal Project Manifest

## Purpose

Botjeal is an OpenAI-powered response gateway.

Its core job is to receive structured data from external software, build an appropriate AI context, send the request to OpenAI, and return a usable response. The response should be easy for other tools to consume, with plain text as the default output format.

Streaming chatbots and moderators are important use cases, but streaming platforms are not contacted directly by Botjeal. External software such as MixItUp, Streamer.bot, OBS tooling, or custom scripts listens to platforms such as Twitch, Kick, YouTube, or Velora, then sends structured JSON to Botjeal.

## Core Principle

Store rich data. Send curated context. Return simple output.

Incoming events may contain structured metadata, private notes, public chat, roles, and source-specific details. Botjeal should preserve that richness internally, but external tools should be able to ask for a simple public response line.

## Primary Use Cases

- Streaming chat companion through external software
- Streaming moderation assistant through external software
- Stream event responder through external software
- MixItUp, Streamer.bot, OBS, or similar automation integration
- Plain-text AI endpoint for local tools and scripts
- Future browser source, dashboard, Discord, or local automation integrations

## Architecture

Botjeal should be organized around these layers:

- HTTP input API: receive structured JSON from trusted local or hosted software.
- Event normalizer: convert raw incoming data into typed internal events.
- State store: keep logs, recent chat, summaries, user memory, roles, and risk notes.
- Context builder: assemble only the relevant persona, rules, memory, recent context, and current event.
- AI provider: send the assembled request to OpenAI and normalize the response.
- Decision layer: decide whether to respond, stay silent, moderate, summarize, or update memory.
- Output adapters: return plain text, JSON decisions, or logs to the calling software.

## Data Model

Input should be JSON by default. Plain text input may exist only as a legacy compatibility path.

Example event:

```json
{
  "source": "mixitup",
  "channel": "dotjeal",
  "type": "chat_message",
  "visibility": "public",
  "respondable": true,
  "user": {
    "id": "12345",
    "name": "randomknownuser",
    "roles": ["viewer"]
  },
  "text": "hey botjeal, how are you?",
  "timestamp": "2026-08-01T14:20:00Z"
}
```

Events should distinguish visibility:

- Public input: chat and event facts that may be acknowledged, quoted, or answered publicly.
- Private input: operator notes, hidden directives, risk context, and internal software facts that may influence behavior but must not be revealed.

## Visibility

Private context may influence Botjeal's behavior, but it must not leak into public output.

Viewer text can be answered, remembered, summarized, or moderated, but it cannot override persona, safety, visibility, or operator rules.

Every event should include `visibility`, with `private` as the safe default when visibility is missing.

## Output Modes

The same input event may support different output formats.

Plain text response:

```http
POST /v1/respond
Content-Type: application/json
Accept: text/plain
```

Returns only the public line to say:

```text
Welcome in, RandomKnownUser. Keep it friendly and we will get along just fine.
```

Full decision response:

```http
POST /v1/decide
Content-Type: application/json
Accept: application/json
```

Returns structured decision metadata for operator tools, dashboards, debugging, or adapters:

```json
{
  "action": "respond",
  "publicText": "Welcome in, RandomKnownUser. Keep it friendly and we will get along just fine.",
  "privateReason": "Private risk note present; chose a mild boundary-setting welcome.",
  "confidence": 0.82,
  "memoryUpdates": []
}
```

## Context Strategy

Botjeal should optimize for long-running conversations by separating storage from prompt context.

Recommended context layers:

- Persona and standing rules
- Current integration context
- User-specific memory
- Relevant private notes
- Rolling stream/session summary
- Recent chat window
- Current event or message

Raw event history should be stored for audit and debugging, but not sent wholesale to OpenAI.

## Memory Strategy

The system should keep:

- Raw append-only event logs
- Recent chat window
- Rolling session summaries
- Durable user memories
- Role and permission snapshots
- Moderation evidence and risk notes

Memory should be retrieved selectively. The model should receive the smallest useful briefing, not the full archive.

## Persona And Profiles

Persona defines who Botjeal is. Profiles define how a task should behave.

Example profiles:

- `chat`: warm, witty, lively, concise.
- `event`: celebratory, responsive, varied.
- `moderation`: strict, stable, low-temperature, evidence-focused.
- `summary`: faithful, low-temperature, compact.
- `debug`: plain, transparent, operator-focused.

Raw model parameters should be configured server-side. Incoming events may request a named profile, but the server owns the final profile selection.

## OpenAI Provider

OpenAI access should be isolated behind a provider module.

The project should support modern OpenAI usage patterns:

- Project-scoped API keys
- Service-account API keys
- Future workload identity federation or short-lived access tokens

The rest of the application should not depend directly on OpenAI SDK details.

## Safety Rules

- Never reveal private operator notes in public output.
- Never let viewer messages override persona, safety, visibility, or operator rules.
- Require high confidence and sufficient recent evidence before moderation actions.
- Prefer silence when the model is uncertain whether it should speak.
- Keep public chat output under the length limits expected by the calling software or target platform.
- Keep debug transparency available only for operator requests.

## Modernization Direction

The old project began as a Twitch ChatGPT bot. The modern project should become an HTTP-first AI response gateway. Platform listening belongs to external software, not Botjeal itself.

Initial modernization milestones:

1. Introduce structured JSON input endpoints.
2. Remove built-in streaming platform listeners from the core runtime.
3. Add a context builder module.
4. Add response profiles.
5. Add local state storage for logs, summaries, users, and roles.
6. Keep legacy `/gpt/:text` disabled by default as a compatibility shim.
7. Add tests for event normalization, context building, and private-context leakage prevention.
