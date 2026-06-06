"use strict";

const fs   = require("fs");
const path = require("path");

let _comptabilite  = null;
let _planComptable = null;

/**
 * Load accounting data files into memory.
 * Terminates the process if either file cannot be parsed.
 */
function loadData(dataDir) {
  try {
    _comptabilite  = JSON.parse(fs.readFileSync(path.join(dataDir, "comptabilite.json"),  "utf-8"));
    _planComptable = JSON.parse(fs.readFileSync(path.join(dataDir, "plan_comptable.json"), "utf-8"));
    console.log(`  [data] Loaded from ${dataDir}`);
  } catch (err) {
    console.error(`  [data] Fatal: ${err.message}`);
    process.exit(1);
  }
}

/** Reload data without restarting (useful for dataset updates). */
function reloadData(dataDir) {
  loadData(dataDir);
}

function getComptabilite()  { return _comptabilite;  }
function getPlanComptable() { return _planComptable; }

module.exports = { loadData, reloadData, getComptabilite, getPlanComptable };
