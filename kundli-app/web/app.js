// SPDX-License-Identifier: AGPL-3.0-only
// Runs the shared kundli module without accounts. Charts live in IndexedDB.
/* global indexedDB, location, document, history, scrollTo, addEventListener, Image, navigator, File */
import { mountKundli } from "/kundli.js";
import { server, birthFields, bindPlaces } from "/fields.js";
import { isTool, mountTool } from "/tools.js";
import { shell, wireShell } from "/shell.js";
import { practiceBar } from "/practice.js";

const memory = new Map();
let database;
const open = () =>
  (database ??= new Promise((resolve) => {
    try {
      const r = indexedDB.open("fos-kundli", 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("runs", { keyPath: "id" });
        r.result.createObjectStore("profiles", { keyPath: "id" });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
async function store(name, method, value) {
  const db = await open();
  if (!db) {
    // Private windows can block storage: keep this visit's charts in memory.
    if (!memory.has(name)) memory.set(name, new Map());
    const m = memory.get(name);
    if (method === "put") m.set(value.id, value);
    if (method === "delete") m.delete(value);
    return method === "getAll" ? [...m.values()] : m.get(value);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, method.startsWith("get") ? "readonly" : "readwrite");
    const r = value === undefined ? tx.objectStore(name)[method]() : tx.objectStore(name)[method](value);
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = tx.onabort = () => reject(new Error("This browser could not save the chart. Free some space and try again."));
  });
}
const moment = ({ date, time, timezone, latitude, longitude }) => ({ date, time, timezone, latitude: Number(latitude), longitude: Number(longitude) });
const newest = (rows) => rows.sort((a, b) => b.created.localeCompare(a.created));

async function api(path, method = "GET", body) {
  const url = new URL(path, location.origin), p = url.pathname;
  if (p === "/records" && method === "GET") return newest(await store("profiles", "getAll"));
  if (p.startsWith("/records")) {
    const row = { id: p.split("/")[2] || crypto.randomUUID(), created: new Date().toISOString(), data: body.data || body };
    await store("profiles", "put", row);
    return row;
  }
  if (p === "/kundli/runs" && method === "GET") return newest(await store("runs", "getAll"));
  if (p === "/kundli/runs") {
    const chart = await server("/chart", moment(body.input));
    const now = new Date().toISOString();
    const row = { id: crypto.randomUUID(), profile_id: body.profileId, input: body.input, state: "ready", chart, fine: {}, created: now, updated: now };
    await store("runs", "put", row);
    return row;
  }
  const [, , , id, part] = p.split("/");
  if (method === "DELETE") return store("runs", "delete", id);
  const row = await store("runs", "get", id);
  if (!row) throw new Error("That chart isn’t saved in this browser. Create it again from the birth details.");
  if (!part) return row;
  const key = url.searchParams.get("path");
  if (!row.fine[key]) {
    row.fine[key] = await server("/chart", { ...moment(row.input), dasha_path: key.split("-") });
    await store("runs", "put", row);
  }
  return row.fine[key];
}

const normalBirth = (d) => ({ name: d.name.trim(), date: d.date, time: d.time, timezone: d.timezone.trim(), place: d.place.trim(), latitude: d.latitude, longitude: d.longitude, unknownTime: false });

let hide;
function toast(text) {
  const n = document.querySelector("#note");
  n.textContent = text;
  clearTimeout(hide);
  hide = setTimeout(() => (n.textContent = ""), 5000);
}
// One square picture of the open chart, for WhatsApp and similar apps.
async function shareChart({ svg, title, name, lines }) {
  const css = '.k-chart-lines{fill:#fffefa;stroke:#b59c6c;stroke-width:1.4}text{font-family:sans-serif;fill:#383b32;font-size:17px;font-weight:500}.k-sign{font-size:14px;fill:#8a6e3c}.k-asc{fill:#92713a}.k-packed{font-size:14px}.k-center{font-size:30px;fill:#9c8049}';
  const source = svg.replace("<svg ", '<svg width="800" height="800" ').replace(/<title>/, `<style>${css}</style><title>`);
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("The picture could not be made in this browser.")); i.src = src; });
  const [chart, mark] = await Promise.all([load("data:image/svg+xml;charset=utf-8," + encodeURIComponent(source)), load("/assets/kundli-wordmark.webp")]);
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = 1080; c.height = 1350;
  g.fillStyle = "#fbf8f1"; g.fillRect(0, 0, 1080, 1350);
  const mw = 300, mh = (mw * mark.height) / mark.width;
  g.drawImage(mark, 390, 40, mw, mh);
  g.textAlign = "center"; g.fillStyle = "#292c2b";
  let size = 52;
  do g.font = `600 ${size}px "DM Sans", sans-serif`; while (g.measureText(name).width > 960 && (size -= 2) > 20);
  g.fillText(name, 540, 215);
  g.fillStyle = "#80622f"; g.font = '500 28px "DM Sans", sans-serif'; g.fillText(title, 540, 262);
  g.drawImage(chart, 130, 290, 820, 820);
  g.fillStyle = "#4c5542"; g.font = '500 30px "DM Sans", sans-serif'; g.fillText(lines.join("  ·  "), 540, 1190, 980);
  g.fillStyle = "#80622f"; g.font = '26px "DM Sans", sans-serif'; g.fillText(location.host, 540, 1280);
  const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
  const file = new File([blob], "kundli.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "kundli.png"; a.target = "_blank"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
let view = 0;
async function render() {
  const mine = ++view, path = location.pathname;
  if (isTool(path)) {
    const profiles = newest(await store("profiles", "getAll"));
    if (mine === view) mountTool(path, { profiles, toast, rerender: render });
    return;
  }
  document.documentElement.lang = "en";
  const mounted = mountKundli({ shell: () => shell(path, `<div class="k-content" id="k-content" aria-live="polite"><div class="k-loading" role="status"><span></span>Opening your kundli…</div></div>`), api, user: { name: "You" }, status: { kundli: true }, go, birthFields, bindPlaces: () => bindPlaces(toast), normalBirth, toast, shareChart, standalone: true });
  wireShell(document.querySelector("#main"), path, render, practiceBar);
  return mounted;
}
function go(path) {
  history.pushState(null, "", path);
  scrollTo(0, 0);
  return render();
}
document.addEventListener("click", (ev) => {
  const a = ev.target.closest("a");
  if (!a || a.target || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
  const u = new URL(a.href);
  if (u.origin !== location.origin || /\.\w+$/.test(u.pathname)) return;
  ev.preventDefault();
  go(u.pathname + u.search);
});
addEventListener("popstate", render);
render();
