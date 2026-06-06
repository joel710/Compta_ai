"use strict";

const { getComptabilite, getPlanComptable } = require("../data");
const { DEFINITIONS }                       = require("../tools");
const config                                = require("../config");

function json(res, data, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function accountingData(req, res) {
  const d = getComptabilite();
  if (!d) return json(res, { error: "Data not loaded" }, 503);
  json(res, d);
}

function planComptable(req, res) {
  const d = getPlanComptable();
  if (!d) return json(res, { error: "Plan comptable not loaded" }, 503);
  json(res, d);
}

function toolsList(req, res) {
  json(res, { tools: DEFINITIONS, count: DEFINITIONS.length });
}

function modelsList(req, res) {
  json(res, {
    object: "list",
    data  : [{
      id      : config.llm.model,
      object  : "model",
      created : Math.floor(Date.now() / 1000),
      owned_by: `numera/${config.llm.provider}`,
    }],
  });
}

function health(req, res) {
  const d = getComptabilite();
  json(res, {
    status  : "ok",
    version : "2.0.0",
    provider: config.llm.provider,
    model   : config.llm.model,
    data    : d ? "loaded" : "not_loaded",
    uptime  : Math.floor(process.uptime()),
  });
}

module.exports = { accountingData, planComptable, toolsList, modelsList, health };
