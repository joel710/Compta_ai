"use strict";

const accounting  = require("./accounting");
const web         = require("./web");
const currency    = require("./currency");
const fiscal      = require("./fiscal");
const mobileMoney = require("./mobile_money");

const modules = [accounting, web, currency, fiscal, mobileMoney];

const DEFINITIONS = modules.flatMap((m) => m.DEFINITIONS);

const LABELS = Object.assign({}, ...modules.map((m) => m.LABELS));

async function execute(name, args) {
  for (const m of modules) {
    if (m.handles(name)) return m.execute(name, args);
  }
  return { error: `Unknown tool: ${name}` };
}

module.exports = { DEFINITIONS, LABELS, execute };
