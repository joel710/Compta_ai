"use strict";

const path = require("path");

// ── Provider presets ──────────────────────────────────────────────────────────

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
    companiesDir: path.join(__dirname, "..", "data", "companies"),
  },

  // Mode: "local" (single user) or "saas" (multi-tenant with auth)
  mode: process.env.NUMERA_MODE || "local",

  // Auth (used in SaaS mode, optional in local mode)
  auth: {
    enabled: (process.env.AUTH_ENABLED || "false") === "true",
    secret: process.env.AUTH_SECRET || "numera-local-dev",
    tokenExpiry: parseInt(process.env.AUTH_TOKEN_EXPIRY || "86400", 10),
    // Default admin credentials (change in production)
    defaultUser: process.env.AUTH_USER || "admin",
    defaultPass: process.env.AUTH_PASS || "numera2025",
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
  exchange: {
    EUR: 655.957,
    USD: 610.5,
    GBP: 773.0,
    CHF: 686.0,
    MAD: 61.0,
    XOF: 1,
    XAF: 1,
    GHS: 38.5,
    NGN: 0.38,
    GNF: 0.071,
    CDF: 0.22,
    MGA: 0.13,
    KES: 4.7,
    TZS: 0.24,
    RWF: 0.47,
    MRU: 15.4,
    CVE: 5.95,
  },

  // Fiscal configuration by country
  fiscal: {
    SN: { name: "Sénégal", zone: "UEMOA", tva: 18, bic: 30, patente: true, cgu_seuil: 50000000, cnss: "IPRES", platform: "e-Tax" },
    CI: { name: "Côte d'Ivoire", zone: "UEMOA", tva: 18, bic: 25, patente: true, cgu_seuil: 50000000, cnss: "CNPS", platform: "eSINTAX" },
    ML: { name: "Mali", zone: "UEMOA", tva: 18, bic: 30, patente: true, cgu_seuil: 50000000, cnss: "INPS", platform: "DGI" },
    BF: { name: "Burkina Faso", zone: "UEMOA", tva: 18, bic: 27.5, patente: true, cgu_seuil: 50000000, cnss: "CNSS", platform: "eSINTAX" },
    BJ: { name: "Bénin", zone: "UEMOA", tva: 18, bic: 30, patente: true, cgu_seuil: 50000000, cnss: "CNSS", platform: "e-Services" },
    TG: { name: "Togo", zone: "UEMOA", tva: 18, bic: 27, patente: true, cgu_seuil: 60000000, cnss: "CNSS", platform: "e-Tax" },
    NE: { name: "Niger", zone: "UEMOA", tva: 19, bic: 30, patente: true, cgu_seuil: 50000000, cnss: "CNSS", platform: "DGI" },
    GW: { name: "Guinée-Bissau", zone: "UEMOA", tva: 15, bic: 25, patente: true, cgu_seuil: 50000000, cnss: "INSS", platform: "DGI" },
    CM: { name: "Cameroun", zone: "CEMAC", tva: 19.25, bic: 33, patente: true, cgu_seuil: 50000000, cnss: "CNPS", platform: "eSYGTAX" },
    GA: { name: "Gabon", zone: "CEMAC", tva: 18, bic: 30, patente: true, cgu_seuil: 60000000, cnss: "CNSS", platform: "e-Tax" },
    CG: { name: "Congo", zone: "CEMAC", tva: 18.9, bic: 30, patente: true, cgu_seuil: 50000000, cnss: "CNSS", platform: "DGI" },
    TD: { name: "Tchad", zone: "CEMAC", tva: 18, bic: 35, patente: true, cgu_seuil: 50000000, cnss: "CNPS", platform: "DGI" },
    CF: { name: "Centrafrique", zone: "CEMAC", tva: 19, bic: 30, patente: true, cgu_seuil: 50000000, cnss: "CNSS", platform: "DGI" },
    GQ: { name: "Guinée Équatoriale", zone: "CEMAC", tva: 15, bic: 35, patente: true, cgu_seuil: 50000000, cnss: "INSESO", platform: "DGI" },
    KM: { name: "Comores", zone: "OHADA", tva: 10, bic: 35, patente: true, cgu_seuil: 30000000, cnss: "CNSS", platform: "DGI" },
    GN: { name: "Guinée Conakry", zone: "OHADA", tva: 18, bic: 35, patente: true, cgu_seuil: 50000000, cnss: "CNSS", platform: "DGI" },
    CD: { name: "RD Congo", zone: "OHADA", tva: 16, bic: 30, patente: true, cgu_seuil: 80000000, cnss: "CNSS", platform: "DGI" },
  },
};

module.exports = config;
