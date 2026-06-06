"use strict";

const accounting = require("./accounting");
const web        = require("./web");
const currency   = require("./currency");

// Aggregate tool definitions for the LLM
const DEFINITIONS = [
  ...accounting.DEFINITIONS,
  ...web.DEFINITIONS,
  ...currency.DEFINITIONS,
];

// Human-readable labels for UI display
const LABELS = {
  ...accounting.LABELS,
  ...web.LABELS,
  ...currency.LABELS,
};

/**
 * Dispatch a tool call to the appropriate module.
 */
async function execute(name, args) {
  if (accounting.handles(name)) return accounting.execute(name, args);
  if (web.handles(name))        return web.execute(name, args);
  if (currency.handles(name))   return currency.execute(name, args);
  return { error: `Unknown tool: ${name}` };
}

module.exports = { DEFINITIONS, LABELS, execute };
