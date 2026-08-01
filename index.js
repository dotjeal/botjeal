import express from "express";
import fs from "fs";
import dotenv from "dotenv";

import {OpenAIOperations} from "./openai_operations.js";
import {ContextBuilder} from "./context_builder.js";
import {ResponseGateway} from "./response_gateway.js";

dotenv.config();

const parseBoolean = (value, defaultValue = false) => {
    if (value === undefined || value === null || value === "") return defaultValue;
    return String(value).toLowerCase() === "true";
};

const PORT = parseInt(process.env.PORT) || 7345;
const HISTORY_LENGTH = parseInt(process.env.HISTORY_LENGTH) || 50;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const MODEL_NAME = process.env.MODEL_NAME || "gpt-4o-mini";
const ENABLE_GPT_ROUTE = parseBoolean(process.env.ENABLE_GPT_ROUTE, false);
const GPT_ROUTE_TOKEN = process.env.GPT_ROUTE_TOKEN;

if (!OPENAI_API_KEY) {
    console.log("No OPENAI_API_KEY found. Please set it as environment variable.");
}

const app = express();
app.use(express.json({extended: true, limit: "1mb"}));

const fileContext = fs.readFileSync("./file_context.txt", "utf8");
const openaiOperations = new OpenAIOperations(fileContext, OPENAI_API_KEY, MODEL_NAME, HISTORY_LENGTH);
const responseGateway = new ResponseGateway(openaiOperations, new ContextBuilder(fileContext));

function validateRouteToken(req, res) {
    if (!GPT_ROUTE_TOKEN) return true;

    const suppliedToken = req.get("x-botjeal-token") || req.query.token;
    if (suppliedToken === GPT_ROUTE_TOKEN) return true;

    res.status(401).type("text/plain").send("Unauthorized");
    return false;
}

app.get("/", (req, res) => {
    res.json({
        name: "botjeal",
        status: "ok",
        mode: "http-gateway",
        endpoints: ["/v1/respond", "/v1/decide"],
    });
});

app.post("/v1/decide", async (req, res) => {
    try {
        const decision = await responseGateway.decide(req.body);
        res.json(decision);
    } catch (error) {
        console.error(error);
        res.status(400).json({
            action: "silent",
            publicText: "",
            privateReason: error.message || "invalid request",
            confidence: 0,
        });
    }
});

app.post("/v1/respond", async (req, res) => {
    try {
        const text = await responseGateway.respond(req.body);
        res.type("text/plain").send(text);
    } catch (error) {
        console.error(error);
        res.status(400).type("text/plain").send("");
    }
});

app.get("/gpt/:text", async (req, res) => {
    if (!ENABLE_GPT_ROUTE) {
        return res.status(404).type("text/plain").send("Not found");
    }

    if (!validateRouteToken(req, res)) return;

    const text = await responseGateway.respond({
        source: "legacy_http",
        type: "chat_message",
        visibility: "public",
        respondable: true,
        text: req.params.text,
        timestamp: new Date().toISOString(),
    });

    res.type("text/plain").send(text);
});

app.listen(PORT, () => {
    console.log(`Botjeal HTTP gateway running on port ${PORT}`);
    console.log(`Model Name: ${MODEL_NAME}`);
    console.log(`History length: ${HISTORY_LENGTH}`);
});
