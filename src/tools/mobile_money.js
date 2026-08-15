"use strict";

const { getComptabilite } = require("../data");

const DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_mobile_money",
      description: "Retourne les transactions Mobile Money (Orange Money, Wave, MTN MoMo, M-Pesa) avec totaux par operateur, recettes/depenses, et solde.",
      parameters: {
        type: "object",
        properties: {
          operateur: {
            type: "string",
            enum: ["orange_money", "wave", "mtn_momo", "mpesa", "all"],
            description: "Filtrer par operateur. Defaut : all (tous les operateurs).",
          },
          mois: {
            type: "string",
            description: "Filtrer par mois (format: YYYY-MM). Omis = tout l exercice.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_reconciliation",
      description: "Retourne l etat de reconciliation entre les flux Mobile Money, les comptes bancaires et la caisse. Identifie les ecarts et transactions non rapprochees.",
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
      name: "get_alertes_tresorerie",
      description: "Retourne les alertes de tresorerie : solde bas, impayes clients (>30/60/90 jours), previsions de cash sur 30/60/90 jours, et scoring sante financiere.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
];

const LABELS = {
  get_mobile_money: "Mobile Money",
  get_reconciliation: "Réconciliation",
  get_alertes_tresorerie: "Alertes trésorerie",
};

function handles(name) {
  return name === "get_mobile_money" || name === "get_reconciliation" || name === "get_alertes_tresorerie";
}

function execute(name, args) {
  const c = getComptabilite();
  if (!c) return { error: "Donnees comptables non chargees" };

  switch (name) {
    case "get_mobile_money": {
      const transactions = c.mobile_money || [];
      const operateur = (args.operateur || "all").toLowerCase();
      const mois = args.mois || null;

      let filtered = transactions;
      if (operateur !== "all") {
        filtered = filtered.filter((t) => t.operateur === operateur);
      }
      if (mois) {
        filtered = filtered.filter((t) => t.date && t.date.startsWith(mois));
      }

      const recettes = filtered.filter((t) => t.type === "entree");
      const depenses = filtered.filter((t) => t.type === "sortie");

      const totalRecettes = recettes.reduce((s, t) => s + (t.montant || 0), 0);
      const totalDepenses = depenses.reduce((s, t) => s + (t.montant || 0), 0);

      // Stats par opérateur
      const parOperateur = {};
      for (const t of filtered) {
        const op = t.operateur || "inconnu";
        if (!parOperateur[op]) parOperateur[op] = { entrees: 0, sorties: 0, nb_transactions: 0 };
        parOperateur[op].nb_transactions++;
        if (t.type === "entree") parOperateur[op].entrees += t.montant || 0;
        else parOperateur[op].sorties += t.montant || 0;
      }

      return {
        total_transactions: filtered.length,
        total_recettes: totalRecettes,
        total_depenses: totalDepenses,
        solde_net: totalRecettes - totalDepenses,
        par_operateur: parOperateur,
        dernieres_transactions: filtered.slice(-10).reverse(),
        filtre: { operateur, mois },
      };
    }

    case "get_reconciliation": {
      const momo = c.mobile_money || [];
      const banque = c.bilan_actif?.actif_circulant?.disponibilites || {};
      const tresorerie = c.tresorerie_mensuelle || [];

      const totalMomo = momo.reduce((s, t) => {
        return s + (t.type === "entree" ? t.montant : -t.montant);
      }, 0);

      const totalBanque = banque.total || 0;
      const caisse = banque.details?.caisse || 0;

      const totalTresoDisponible = totalBanque + totalMomo + caisse;

      // Transactions non rapprochées (simulé)
      const nonRapprochees = momo.filter((t) => !t.rapproche).length;

      return {
        soldes: {
          banque: totalBanque,
          mobile_money: totalMomo,
          caisse: caisse,
          total_disponible: totalTresoDisponible,
        },
        rapprochement: {
          transactions_totales: momo.length,
          transactions_rapprochees: momo.length - nonRapprochees,
          transactions_non_rapprochees: nonRapprochees,
          taux_rapprochement: momo.length > 0
            ? Math.round(((momo.length - nonRapprochees) / momo.length) * 100) + "%"
            : "N/A",
        },
        recommandation: nonRapprochees > 0
          ? `${nonRapprochees} transactions Mobile Money n'ont pas ete rapprochees avec le journal comptable.`
          : "Toutes les transactions sont rapprochees.",
      };
    }

    case "get_alertes_tresorerie": {
      const tresorerie = c.tresorerie_mensuelle || [];
      const clients = c.clients_principaux || [];
      const ratios = c.ratios || {};
      const disponibilites = c.bilan_actif?.actif_circulant?.disponibilites?.total || 0;

      // Calcul tendance trésorerie
      const derniersMois = tresorerie.slice(-3);
      const tendance = derniersMois.length >= 2
        ? derniersMois[derniersMois.length - 1].solde - derniersMois[0].solde
        : 0;

      // Prévision sur 30/60/90 jours
      const moyEntrees = tresorerie.reduce((s, m) => s + m.entrees, 0) / Math.max(tresorerie.length, 1);
      const moySorties = tresorerie.reduce((s, m) => s + m.sorties, 0) / Math.max(tresorerie.length, 1);
      const fluxMensuelMoyen = moyEntrees - moySorties;

      const prevision30 = disponibilites + fluxMensuelMoyen;
      const prevision60 = disponibilites + fluxMensuelMoyen * 2;
      const prevision90 = disponibilites + fluxMensuelMoyen * 3;

      // Impayés clients
      const impayes = clients.filter((cl) => cl.encours > 0);
      const totalImpayes = impayes.reduce((s, cl) => s + cl.encours, 0);

      // Scoring santé financière (0-100)
      let score = 50;
      if (ratios.ratio_liquidite_generale?.valeur > 1.5) score += 15;
      else if (ratios.ratio_liquidite_generale?.valeur > 1) score += 5;
      else score -= 15;

      if (disponibilites > moySorties * 2) score += 15;
      else if (disponibilites > moySorties) score += 5;
      else score -= 20;

      if (tendance > 0) score += 10;
      else score -= 10;

      if (totalImpayes < moyEntrees * 0.3) score += 10;
      else score -= 10;

      score = Math.max(0, Math.min(100, score));

      const niveau = score >= 70 ? "bon" : (score >= 40 ? "attention" : "critique");

      // Alertes
      const alertes = [];
      if (disponibilites < moySorties) {
        alertes.push({ type: "danger", message: "Tresorerie disponible inferieure aux depenses mensuelles moyennes" });
      }
      if (tendance < 0) {
        alertes.push({ type: "warning", message: "Tendance de tresorerie en baisse sur les 3 derniers mois" });
      }
      if (totalImpayes > moyEntrees * 0.5) {
        alertes.push({ type: "warning", message: `Impayes clients eleves : ${totalImpayes.toLocaleString("fr-FR")} FCFA (${impayes.length} clients)` });
      }
      if (prevision60 < 0) {
        alertes.push({ type: "danger", message: "Risque de tresorerie negative dans les 60 prochains jours" });
      }
      if (alertes.length === 0) {
        alertes.push({ type: "success", message: "Aucune alerte - situation de tresorerie saine" });
      }

      return {
        scoring: {
          score,
          niveau,
          interpretation: niveau === "bon" ? "Sante financiere solide" : niveau === "attention" ? "Vigilance requise" : "Situation critique - action immediate necessaire",
        },
        tresorerie_actuelle: disponibilites,
        previsions: {
          j30: Math.round(prevision30),
          j60: Math.round(prevision60),
          j90: Math.round(prevision90),
        },
        impayes_clients: {
          nombre: impayes.length,
          montant_total: totalImpayes,
          details: impayes.map((cl) => ({ client: cl.nom, encours: cl.encours })),
        },
        alertes,
      };
    }

    default:
      return { error: `Unknown mobile money tool: ${name}` };
  }
}

module.exports = { DEFINITIONS, LABELS, handles, execute };
