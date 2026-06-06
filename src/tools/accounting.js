"use strict";

const { getComptabilite } = require("../data");

const DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_company_info",
      description: "Retourne les informations generales de l entreprise : nom, SIRET, forme juridique, capital, dirigeant, expert-comptable, periode d exercice.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_bilan",
      description: "Retourne le bilan comptable (actif, passif ou complet). section='actif' | 'passif' | 'complet'.",
      parameters: {
        type: "object",
        properties: {
          section: {
            type: "string",
            enum: ["actif", "passif", "complet"],
            description: "Section du bilan. Defaut : complet.",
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
      description: "Retourne le compte de resultat complet : produits (exploitation, financiers, exceptionnels), charges, resultat net.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tresorerie",
      description: "Retourne les flux de tresorerie mensuels (entrees, sorties, soldes) et les disponibilites bancaires.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_ratios",
      description: "Retourne les ratios financiers cles : marge brute, EBE, CAF, fonds de roulement, BFR, tresorerie nette, ratio d endettement, autonomie financiere, liquidite, delais clients/fournisseurs, rotation stocks.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_clients",
      description: "Retourne la liste des clients principaux avec leur chiffre d affaires et encours.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_charges_personnel",
      description: "Retourne le detail des charges de personnel : salaires bruts par poste, charges sociales patronales, masse salariale totale.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_immobilisations",
      description: "Retourne la liste des immobilisations avec designation, date d acquisition, valeur brute, duree et montant d amortissement, valeur nette comptable.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_budget_vs_reel",
      description: "Retourne la comparaison budget previsionnel vs realise pour les produits, charges et resultat, avec ecarts en valeur et pourcentage.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tva",
      description: "Retourne la situation TVA : TVA deductible, TVA a decaisser.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_grand_livre",
      description: "Retourne les soldes du grand livre, filtrable par numero de compte.",
      parameters: {
        type: "object",
        properties: {
          compte: {
            type: "string",
            description: "Numero de compte ou prefixe (ex: '411', '512'). Omis = tous les comptes.",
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
      description: "Retourne les ecritures du journal comptable, filtrables par type de journal.",
      parameters: {
        type: "object",
        properties: {
          journal: {
            type: "string",
            description: "Code journal : VT (ventes), HA (achats), BQ (banque), OD (operations diverses). Omis = tous.",
          },
          limit: {
            type: "integer",
            description: "Nombre max d ecritures (1-500). Defaut : 50.",
          },
        },
        required: [],
      },
    },
  },
];

const LABELS = {
  get_company_info     : "Infos entreprise",
  get_bilan            : "Bilan comptable",
  get_compte_resultat  : "Compte de resultat",
  get_tresorerie       : "Tresorerie",
  get_ratios           : "Ratios financiers",
  get_clients          : "Clients principaux",
  get_charges_personnel: "Charges de personnel",
  get_immobilisations  : "Immobilisations",
  get_budget_vs_reel   : "Budget vs reel",
  get_tva              : "Situation TVA",
  get_grand_livre      : "Grand livre",
  get_journal_entries  : "Ecritures journal",
};

const TOOL_NAMES = new Set(Object.keys(LABELS));

function handles(name) { return TOOL_NAMES.has(name); }

function execute(name, args) {
  const c = getComptabilite();
  if (!c) return { error: "Accounting data not loaded." };

  switch (name) {
    case "get_company_info": {
      return {
        entreprise      : c.entreprise,
        siret           : c.siret,
        code_ape        : c.code_ape,
        forme_juridique : c.forme_juridique,
        capital_social  : c.capital_social,
        dirigeant       : c.dirigeant,
        expert_comptable: c.expert_comptable,
        exercice        : { debut: c.date_ouverture, fin: c.date_cloture },
        devise          : c.devise,
      };
    }
    case "get_bilan": {
      const s = (args.section || "complet").toLowerCase();
      const out = {};
      if (s === "actif"  || s === "complet") out.actif  = c.bilan_actif;
      if (s === "passif" || s === "complet") out.passif = c.bilan_passif;
      return out;
    }
    case "get_compte_resultat": {
      return c.compte_resultat || { error: "Compte de resultat non disponible." };
    }
    case "get_tresorerie": {
      return {
        flux_mensuels   : c.tresorerie_mensuelle || [],
        tresorerie_nette: c.ratios?.tresorerie_nette ?? null,
        disponibilites  : c.bilan_actif?.actif_circulant?.disponibilites ?? null,
      };
    }
    case "get_ratios": {
      return c.ratios || { error: "Ratios non disponibles." };
    }
    case "get_clients": {
      return { clients: c.clients_principaux || [] };
    }
    case "get_charges_personnel": {
      const det = c.compte_resultat?.charges_exploitation?.details ?? {};
      return {
        salaires_bruts             : det.salaires_bruts             ?? null,
        charges_sociales_patronales: det.charges_sociales_patronales ?? null,
        masse_salariale_totale     : (det.salaires_bruts?.total ?? 0) + (det.charges_sociales_patronales ?? 0),
      };
    }
    case "get_immobilisations": {
      return { immobilisations: c.immobilisations || [] };
    }
    case "get_budget_vs_reel": {
      return c.budget_vs_reel || { error: "Budget vs reel non disponible." };
    }
    case "get_tva": {
      const detCreances = c.bilan_actif?.actif_circulant?.creances?.details ?? {};
      const detDettes   = c.bilan_passif?.dettes?.details?.dettes_fiscales_sociales?.details ?? {};
      return {
        tva_deductible : detCreances.tva_deductible  ?? null,
        tva_a_decaisser: detDettes.tva_a_decaisser   ?? null,
      };
    }
    case "get_grand_livre": {
      const gl = c.grand_livre || {};
      if (args.compte) {
        const prefix   = String(args.compte);
        const filtered = {};
        for (const [k, v] of Object.entries(gl)) {
          if (String(k).startsWith(prefix)) filtered[k] = v;
        }
        return { grand_livre: filtered, filtre: prefix };
      }
      return { grand_livre: gl };
    }
    case "get_journal_entries": {
      let entries = c.ecritures_journal || [];
      if (args.journal) {
        const code = String(args.journal).toUpperCase();
        entries = entries.filter((e) => (e.journal || e.code_journal || "").toUpperCase() === code);
      }
      const limit = args.limit ? Math.min(Number(args.limit), 500) : 50;
      return { ecritures: entries.slice(0, limit), total: entries.length, limite: limit };
    }
    default:
      return { error: `Unknown accounting tool: ${name}` };
  }
}

module.exports = { DEFINITIONS, LABELS, handles, execute };
