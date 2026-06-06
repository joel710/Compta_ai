"use strict";

const http   = require("http");
const https  = require("https");
const config = require("../config");

/**
 * LLMClient
 *
 * A minimal HTTP client for OpenAI-compatible chat completion endpoints.
 * Compatible with: OpenAI, Groq, Together, Fireworks, Ollama (>= 0.1.24),
 * llama.cpp (with --jinja), LM Studio, DeepSeek, and any endpoint that
 * implements POST /v1/chat/completions per the OpenAI specification.
 *
 * Tool calling uses the standard function-calling schema. Providers that
 * partially support the spec (e.g. Ollama with certain models) will fall
 * back gracefully — the loop treats responses without tool_calls as final.
 */
class LLMClient {
  constructor(cfg) {
    this.baseUrl     = cfg.baseUrl;
    this.apiKey      = cfg.apiKey;
    this.model       = cfg.model;
    this.temperature = cfg.temperature;
    this.maxTokens   = cfg.maxTokens;
    this.timeout     = cfg.timeout;
    this.provider    = cfg.provider;
  }

  _headers(bodyByteLength) {
    const h = {
      "Content-Type"  : "application/json",
      "Content-Length": bodyByteLength,
    };
    if (this.apiKey) h["Authorization"] = `Bearer ${this.apiKey}`;
    // Anthropic requires its own version header (for native API, not via proxy)
    if (this.provider === "anthropic") h["anthropic-version"] = "2023-06-01";
    return h;
  }

  _payload(messages, tools) {
    const p = {
      model      : this.model,
      messages,
      temperature: this.temperature,
      max_tokens : this.maxTokens,
    };
    if (tools && tools.length > 0) {
      p.tools       = tools;
      p.tool_choice = "auto";
    }
    return p;
  }

  /**
   * Send a non-streaming chat request.
   *
   * @param {Array}        messages  - Message array in OpenAI format
   * @param {Array|null}   tools     - Tool definitions array, or null
   * @returns {Promise<object>}      - Normalised OpenAI response object
   */
  chat(messages, tools = null) {
    return new Promise((resolve, reject) => {
      const body   = JSON.stringify(this._payload(messages, tools));
      const target = new URL(`${this.baseUrl}/chat/completions`);
      const secure = target.protocol === "https:";
      const tp     = secure ? https : http;

      const options = {
        hostname: target.hostname,
        port    : target.port || (secure ? 443 : 80),
        path    : target.pathname + (target.search || ""),
        method  : "POST",
        headers : this._headers(Buffer.byteLength(body)),
      };

      const req = tp.request(options, (res) => {
        let raw = "";
        res.on("data", (c) => { raw += c; });
        res.on("end", () => {
          try {
            const parsed = JSON.parse(raw);
            if (parsed.error) {
              return reject(new Error(
                `[${this.provider}] ${parsed.error.message || JSON.stringify(parsed.error)}`
              ));
            }
            resolve(this._normalise(parsed));
          } catch {
            reject(new Error(
              `[${this.provider}] Non-JSON response (HTTP ${res.statusCode}): ${raw.slice(0, 300)}`
            ));
          }
        });
      });

      req.setTimeout(this.timeout, () => {
        req.destroy();
        reject(new Error(`[${this.provider}] Timed out after ${this.timeout}ms`));
      });
      req.on("error", (e) => reject(new Error(`[${this.provider}] Network error: ${e.message}`)));
      req.write(body);
      req.end();
    });
  }

  /**
   * Normalise provider-specific response variants to the standard OpenAI schema.
   *
   * Handles Ollama native-format responses returned when the /api/chat path is
   * accidentally called instead of /v1/chat/completions.
   */
  _normalise(raw) {
    if (!raw.choices && raw.message) {
      return {
        choices: [{
          index        : 0,
          message      : raw.message,
          finish_reason: raw.done ? "stop" : "stop",
        }],
        model: raw.model,
      };
    }
    return raw;
  }
}

// Singleton client using the active configuration
const defaultClient = new LLMClient(config.llm);

module.exports = { LLMClient, defaultClient };
