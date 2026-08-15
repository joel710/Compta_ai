"use strict";

const config = require("../config");

const DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "convert_to_fcfa",
      description: "Convertit un montant d une devise vers le FCFA (XOF). Taux fixe BCEAO pour l EUR, approximatifs pour les autres. Supporte : EUR, USD, GBP, CHF, MAD, XAF, GHS, NGN, GNF, CDF, MGA, KES, TZS, RWF, MRU, CVE.",
      parameters: {
        type: "object",
        properties: {
          amount       : { type: "number", description: "Montant a convertir" },
          from_currency: { type: "string", description: "Devise source (EUR, USD, GBP, CHF, MAD, XAF, GHS, NGN, GNF, CDF, MGA, KES, TZS, RWF, MRU, CVE). Defaut : EUR" },
        },
        required: ["amount"],
      },
    },
  },
];

const LABELS = { convert_to_fcfa: "Conversion FCFA" };

function handles(name) { return name === "convert_to_fcfa"; }

function execute(name, args) {
  if (name !== "convert_to_fcfa") return { error: `Unknown currency tool: ${name}` };

  const amount = Number(args.amount) || 0;
  const from   = (args.from_currency || "EUR").toUpperCase();
  const rate   = config.exchange[from] ?? config.exchange.EUR;
  const fcfa   = Math.round(amount * rate);

  return {
    montant_original: amount,
    devise_source   : from,
    montant_fcfa    : fcfa,
    taux_applique   : rate,
    formatted       : fcfa.toLocaleString("fr-FR") + " FCFA",
    note            : from === "EUR"
      ? "Taux fixe officiel BCEAO (UEMOA/CEMAC)"
      : "Taux approximatif — verifier le taux du jour pour une transaction reelle",
  };
}

module.exports = { DEFINITIONS, LABELS, handles, execute };
