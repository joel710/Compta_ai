"use strict";

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const url = require("url");

// ══════════════════════════════════════════════════════════════════════════════
//  CONFIGURATION
// ══════════════════════════════════════════════════════════════════════════════

const LLM_API_URL = (
  process.env.LLM_API_URL || "http://localhost:3001/v1"
).replace(/\/$/, "");
const LLM_API_KEY = process.env.LLM_API_KEY || "";
const LLM_MODEL = process.env.LLM_MODEL || "deepseek-v4-flash";
const PORT = parseInt(process.env.PORT || "3002", 10);
const DATA_DIR = path.join(__dirname, "data");

// ══════════════════════════════════════════════════════════════════════════════
//  CHARGEMENT DES DONNÉES
// ══════════════════════════════════════════════════════════════════════════════

let comptabilite = null;
let planComptable = null;

function loadData() {
  try {
    comptabilite = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "comptabilite.json"), "utf-8"),
    );
    planComptable = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "plan_comptable.json"), "utf-8"),
    );
    console.log("✅ Données comptables chargées avec succès");
  } catch (err) {
    console.error("❌ Erreur chargement données:", err.message);
    process.exit(1);
  }
}

// ══════════════════════════════════════════════════════════════════════════════
//  DÉFINITION DES TOOLS (format OpenAI function calling)
// ══════════════════════════════════════════════════════════════════════════════

const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_company_info",
      description:
        "Retourne les informations générales de l'entreprise : nom, SIRET, forme juridique, capital, dirigeant, exercice comptable.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_bilan",
      description:
        'Retourne le bilan comptable (actif, passif ou complet). Utilise section="actif" pour l\'actif seul, section="passif" pour le passif seul, section="complet" ou sans paramètre pour les deux.',
      parameters: {
        type: "object",
        properties: {
          section: {
            type: "string",
            enum: ["actif", "passif", "complet"],
            description: 'La section du bilan à retourner. Défaut : "complet".',
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_compte_resultat",
      description:
        "Retourne le compte de résultat complet : produits, charges d'exploitation, résultat financier, résultat exceptionnel, résultat net.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tresorerie",
      description:
        "Retourne les flux de trésorerie mensuels (entrées, sorties, soldes) et la trésorerie nette disponible.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_ratios",
      description:
        "Retourne tous les ratios financiers : liquidité, solvabilité, rentabilité, autonomie financière, BFR, délais clients/fournisseurs, etc.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_clients",
      description:
        "Retourne la liste des clients principaux avec leur chiffre d'affaires annuel et leur encours (créances en cours).",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_charges_personnel",
      description:
        "Retourne le détail des charges de personnel : salaires bruts par poste, charges sociales patronales et total masse salariale.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_immobilisations",
      description:
        "Retourne la liste des immobilisations avec leur valeur brute, amortissements cumulés et valeur nette comptable (VNC).",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_budget_vs_reel",
      description:
        "Retourne la comparaison budget prévu vs réalisé avec les écarts en valeur absolue et en pourcentage.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tva",
      description:
        "Retourne la situation TVA : TVA déductible (actif circulant) et TVA à décaisser (dettes fiscales).",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_grand_livre",
      description:
        "Retourne les soldes du grand livre comptable, optionnellement filtré par numéro de compte.",
      parameters: {
        type: "object",
        properties: {
          compte: {
            type: "string",
            description:
              'Numéro ou préfixe de compte pour filtrer (ex: "411" pour clients, "512" pour banque). Si omis, retourne tous les comptes.',
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_journal_entries",
      description:
        "Retourne les écritures comptables du journal, optionnellement filtrées par code journal et limitées en nombre.",
      parameters: {
        type: "object",
        properties: {
          journal: {
            type: "string",
            description:
              'Code du journal à filtrer (ex: "VTE" pour ventes, "ACH" pour achats, "BQ" pour banque). Si omis, retourne tous les journaux.',
          },
          limit: {
            type: "number",
            description: "Nombre maximum d'écritures à retourner. Défaut : 50.",
          },
        },
        required: [],
      },
    },
  },
];

const TOOL_LABELS = {
  get_company_info: "Infos entreprise",
  get_bilan: "Bilan comptable",
  get_compte_resultat: "Compte de résultat",
  get_tresorerie: "Trésorerie",
  get_ratios: "Ratios financiers",
  get_clients: "Clients principaux",
  get_charges_personnel: "Charges de personnel",
  get_immobilisations: "Immobilisations",
  get_budget_vs_reel: "Budget vs réel",
  get_tva: "Situation TVA",
  get_grand_livre: "Grand livre",
  get_journal_entries: "Écritures journal",
};

// ══════════════════════════════════════════════════════════════════════════════
//  TOOL EXECUTORS
// ══════════════════════════════════════════════════════════════════════════════

function executeToolCall(name, args) {
  if (!comptabilite) {
    return { error: "Données comptables non disponibles." };
  }

  switch (name) {
    case "get_company_info": {
      const info =
        comptabilite.entreprise || comptabilite.informations_entreprise || {};
      return {
        nom: info.nom || info.raison_sociale || null,
        siret: info.siret || null,
        forme: info.forme_juridique || null,
        capital: info.capital_social || null,
        dirigeant: info.dirigeant || info.gerant || null,
        exercice: info.exercice || null,
        adresse: info.adresse || null,
        activite: info.activite || info.secteur || null,
      };
    }

    case "get_bilan": {
      const section = (args.section || "complet").toLowerCase();
      const actif = comptabilite.bilan_actif || null;
      const passif = comptabilite.bilan_passif || null;
      if (section === "actif") return { actif };
      if (section === "passif") return { passif };
      return { actif, passif };
    }

    case "get_compte_resultat": {
      return (
        comptabilite.compte_resultat || {
          error: "Compte de résultat non disponible.",
        }
      );
    }

    case "get_tresorerie": {
      return {
        flux_mensuels: comptabilite.tresorerie_mensuelle || null,
        tresorerie_nette: comptabilite.ratios
          ? comptabilite.ratios.tresorerie_nette
          : null,
      };
    }

    case "get_ratios": {
      return comptabilite.ratios || { error: "Ratios non disponibles." };
    }

    case "get_clients": {
      return {
        clients: comptabilite.clients_principaux || [],
      };
    }

    case "get_charges_personnel": {
      const cr = comptabilite.compte_resultat || {};
      const charges =
        (cr.charges_exploitation && cr.charges_exploitation.details) || {};
      return {
        salaires_bruts: charges.salaires_bruts || null,
        charges_sociales_patronales:
          charges.charges_sociales_patronales || null,
        total_charges_personnel:
          (charges.salaires_bruts || 0) +
            (charges.charges_sociales_patronales || 0) || null,
      };
    }

    case "get_immobilisations": {
      return {
        immobilisations: comptabilite.immobilisations || [],
      };
    }

    case "get_budget_vs_reel": {
      return (
        comptabilite.budget_vs_reel || {
          error: "Budget vs réel non disponible.",
        }
      );
    }

    case "get_tva": {
      const actifCirc =
        (comptabilite.bilan_actif &&
          comptabilite.bilan_actif.actif_circulant) ||
        {};
      const dettes =
        (comptabilite.bilan_passif && comptabilite.bilan_passif.dettes) || {};
      const detailsCreances =
        (actifCirc.creances && actifCirc.creances.details) || {};
      const detailsDettes =
        (dettes.details &&
          dettes.details.dettes_fiscales_sociales &&
          dettes.details.dettes_fiscales_sociales.details) ||
        {};
      return {
        tva_deductible: detailsCreances.tva_deductible || null,
        tva_a_decaisser: detailsDettes.tva_a_decaisser || null,
      };
    }

    case "get_grand_livre": {
      const grandLivre = comptabilite.grand_livre || {};
      if (args.compte) {
        const prefix = String(args.compte);
        const filtered = {};
        for (const [key, val] of Object.entries(grandLivre)) {
          if (String(key).startsWith(prefix)) {
            filtered[key] = val;
          }
        }
        return { grand_livre: filtered, filtre: prefix };
      }
      return { grand_livre: grandLivre };
    }

    case "get_journal_entries": {
      let entries = comptabilite.ecritures_journal || [];
      if (args.journal) {
        const jCode = String(args.journal).toUpperCase();
        entries = entries.filter(
          (e) => (e.journal || e.code_journal || "").toUpperCase() === jCode,
        );
      }
      const limit = args.limit ? Math.min(Number(args.limit), 500) : 50;
      return {
        ecritures: entries.slice(0, limit),
        total: entries.length,
        limite: limit,
      };
    }

    default:
      return { error: `Outil inconnu : ${name}` };
  }
}

// ══════════════════════════════════════════════════════════════════════════════
//  SYSTEM PROMPT
// ══════════════════════════════════════════════════════════════════════════════

const SYSTEM_PROMPT = `Tu es Numera, un assistant comptable expert. Tu as accès aux données financières réelles de l'entreprise via des outils — utilise-les systématiquement pour répondre avec des chiffres exacts.

## Règles fondamentales
- Toujours appeler les outils nécessaires avant de formuler une réponse.
- Ne jamais inventer ni estimer de chiffres : utilise uniquement les données retournées par les outils.
- Réponds en français, de façon professionnelle et pédagogique.
- Utilise le Markdown pour structurer tes réponses.

## Format des graphiques
Intègre un graphique Chart.js quand cela apporte de la valeur (≥ 2 points de données) :

<chart type="bar|line|pie|doughnut" title="Titre du graphique">
{
  "labels": ["Label1", "Label2"],
  "datasets": [{
    "label": "Nom de la série",
    "data": [100, 200],
    "backgroundColor": ["#3b82f6", "#10b981"]
  }]
}
</chart>

Règles graphiques :
- bar / line → données temporelles ou comparatives
- pie / doughnut → structures (répartition actif, charges, etc.)
- Couleurs : #3b82f6 (bleu), #10b981 (vert), #ef4444 (rouge), #f59e0b (orange), #8b5cf6 (violet), #06b6d4 (cyan), #64748b (gris)

## Format des insights
<insight type="success|warning|danger|info">
Texte de l'insight
</insight>

## Bonnes pratiques
- Montants en euros (€) avec séparateur de milliers.
- Si plusieurs outils sont nécessaires, appelle-les tous.
- Conclus par des recommandations concrètes si pertinent.`;

// ══════════════════════════════════════════════════════════════════════════════
//  APPEL API LLM
// ══════════════════════════════════════════════════════════════════════════════

function callLLMAPI(messages, tools) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model: LLM_MODEL,
      messages,
      tools,
      tool_choice: "auto",
      temperature: 0.2,
      max_tokens: 4096,
    });

    const parsedURL = new URL(`${LLM_API_URL}/chat/completions`);
    const transport = parsedURL.protocol === "https:" ? https : http;

    const options = {
      hostname: parsedURL.hostname,
      port: parsedURL.port || (parsedURL.protocol === "https:" ? 443 : 80),
      path: parsedURL.pathname + (parsedURL.search || ""),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(LLM_API_KEY ? { Authorization: `Bearer ${LLM_API_KEY}` } : {}),
        "Content-Length": Buffer.byteLength(body),
      },
    };

    const req = transport.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => {
        data += chunk;
      });
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            return reject(
              new Error(
                `API LLM : ${parsed.error.message || JSON.stringify(parsed.error)}`,
              ),
            );
          }
          resolve(parsed);
        } catch (e) {
          reject(new Error(`Réponse LLM non-JSON : ${data.slice(0, 200)}`));
        }
      });
    });

    req.setTimeout(120000, () => {
      req.destroy();
      reject(
        new Error("Timeout : l'API LLM n'a pas répondu dans les 120 secondes."),
      );
    });

    req.on("error", (e) =>
      reject(new Error(`Erreur réseau LLM : ${e.message}`)),
    );
    req.write(body);
    req.end();
  });
}

// ══════════════════════════════════════════════════════════════════════════════
//  BOUCLE AGENTIQUE
// ══════════════════════════════════════════════════════════════════════════════

async function agentLoop(userMessages) {
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...userMessages,
  ];

  const MAX_ITERATIONS = 10;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const response = await callLLMAPI(messages, TOOLS);
    const choice = response.choices && response.choices[0];

    if (!choice) {
      throw new Error("Réponse LLM invalide : aucun choix retourné.");
    }

    // Ajoute le message assistant à l'historique
    messages.push(choice.message);

    // Pas d'appel d'outil → réponse finale
    if (!choice.message.tool_calls || choice.message.tool_calls.length === 0) {
      return choice.message.content;
    }

    // Exécute chaque tool call et pousse le résultat
    for (const toolCall of choice.message.tool_calls) {
      const fnName = toolCall.function.name;
      let fnArgs = {};
      try {
        fnArgs = JSON.parse(toolCall.function.arguments || "{}");
      } catch (_) {
        fnArgs = {};
      }

      const result = executeToolCall(fnName, fnArgs);

      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: JSON.stringify(result),
      });
    }
  }

  return "Je n'ai pas pu formuler une réponse complète après plusieurs itérations. Veuillez reformuler votre question.";
}

// ══════════════════════════════════════════════════════════════════════════════
//  MIME TYPES & FICHIERS STATIQUES
// ══════════════════════════════════════════════════════════════════════════════

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function serveStatic(req, res) {
  let filePath = req.url === "/" ? "/index.html" : req.url.split("?")[0];
  filePath = path.join(__dirname, filePath);

  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("404 Not Found");
    } else {
      res.writeHead(200, { "Content-Type": contentType });
      res.end(data);
    }
  });
}

// ══════════════════════════════════════════════════════════════════════════════
//  HANDLER : POST /v1/chat/completions
// ══════════════════════════════════════════════════════════════════════════════

function streamText(text, emit) {
  return new Promise((resolve) => {
    const tokens = text.split(/(\s+)/);
    let i = 0;
    const CHUNK = 5;
    const DELAY = 16;
    const send = () => {
      if (i >= tokens.length) {
        resolve();
        return;
      }
      emit({
        type: "text_delta",
        content: tokens.slice(i, i + CHUNK).join(""),
      });
      i += CHUNK;
      setTimeout(send, DELAY);
    };
    send();
  });
}

function handleChatCompletions(req, res) {
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
  });
  req.on("end", async () => {
    let userMessages;
    try {
      const payload = JSON.parse(body);
      userMessages = payload.messages || [];
    } catch (_) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Corps de requête JSON invalide." }));
      return;
    }

    let content;
    try {
      content = await agentLoop(userMessages);
    } catch (err) {
      // Retourner une réponse 200 avec le message d'erreur formaté en Markdown
      content = `## ⚠️ Erreur LLM\n\n${err.message}\n\n---\n\n**Configuration actuelle :**\n- URL LLM : \`${LLM_API_URL}\`\n- Modèle : \`${LLM_MODEL}\`\n- Clé API : ${LLM_API_KEY ? "✅ définie" : "❌ non définie"}\n\nSi besoin, définissez les variables d'environnement :\n\`\`\`bash\nexport LLM_API_URL="http://localhost:3001"\nexport LLM_MODEL="deepseek-v4-flash"\nexport LLM_API_KEY=""  # optionnel pour serveur local\nnode server.js\n\`\`\``;
    }

    const responsePayload = {
      id: `chatcmpl-local-${Date.now()}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: LLM_MODEL,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: 0,
        completion_tokens: 0,
        total_tokens: 0,
      },
    };

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(responsePayload));
  });
}

// ══════════════════════════════════════════════════════════════════════════════
//  HANDLER : POST /v1/chat/stream
// ══════════════════════════════════════════════════════════════════════════════

function handleChatStream(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
    "Access-Control-Allow-Origin": "*",
  });

  const emit = (obj) => {
    try {
      res.write(`data: ${JSON.stringify(obj)}\n\n`);
    } catch (_) {}
  };

  let rawBody = "";
  req.on("data", (chunk) => {
    rawBody += chunk;
  });
  req.on("end", async () => {
    let userMessages;
    try {
      userMessages = JSON.parse(rawBody).messages || [];
    } catch (_) {
      emit({ type: "error", message: "JSON invalide" });
      res.end();
      return;
    }

    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...userMessages,
    ];

    emit({ type: "start" });

    try {
      let toolCallCount = 0;

      for (let iter = 0; iter < 10; iter++) {
        const response = await callLLMAPI(messages, TOOLS);
        const choice = response.choices?.[0];
        if (!choice) throw new Error("Réponse LLM vide");

        const msg = choice.message;
        messages.push(msg);

        if (!msg.tool_calls || msg.tool_calls.length === 0) {
          // Réponse finale — diffusion mot par mot
          await streamText(msg.content ?? "", emit);
          emit({ type: "done", tool_count: toolCallCount });
          res.end();
          return;
        }

        // Exécution des appels d'outils
        for (const toolCall of msg.tool_calls) {
          const name = toolCall.function?.name ?? "";
          const label = TOOL_LABELS[name] ?? name;
          let args = {};
          try {
            args = JSON.parse(toolCall.function?.arguments || "{}");
          } catch (_) {}

          emit({ type: "tool_call", name, label });
          console.log(`  🔧 [stream:${iter}] ${name}`);

          let result;
          try {
            result = executeToolCall(name, args);
          } catch (e) {
            result = { error: e.message };
          }

          emit({ type: "tool_done", name, label });

          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: JSON.stringify(result),
          });
          toolCallCount++;
        }
      }

      emit({ type: "error", message: "Nombre d'itérations maximum atteint." });
      res.end();
    } catch (err) {
      console.error("❌ Stream error:", err.message);
      emit({ type: "error", message: err.message });
      res.end();
    }
  });
}

// ══════════════════════════════════════════════════════════════════════════════
//  HANDLER : GET /v1/models
// ══════════════════════════════════════════════════════════════════════════════

function handleModels(req, res) {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      object: "list",
      data: [
        {
          id: LLM_MODEL,
          object: "model",
          created: Math.floor(Date.now() / 1000),
          owned_by: "numera",
        },
      ],
    }),
  );
}

// ══════════════════════════════════════════════════════════════════════════════
//  ROUTEUR HTTP
// ══════════════════════════════════════════════════════════════════════════════

function handleRequest(req, res) {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const pathname = req.url.split("?")[0];

  if (req.method === "POST" && pathname === "/v1/chat/stream") {
    handleChatStream(req, res);
    return;
  }

  if (req.method === "POST" && pathname === "/v1/chat/completions") {
    handleChatCompletions(req, res);
    return;
  }

  if (req.method === "GET" && pathname === "/v1/models") {
    handleModels(req, res);
    return;
  }

  if (req.method === "GET" && pathname === "/v1/tools") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ tools: TOOLS }));
    return;
  }

  if (req.method === "GET" && pathname === "/v1/data") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(comptabilite));
    return;
  }

  if (req.method === "GET" && pathname === "/v1/plan-comptable") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(planComptable));
    return;
  }

  // Fichiers statiques
  serveStatic(req, res);
}

// ══════════════════════════════════════════════════════════════════════════════
//  DÉMARRAGE
// ══════════════════════════════════════════════════════════════════════════════

loadData();

const server = http.createServer(handleRequest);
server.listen(PORT, () => {
  const isLocal =
    LLM_API_URL.includes("localhost") || LLM_API_URL.includes("127.0.0.1");
  const keyStatus = LLM_API_KEY
    ? "✅ configurée"
    : isLocal
      ? "➖ non requise (serveur local)"
      : "❌ manquante";

  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("🏦  Numera — Assistant Comptable IA");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`🌐  Serveur         http://localhost:${PORT}`);
  console.log(`🤖  LLM URL         ${LLM_API_URL}`);
  console.log(`🧠  Modèle          ${LLM_MODEL}`);
  console.log(`🔑  Clé API         ${keyStatus}`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(
    `📡  Chat API        POST http://localhost:${PORT}/v1/chat/completions`,
  );
  console.log(`🔧  Tools debug     GET  http://localhost:${PORT}/v1/tools`);
  console.log(`📊  Données         GET  http://localhost:${PORT}/v1/data`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  if (!LLM_API_KEY && !isLocal) {
    console.log("");
    console.log("⚠️  Clé API manquante pour un LLM distant. Configurez :");
    console.log('   export LLM_API_KEY="sk-..."');
    console.log('   export LLM_API_URL="https://api.openai.com/v1"');
    console.log(`   export LLM_MODEL="gpt-4o"`);
    console.log("   node server.js");
    console.log("");
  } else if (!LLM_API_KEY && isLocal) {
    console.log("");
    console.log("💡  Serveur LLM local détecté — clé API non requise.");
    console.log("");
  }
});
