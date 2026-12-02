#!/usr/bin/env node
/**
 * DOM-contract extractor and checker for Browser_Extension/frontend/.
 * Run with `--generate` before edits to capture baseline dom-contract.json.
 * Run without flags after edits to assert 100% contract preservation (exit 0 = PASS).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const feRoot = path.join(repoRoot, "Browser_Extension", "frontend");
const contractPath = path.join(__dirname, "dom-contract.json");

const SURFACES = [
  {
    name: "popup",
    html: "popup.html",
    css: "popup.css",
    scripts: ["popup.js"],
    requiredSelectors: [
      ".tab-nav.main-tabs .tab-btn",
      ".tab-viewport > .tab-pane",
      ".sub-nav .sub-tab-btn",
      "#tabAnalyse .sub-pane",
    ],
  },
  {
    name: "sidepanel",
    html: "sidepanel.html",
    css: "sidepanel.css",
    scripts: ["sidepanel.js", "image-batch-panel.mjs", "video-report-panel.mjs", "provenance/provenance-panel.js"],
    requiredSelectors: [
      ".sp-tabs.main-tabs .sp-tab-btn",
      ".pane-container > .sp-pane",
      ".sub-nav .sub-tab-btn",
      "#paneAnalyse .sub-pane",
      "#provenancePanel",
      "#imageBatch",
      "#videoEvidence",
      "#videoEvidenceDetails",
    ],
  },
  {
    name: "options",
    html: "options.html",
    css: "options.css",
    scripts: ["options.js"],
    requiredSelectors: [
      "#providerForm",
      "#authFields",
      "#authHeaderWrap",
    ],
  },
];

function parseElements(html) {
  const elements = {};
  const tagRe = /<([a-zA-Z0-9-]+)([^>]*)>/g;
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    const idM = /\bid="([^"]+)"/.exec(attrs);
    if (!idM) continue;
    const id = idM[1];
    const typeM = /\btype="([^"]+)"/.exec(attrs);
    const roleM = /\brole="([^"]+)"/.exec(attrs);
    const dataAttrs = {};
    for (const dm of attrs.matchAll(/\b(data-[a-z0-9-]+)="([^"]*)"/gi)) {
      dataAttrs[dm[1]] = dm[2];
    }
    elements[id] = {
      tag,
      type: typeM ? typeM[1].toLowerCase() : null,
      role: roleM ? roleM[1] : null,
      hasAriaSelected: /\baria-selected=/.test(attrs),
      dataAttrs,
    };
  }
  return elements;
}

function extractDataHooks(html) {
  const hooks = new Set();
  for (const m of html.matchAll(/\b(data-(?:target|sub|pane)="[^"]+")/g)) {
    hooks.add(m[1]);
  }
  return [...hooks].sort();
}

function extractJsRefs(scriptFiles) {
  const ids = new Set();
  const classes = new Set();
  const styleProps = new Set();
  for (const rel of scriptFiles) {
    const src = fs.readFileSync(path.join(feRoot, rel), "utf8");
    for (const m of src.matchAll(/\$\("([^"]+)"\)|getElementById\("([^"]+)"\)|querySelector\("#([a-zA-Z0-9_-]+)"\)/g)) {
      const id = m[1] || m[2] || m[3];
      if (id) ids.add(id);
    }
    for (const m of src.matchAll(/classList\.(?:add|remove|toggle)\(\s*"([^"]+)"/g)) {
      classes.add(m[1]);
    }
    for (const m of src.matchAll(/\.style\.([a-zA-Z]+)/g)) {
      styleProps.add(m[1]);
    }
  }
  return {
    referencedIds: [...ids].sort(),
    toggledClasses: [...classes].sort(),
    styleProps: [...styleProps].sort(),
  };
}

function generateContract() {
  const contract = { generatedAt: new Date().toISOString(), surfaces: {} };
  for (const s of SURFACES) {
    const html = fs.readFileSync(path.join(feRoot, s.html), "utf8");
    const elements = parseElements(html);
    const js = extractJsRefs(s.scripts);
    const dataHooks = extractDataHooks(html);
    contract.surfaces[s.name] = {
      html: s.html,
      css: s.css,
      elements,
      dataHooks,
      requiredSelectors: s.requiredSelectors,
      ...js,
    };
  }
  fs.writeFileSync(contractPath, JSON.stringify(contract, null, 2) + "\n", "utf8");
  console.log(`Generated baseline contract at ${path.relative(repoRoot, contractPath)}`);
}

function checkTagCompatibility(id, baselineEl, currentEl) {
  if (!currentEl) return `Missing element #${id}`;
  const tagCompat =
    baselineEl.tag === currentEl.tag ||
    (baselineEl.tag === "div" && ["section", "article", "aside"].includes(currentEl.tag)) ||
    (baselineEl.tag === "section" && ["div"].includes(currentEl.tag));
  if (!tagCompat) {
    return `Incompatible tag change on #${id}: expected <${baselineEl.tag}>, got <${currentEl.tag}>`;
  }
  if (baselineEl.tag === "input" && baselineEl.type !== currentEl.type) {
    return `Input type mismatch on #${id}: expected type="${baselineEl.type}", got type="${currentEl.type}"`;
  }
  if (baselineEl.role && currentEl.role !== baselineEl.role) {
    return `ARIA role mismatch on #${id}: expected role="${baselineEl.role}", got role="${currentEl.role}"`;
  }
  if (baselineEl.hasAriaSelected && !currentEl.hasAriaSelected) {
    return `Missing aria-selected on #${id}`;
  }
  for (const [k, v] of Object.entries(baselineEl.dataAttrs || {})) {
    if (currentEl.dataAttrs?.[k] !== v) {
      return `Missing or changed ${k}="${v}" on #${id}`;
    }
  }
  return null;
}

function checkSelectorHints(name, html, css) {
  const errors = [];
  if (name === "popup") {
    if (!/class="[^"]*\btab-nav\b[^"]*\bmain-tabs\b/.test(html)) errors.push("Missing .tab-nav.main-tabs in popup.html");
    if (!/class="[^"]*\btab-btn\b/.test(html)) errors.push("Missing .tab-btn in popup.html");
    if (!/class="[^"]*\btab-viewport\b/.test(html)) errors.push("Missing .tab-viewport in popup.html");
    if (!/class="[^"]*\btab-pane\b/.test(html)) errors.push("Missing .tab-pane in popup.html");
    if (!/class="[^"]*\bsub-nav\b/.test(html)) errors.push("Missing .sub-nav in popup.html");
    if (!/class="[^"]*\bsub-tab-btn\b/.test(html)) errors.push("Missing .sub-tab-btn in popup.html");
  }
  if (name === "sidepanel") {
    if (!/class="[^"]*\bsp-tabs\b[^"]*\bmain-tabs\b/.test(html)) errors.push("Missing .sp-tabs.main-tabs in sidepanel.html");
    if (!/class="[^"]*\bsp-tab-btn\b/.test(html)) errors.push("Missing .sp-tab-btn in sidepanel.html");
    if (!/class="[^"]*\bpane-container\b/.test(html)) errors.push("Missing .pane-container in sidepanel.html");
    if (!/class="[^"]*\bsp-pane\b/.test(html)) errors.push("Missing .sp-pane in sidepanel.html");
    if (!/<details[^>]+id="imageBatch"[\s\S]*?<summary>/.test(html)) errors.push("#imageBatch must remain a <details> with a <summary>");
    if ((html.match(/id="provenancePanel"/g) || []).length !== 1) errors.push("sidepanel.html must have exactly one #provenancePanel");
    if (!/<script[^>]+src="provenance\/provenance-panel\.js"/.test(html)) errors.push("Missing provenance-panel.js module tag");
    if (!/<link[^>]+href="provenance\/provenance\.css"/.test(html)) errors.push("Missing provenance.css stylesheet link");
    if (!/<script[^>]+src="sidepanel\.js"/.test(html)) errors.push("Missing sidepanel.js script tag");
  }
  if (name === "options") {
    if (!/<form[^>]+id="providerForm"[^>]+novalidate/.test(html)) errors.push("#providerForm must remain a <form novalidate>");
  }
  // Ensure toggled classes don't rely on display:none !important on active selectors
  for (const m of css.matchAll(/\.([a-zA-Z0-9_-]+)\s*\{[^}]*display\s*:\s*none\s*!important/g)) {
    if (["warning-banner", "provenance-panel", "video-evidence"].includes(m[1])) continue;
    errors.push(`Suspicious display:none !important on .${m[1]} in ${name}.css`);
  }
  return errors;
}

function verifyContract() {
  if (!fs.existsSync(contractPath)) {
    console.error("dom-contract.json not found; run with --generate first.");
    process.exit(1);
  }
  const contract = JSON.parse(fs.readFileSync(contractPath, "utf8"));
  const failures = [];
  for (const [name, spec] of Object.entries(contract.surfaces)) {
    const html = fs.readFileSync(path.join(feRoot, spec.html), "utf8");
    const css = fs.readFileSync(path.join(feRoot, spec.css), "utf8");
    const currentElements = parseElements(html);
    for (const [id, baselineEl] of Object.entries(spec.elements)) {
      const err = checkTagCompatibility(id, baselineEl, currentElements[id]);
      if (err) failures.push(`[${name}] ${err}`);
    }
    for (const id of spec.referencedIds) {
      if (!currentElements[id]) {
        failures.push(`[${name}] JS-referenced id #${id} is missing in ${spec.html}`);
      }
    }
    const currentHooks = new Set(extractDataHooks(html));
    for (const hook of spec.dataHooks) {
      if (!currentHooks.has(hook)) {
        failures.push(`[${name}] Data hook ${hook} missing in ${spec.html}`);
      }
    }
    failures.push(...checkSelectorHints(name, html, css).map(e => `[${name}] ${e}`));
  }
  if (failures.length) {
    console.error("DOM Contract Verification FAILED:");
    for (const f of failures) console.error("  - " + f);
    process.exit(1);
  }
  console.log("DOM Contract Verification PASSED: popup, sidepanel, and options preserve every baseline ID, tag, role, data-* hook, and provenance tag.");
}

if (process.argv.includes("--generate")) {
  generateContract();
} else {
  verifyContract();
}
