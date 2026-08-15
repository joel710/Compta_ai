"use strict";

const fs   = require("fs");
const path = require("path");

let _comptabilite  = null;
let _planComptable = null;
let _currentCompany = "default";
let _companies = [];

function loadData(dataDir) {
  try {
    _comptabilite  = JSON.parse(fs.readFileSync(path.join(dataDir, "comptabilite.json"),  "utf-8"));
    _planComptable = JSON.parse(fs.readFileSync(path.join(dataDir, "plan_comptable.json"), "utf-8"));
    console.log(`  [data] Loaded from ${dataDir}`);
  } catch (err) {
    console.error(`  [data] Fatal: ${err.message}`);
    process.exit(1);
  }

  // Scan companies directory
  const companiesDir = path.join(dataDir, "companies");
  _companies = [];
  if (fs.existsSync(companiesDir)) {
    for (const dir of fs.readdirSync(companiesDir)) {
      const compFile = path.join(companiesDir, dir, "comptabilite.json");
      if (fs.existsSync(compFile)) {
        try {
          const data = JSON.parse(fs.readFileSync(compFile, "utf-8"));
          _companies.push({ id: dir, name: data.entreprise || dir, pays: data.pays || "CI" });
        } catch {}
      }
    }
  }
}

function switchCompany(companyId, dataDir) {
  const companiesDir = path.join(dataDir, "companies");
  const compFile = path.join(companiesDir, companyId, "comptabilite.json");
  const planFile = path.join(companiesDir, companyId, "plan_comptable.json");

  if (!fs.existsSync(compFile)) return false;

  _comptabilite = JSON.parse(fs.readFileSync(compFile, "utf-8"));
  if (fs.existsSync(planFile)) {
    _planComptable = JSON.parse(fs.readFileSync(planFile, "utf-8"));
  }
  _currentCompany = companyId;
  console.log(`  [data] Switched to company: ${companyId}`);
  return true;
}

function reloadData(dataDir) { loadData(dataDir); }
function getComptabilite()   { return _comptabilite; }
function getPlanComptable()  { return _planComptable; }
function getCompanies()      { return _companies; }
function getCurrentCompany() { return _currentCompany; }

module.exports = { loadData, reloadData, switchCompany, getComptabilite, getPlanComptable, getCompanies, getCurrentCompany };
