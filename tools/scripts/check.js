// Static checks on the built page (dist/) and its sources that the linter cannot do: the strict
// Content Security Policy must hold, nothing may be inline, and every file the page names exists.
// Run with `npm run build && npm run check`. No dependencies.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("../..", import.meta.url).pathname;
const dist = join(root, "dist");
const errors = [];

if (!existsSync(join(dist, "index.html"))) {
  console.error("error: dist/index.html is missing. Run `npm run build` first.");
  process.exit(1);
}
const html = readFileSync(join(dist, "index.html"), "utf8");

// Content Security Policy: present, and with no way to run or style anything inline.
const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/u.exec(html)?.[1] ?? "";
const policy = csp.replaceAll("&#39;", "'");
if (!policy) errors.push("dist/index.html has no Content Security Policy");
if (!/(^|;\s*)script-src 'self'(;|$)/u.test(policy)) errors.push("CSP script-src is not 'self'");
if (!/(^|;\s*)style-src 'self'(;|$)/u.test(policy)) errors.push("CSP style-src is not 'self'");
if (/unsafe-|data:/u.test(policy)) errors.push("CSP allows inline code or data: URIs");
if (/(script|style|default|connect|img)-src[^;]*blob:/u.test(policy))
  errors.push("CSP allows blob: outside media-src");
if (!/(^|;\s*)worker-src 'self'(;|$)/u.test(policy)) errors.push("CSP worker-src is not 'self'");
if (!/(^|;\s*)form-action 'none'(;|$)/u.test(policy)) errors.push("CSP form-action is not 'none'");
if (!/(^|;\s*)default-src 'none'(;|$)/u.test(policy)) errors.push("CSP default-src is not 'none'");
if (!/(^|;\s*)require-trusted-types-for 'script'(;|$)/u.test(policy)) {
  errors.push("CSP does not require Trusted Types for scripts");
}
if (/trusted-types[^;]*(\*|'allow-duplicates')/u.test(policy)) {
  errors.push("CSP trusted-types allows any policy name or duplicates");
}

// Nothing inline in the built page.
if (/<script(?![^>]*\ssrc=)[^>]*>/iu.test(html))
  errors.push("dist/index.html has an inline script");
if (/<style[\s>]/iu.test(html) || /\sstyle="/iu.test(html))
  errors.push("dist/index.html has inline styles");
if (/\son[a-z]+="/iu.test(html)) errors.push("dist/index.html has an inline event handler");

// Local files the page and the manifest point at must exist.
const files = [...html.matchAll(/\s(?:href|src)="([^"#:]+)"/gu)].map((match) => match[1]);
const manifest = JSON.parse(readFileSync(join(dist, "manifest.webmanifest"), "utf8"));
for (const icon of manifest.icons ?? []) files.push(icon.src);
for (const shortcut of manifest.shortcuts ?? [])
  for (const icon of shortcut.icons ?? []) files.push(icon.src);
files.push("silent.wav", "sw.js");
for (const file of new Set(files)) {
  if (!existsSync(join(dist, file))) errors.push(`missing file in dist: ${file}`);
}

// The Android share target and the Shortcut both hand over the link as ?url=; the page reads it.
if (manifest.share_target?.params?.url !== "url")
  errors.push("manifest share_target must pass url");
if (manifest.share_target?.method !== "GET") errors.push("manifest share_target must use GET");

// Sources: remote text may only reach the page as text, and styles may only come from stylesheets.
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
for (const file of walk(join(root, "src"))) {
  const source = readFileSync(file, "utf8");
  const name = relative(root, file);
  if (/\{@html\b/u.test(source)) errors.push(`${name} uses {@html}`);
  if (file.endsWith(".svelte")) {
    const markup = source.replace(/<script[\s\S]*?<\/script>/gu, "");
    if (/\sstyle[:=]/u.test(markup)) errors.push(`${name} sets inline styles`);
  }
  if (/\.style\b|setAttribute\(["']style["']/u.test(source))
    errors.push(`${name} sets inline styles`);
}

for (const message of errors) console.error(`error: ${message}`);
if (errors.length) process.exit(1);
console.log("check: ok");
