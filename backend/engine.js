import fs from "fs";
import path from "path";
import vm from "vm";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

let cache = null;

function loadScripts() {
  if (cache) return cache;
  const data = fs.readFileSync(path.join(ROOT, "js", "data.js"), "utf8");
  const engine = fs.readFileSync(path.join(ROOT, "js", "engine.js"), "utf8");
  const learn = fs.readFileSync(path.join(ROOT, "js", "learn.js"), "utf8");
  const context = {
    console,
    INDUSTRIES: undefined,
    DEMOS: undefined,
    GLOSSARY: undefined,
    analyze: undefined,
    findTerm: undefined,
    findTerms: undefined,
    guidedReading: undefined,
    termFor: undefined,
    fmt: undefined,
    last: undefined,
    cagr: undefined,
    yearsSpan: undefined
  };
  vm.createContext(context);
  // Browser scripts use top-level const/let; those do not land on the context
  // object, so export them explicitly for Node after the bundle runs.
  vm.runInContext(
    data + "\n" + engine + "\n" + learn + `
      globalThis.__finlens = {
        analyze, INDUSTRIES, DEMOS, GLOSSARY,
        findTerm, findTerms, guidedReading, termFor,
        fmt, last, cagr, yearsSpan
      };
    `,
    context
  );
  cache = context.__finlens;
  return cache;
}

export function getEngine() {
  return loadScripts();
}

export function analyzeCompany(company, mode = "investor") {
  const { analyze } = loadScripts();
  if (!company || !Array.isArray(company.periods) || company.periods.length < 2) {
    throw new Error("Company needs at least two reporting periods.");
  }
  return analyze(company, mode);
}
