"use strict";

const config = require("../config");
const { getComptabilite } = require("../data");

const DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_fiscalite",
      description: "Retourne la situation fiscale de l entreprise : TVA due, estimation impot BIC, patente, cotisations sociales, echeances a venir. Adapte au pays OHADA de l entreprise.",
      parameters: {
        type: "object",
        properties: {
          pays: {
            type: "string",
            description: "Code pays ISO 2 lettres (SN, CI, CM, ML, BF, BJ, TG, NE, GA, CG, TD, CF, GQ, KM, GN, CD, GW). Si omis, utilise le pays du dossier.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_echeances_fiscales",
      description: "Retourne le calendrier des echeances fiscales pour le mois en cours et les 2 prochains mois (TVA, IS, patente, CNSS).",
      parameters: {
        type: "object",
        properties: {
          pays: { type: "string", description: "Code pays ISO 2 lettres. Si omis, utilise le pays du dossier." },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "simuler_impots",
      description: "Simule les impots et taxes a payer pour un chiffre d affaires et un benefice donnes. Utile pour la prevision fiscale.",
      parameters: {
        type: "object",
        properties: {
          ca_annuel: { type: "number", description: "Chiffre d affaires annuel en FCFA" },
          benefice: { type: "number", description: "Benefice imposable en FCFA" },
          pays: { type: "string", description: "Code pays ISO 2 lettres" },
        },
        required: ["ca_annuel", "benefice"],
      },
    },
  },
];

const LABELS = {
  get_fiscalite: "Situation fiscale",
  get_echeances_fiscales: "Echéances fiscales",
  simuler_impots: "Simulation fiscale",
};

function handles(name) {
  return name === "get_fiscalite" || name === "get_echeances_fiscales" || name === "simuler_impots";
}

function getCountryConfig(paysCode) {
  const code = (paysCode || "CI").toUpperCase();
  return config.fiscal[code] || config.fiscal.CI;
}

function execute(name, args) {
  const c = getComptabilite();
  const paysCode = args.pays || c?.pays || "CI";
  const fiscal = getCountryConfig(paysCode);

  switch (name) {
    case "get_fiscalite": {
      if (!c) return { error: "Donnees comptables non chargees" };

      const ca = c.compte_resultat?.total_produits || 0;
      const resultat = c.compte_resultat?.resultat_net || 0;
      const tvaCollectee = ca * (fiscal.tva / 100);
      const tvaDeductible = (c.bilan_actif?.actif_circulant?.creances?.details?.tva_deductible || 0);
      const tvaDue = tvaCollectee - tvaDeductible;

      const masseSalariale = (c.compte_resultat?.charges_exploitation?.details?.salaires_bruts?.total || 0);
      const chargesSociales = masseSalariale * 0.16;

      const impotBIC = resultat > 0 ? resultat * (fiscal.bic / 100) : 0;
      const patente = fiscal.patente ? Math.max(ca * 0.005, 50000) : 0;

      const regime = ca <= fiscal.cgu_seuil ? "CGU (Contribution Globale Unique)" : (ca <= 1000000000 ? "Reel Simplifie" : "Reel Normal");

      return {
        pays: fiscal.name,
        zone: fiscal.zone,
        regime_fiscal: regime,
        tva: {
          taux: fiscal.tva + "%",
          tva_collectee_estimee: Math.round(tvaCollectee),
          tva_deductible: tvaDeductible,
          tva_due_estimee: Math.round(tvaDue),
          periodicite: "Mensuelle",
        },
        impot_bic: {
          taux: fiscal.bic + "%",
          base_imposable: resultat,
          montant_estime: Math.round(impotBIC),
          acomptes: {
            periodicite: "Trimestrielle",
            montant_acompte: Math.round(impotBIC / 4),
          },
        },
        patente: {
          applicable: fiscal.patente,
          montant_estime: Math.round(patente),
          base: "Chiffre d affaires",
        },
        cotisations_sociales: {
          organisme: fiscal.cnss,
          masse_salariale: masseSalariale,
          part_patronale_estimee: Math.round(chargesSociales),
          periodicite: "Mensuelle",
        },
        plateforme_declaration: fiscal.platform,
        total_charges_fiscales_estimees: Math.round(tvaDue + impotBIC + patente + chargesSociales),
      };
    }

    case "get_echeances_fiscales": {
      const now = new Date();
      const mois = now.getMonth();
      const annee = now.getFullYear();

      const echeances = [];
      for (let i = 0; i < 3; i++) {
        const m = (mois + i) % 12;
        const a = annee + Math.floor((mois + i) / 12);
        const moisNom = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"][m];

        echeances.push({
          mois: moisNom + " " + a,
          obligations: [
            { type: "TVA", echeance: `15/${String(m + 1).padStart(2, "0")}/${a}`, description: `Declaration et paiement TVA ${moisNom}` },
            { type: "CNSS", echeance: `15/${String(m + 1).padStart(2, "0")}/${a}`, description: `Cotisations sociales ${fiscal.cnss}` },
            ...(m % 3 === 0 ? [{ type: "Acompte IS", echeance: `15/${String(m + 1).padStart(2, "0")}/${a}`, description: "Acompte trimestriel impot BIC" }] : []),
            ...(m === 2 ? [{ type: "DSF", echeance: `30/03/${a}`, description: "Declaration Statistique et Fiscale annuelle" }] : []),
            ...(m === 0 ? [{ type: "Patente", echeance: `31/01/${a}`, description: "Contribution des patentes" }] : []),
          ],
        });
      }

      return { pays: fiscal.name, zone: fiscal.zone, echeances };
    }

    case "simuler_impots": {
      const ca = args.ca_annuel || 0;
      const benefice = args.benefice || 0;

      const tva = ca * (fiscal.tva / 100);
      const bic = benefice > 0 ? benefice * (fiscal.bic / 100) : 0;
      const patente = fiscal.patente ? Math.max(ca * 0.005, 50000) : 0;

      const regime = ca <= fiscal.cgu_seuil ? "CGU" : (ca <= 1000000000 ? "Reel Simplifie" : "Reel Normal");

      let cgu_montant = 0;
      if (regime === "CGU") {
        cgu_montant = ca * 0.05;
      }

      const total = regime === "CGU"
        ? Math.round(cgu_montant)
        : Math.round(tva + bic + patente);

      return {
        pays: fiscal.name,
        regime,
        ca_annuel: ca,
        benefice_imposable: benefice,
        simulation: regime === "CGU"
          ? {
              cgu: { taux: "5% du CA", montant: Math.round(cgu_montant) },
              total,
              note: "En regime CGU, un paiement unique remplace TVA + BIC + patente",
            }
          : {
              tva: { taux: fiscal.tva + "%", montant_annuel: Math.round(tva) },
              impot_bic: { taux: fiscal.bic + "%", montant: Math.round(bic) },
              patente: { montant: Math.round(patente) },
              total,
            },
        taux_pression_fiscale: ((total / ca) * 100).toFixed(1) + "%",
      };
    }

    default:
      return { error: `Unknown fiscal tool: ${name}` };
  }
}

module.exports = { DEFINITIONS, LABELS, handles, execute };
