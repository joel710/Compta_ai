"use strict";

const path = require("path");

// ── Provider presets ──────────────────────────────────────────────────────────
// baseUrl must include /v1. Model is the default when LLM_MODEL is not set.

const PROVIDERS = {
  openai: {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o",
    requiresKey: true,
  },
  anthropic: {
    baseUrl: "https://api.anthropic.com/v1",
    model: "claude-3-5-sonnet-20241022",
    requiresKey: true,
  },
  groq: {
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.1-70b-versatile",
    requiresKey: true,
  },
  together: {
    baseUrl: "https://api.together.xyz/v1",
    model: "meta-llama/Llama-3.1-8B-Instruct-Turbo",
    requiresKey: true,
  },
  fireworks: {
    baseUrl: "https://api.fireworks.ai/inference/v1",
    model: "accounts/fireworks/models/llama-v3p1-70b-instruct",
    requiresKey: true,
  },
  ollama: {
    baseUrl: "http://localhost:11434/v1",
    model: "llama3.1",
    requiresKey: false,
  },
  llamacpp: {
    baseUrl: "http://localhost:8080/v1",
    model: "local",
    requiresKey: false,
  },
  lmstudio: {
    baseUrl: "http://localhost:1234/v1",
    model: "local",
    requiresKey: false,
  },
  deepseek: {
    baseUrl: "http://localhost:3001/v1",
    model: "deepseek-v4-flash",
    requiresKey: false,
  },
  custom: {
    baseUrl: "http://localhost:3001/v1",
    model: "default",
    requiresKey: false,
  },
};

// Auto-detect provider from URL when LLM_PROVIDER is not explicitly set
function detectProvider(rawUrl) {
  const u = (rawUrl || "").toLowerCase();
  if (u.includes("openai.com")) return "openai";
  if (u.includes("anthropic.com")) return "anthropic";
  if (u.includes("groq.com")) return "groq";
  if (u.includes("together.xyz")) return "together";
  if (u.includes("fireworks.ai")) return "fireworks";
  if (u.includes(":11434")) return "ollama";
  if (u.includes(":8080") && !u.includes("openai")) return "llamacpp";
  if (u.includes(":1234")) return "lmstudio";
  if (u.includes(":3001")) return "deepseek";
  return "custom";
}

const providerName = (
  process.env.LLM_PROVIDER ||
  (process.env.LLM_API_URL
    ? detectProvider(process.env.LLM_API_URL)
    : "deepseek")
).toLowerCase();
const providerPreset = PROVIDERS[providerName] || PROVIDERS.custom;

const config = {
  server: {
    port: parseInt(process.env.PORT || "3002", 10),
    dataDir: path.join(__dirname, "..", "data"),
    publicDir: path.join(__dirname, "..", "public"),
  },

  llm: {
    provider: providerName,
    preset: providerPreset,
    baseUrl: (process.env.LLM_API_URL || providerPreset.baseUrl).replace(
      /\/$/,
      "",
    ),
    apiKey: process.env.LLM_API_KEY || "",
    model: process.env.LLM_MODEL || providerPreset.model,
    temperature: parseFloat(process.env.LLM_TEMPERATURE || "0.2"),
    maxTokens: parseInt(process.env.LLM_MAX_TOKENS || "4096", 10),
    timeout: parseInt(process.env.LLM_TIMEOUT || "120000", 10),
  },

  // Exchange rates: 1 source unit = X FCFA
  // EUR rate is the official fixed BCEAO peg (UEMOA/CEMAC zones)
  exchange: {
    EUR: 655.957,
    USD: 610.5,
    GBP: 773.0,
    CHF: 686.0,
    MAD: 61.0,
    XOF: 1,
    XAF: 1, // CEMAC franc, parity with XOF
  },
};

module.exports = config;
