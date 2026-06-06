"use strict";

const http  = require("http");
const https = require("https");

const DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "search_web",
      description: "Recherche sur internet via DuckDuckGo. Retourne titres, URLs et extraits. Utilise pour : benchmarks sectoriels, reglementations, actualites, taux de change, normes SYSCOHADA/OHADA.",
      parameters: {
        type: "object",
        properties: {
          query      : { type: "string",  description: "Requete de recherche (precise, en francais ou anglais)" },
          max_results: { type: "integer", description: "Nombre de resultats (1-10). Defaut : 5" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "fetch_url",
      description: "Recupere et extrait le contenu textuel d une URL. Utiliser apres search_web pour lire une source precise.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "URL complete (https://...)" },
        },
        required: ["url"],
      },
    },
  },
];

const LABELS = {
  search_web: "Recherche internet",
  fetch_url : "Lecture de page web",
};

function handles(name) { return name === "search_web" || name === "fetch_url"; }

async function execute(name, args) {
  if (name === "search_web") return searchWeb(args.query || "", args.max_results || 5);
  if (name === "fetch_url")  return fetchURL(args.url || "");
  return { error: `Unknown web tool: ${name}` };
}

// ── DuckDuckGo HTML search ─────────────────────────────────────────────────

async function searchWeb(query, maxResults = 5) {
  return new Promise((resolve) => {
    const q = encodeURIComponent(query.slice(0, 200));
    const req = https.request({
      hostname: "html.duckduckgo.com",
      path    : `/html/?q=${q}&kl=fr-fr`,
      method  : "GET",
      headers : {
        "User-Agent"     : "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36",
        "Accept"         : "text/html,application/xhtml+xml",
        "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
      },
    }, (res) => {
      let raw = "";
      res.setEncoding("utf8");
      res.on("data", (c) => { if (raw.length < 300_000) raw += c; });
      res.on("end", () => {
        const results  = [];
        const snippets = [];
        const reSnip   = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
        const reLink   = /<a[^>]+class="result__a"[^>]+href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;

        let m;
        while ((m = reSnip.exec(raw))  !== null && snippets.length < 10)
          snippets.push(m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());

        let idx = 0;
        while ((m = reLink.exec(raw)) !== null && results.length < maxResults) {
          let href = m[1];
          const uddg = href.match(/uddg=([^&]+)/);
          if (uddg) href = decodeURIComponent(uddg[1]);
          if (!href.startsWith("http")) continue;
          results.push({
            rank   : results.length + 1,
            url    : href,
            title  : m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
            snippet: snippets[idx++] || "",
          });
        }

        resolve(results.length > 0 ? { query, results } : {
          query, results: [],
          message: "No results. Try a different query or use fetch_url directly.",
        });
      });
    });

    req.setTimeout(12_000, () => { req.destroy(); resolve({ query, error: "Search timeout (12s)" }); });
    req.on("error", (e) => resolve({ query, error: e.message }));
    req.end();
  });
}

// ── URL fetch ──────────────────────────────────────────────────────────────

async function fetchURL(targetUrl, maxChars = 10_000) {
  const MAX_REDIRECTS = 5;
  let redirects = 0;

  const doFetch = (u) => new Promise((resolve) => {
    if (redirects >= MAX_REDIRECTS) return resolve({ url: u, error: "Too many redirects" });

    let parsed;
    try { parsed = new URL(u); } catch { return resolve({ url: u, error: "Invalid URL" }); }

    const transport = parsed.protocol === "https:" ? https : http;
    const options = {
      hostname: parsed.hostname,
      port    : parsed.port || (parsed.protocol === "https:" ? 443 : 80),
      path    : parsed.pathname + parsed.search,
      method  : "GET",
      headers : {
        "User-Agent"     : "Mozilla/5.0 (compatible; Numera/2.0)",
        "Accept"         : "text/html,application/xhtml+xml,text/plain,*/*",
        "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
      },
    };

    const req = transport.request(options, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        redirects++;
        res.resume();
        doFetch(new URL(res.headers.location, u).href).then(resolve);
        return;
      }

      let raw = "";
      res.setEncoding("utf8");
      res.on("data", (c) => { if (raw.length < 500_000) raw += c; });
      res.on("end", () => {
        const title = (raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]
          ?.replace(/\s+/g, " ").trim() ?? u;

        const text = raw
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<style[\s\S]*?<\/style>/gi,  " ")
          .replace(/<!--[\s\S]*?-->/g,            " ")
          .replace(/<[^>]+>/g,                    " ")
          .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
          .replace(/\s+/g, " ").trim()
          .slice(0, maxChars);

        resolve({ url: u, title, text, status: res.statusCode, length: text.length });
      });
    });

    req.setTimeout(15_000, () => { req.destroy(); resolve({ url: u, error: "Timeout (15s)" }); });
    req.on("error", (e) => resolve({ url: u, error: e.message }));
    req.end();
  });

  return doFetch(targetUrl);
}

module.exports = { DEFINITIONS, LABELS, handles, execute };
