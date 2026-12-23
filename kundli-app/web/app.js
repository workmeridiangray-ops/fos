// SPDX-License-Identifier: AGPL-3.0-only
// Runs the shared kundli module without accounts. Charts live in IndexedDB.
/* global indexedDB, location, document, history, scrollTo, addEventListener */
import { mountKundli } from "/kundli.js";
import { escape as esc } from "/kundli-model.js";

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
async function server(path, body) {
  let r;
  try {
    r = await fetch("/api" + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  } catch {
    throw new Error("Couldn’t reach the server. Check your connection and try again.");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new Error(data?.error || "The calculation didn’t finish. Please try again.");
  return data;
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

const field = (name, label, type, value, extra) =>
  `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value ?? "")}" ${extra}></label>`;
function birthFields(_, d = {}) {
  const today = new Date().toLocaleDateString("en-CA");
  return (
    field("name", "Full name", "text", d.name, 'required maxlength="120" autocomplete="name"') +
    `<div class="field k-place"><label for="k-place">Birthplace</label><input id="k-place" name="place" value="${esc(d.place ?? "")}" required maxlength="300" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="k-place-list" aria-autocomplete="list" placeholder="Start typing a town, e.g. Panipat"><ul id="k-place-list" class="k-place-list" role="listbox" hidden></ul></div>` +
    field("date", "Date of birth", "date", d.date, `required min="1600-01-01" max="${today}"`) +
    field("time", "Time of birth", "time", d.time, "required") +
    `<input type="checkbox" name="unknownTime" hidden>` +
    `<details class="k-exact full"><summary>Coordinates and timezone</summary><div class="form-grid">` +
    field("latitude", "Latitude (north is positive)", "number", d.latitude, 'required min="-90" max="90" step="any"') +
    field("longitude", "Longitude (east is positive)", "number", d.longitude, 'required min="-180" max="180" step="any"') +
    field("timezone", "Timezone at birth", "text", d.timezone, 'required maxlength="100"') +
    `</div></details>`
  );
}
function bindPlaces() {
  const input = document.querySelector("#k-place");
  if (!input || input.dataset.bound) return;
  input.dataset.bound = "1";
  const list = document.querySelector("#k-place-list"), f = input.form, box = f.querySelector(".k-exact");
  let rows = [], at = -1, timer, turn = 0;
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); at = -1; };
  const paint = () => {
    list.innerHTML = rows.length
      ? rows.map((r, i) => `<li id="k-opt-${i}" role="option" data-i="${i}" aria-selected="${i === at}">${esc(r.name)}</li>`).join("")
      : '<li role="option" aria-disabled="true" aria-selected="false">No match. Try a nearby town, or enter coordinates below.</li>';
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (at >= 0) input.setAttribute("aria-activedescendant", "k-opt-" + at);
  };
  const choose = (r) => {
    turn++;
    input.value = r.name;
    for (const k of ["latitude", "longitude", "timezone"]) f.elements[k].value = r[k];
    box.querySelector("summary").textContent = `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)} · ${r.timezone} (edit)`;
    close();
  };
  input.addEventListener("input", () => {
    clearTimeout(timer);
    const mine = ++turn;
    // Coordinates must never survive a changed birthplace.
    for (const k of ["latitude", "longitude", "timezone"]) f.elements[k].value = "";
    box.querySelector("summary").textContent = "Coordinates and timezone";
    if (input.value.trim().length < 2) return close();
    timer = setTimeout(async () => {
      try {
        const found = await server("/places?q=" + encodeURIComponent(input.value));
        if (mine !== turn) return;
        rows = found; at = -1; paint();
      } catch (err) { if (mine === turn) toast(err.message); }
    }, 180);
  });
  input.addEventListener("keydown", (ev) => {
    if (list.hidden) return;
    if (ev.key === "Escape") close();
    else if (["ArrowDown", "ArrowUp"].includes(ev.key) && rows.length) {
      ev.preventDefault();
      at = (at + (ev.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1) + rows.length) % rows.length;
      paint();
    } else if (ev.key === "Enter" && rows.length) { ev.preventDefault(); choose(rows[Math.max(at, 0)]); }
  });
  list.addEventListener("mousedown", (ev) => {
    ev.preventDefault();
    const li = ev.target.closest("[data-i]");
    if (li) choose(rows[li.dataset.i]);
  });
  input.addEventListener("blur", close);
  // A hidden invalid field cannot show its message, so reveal it first.
  box.addEventListener("invalid", () => (box.open = true), true);
}
const normalBirth = (d) => ({ name: d.name.trim(), date: d.date, time: d.time, timezone: d.timezone.trim(), place: d.place.trim(), latitude: d.latitude, longitude: d.longitude, unknownTime: false });

let hide;
function toast(text) {
  const n = document.querySelector("#note");
  n.textContent = text;
  clearTimeout(hide);
  hide = setTimeout(() => (n.textContent = ""), 5000);
}
const render = () =>
  mountKundli({ api, user: { name: "You" }, status: { kundli: true }, go, birthFields, bindPlaces, normalBirth, toast, standalone: true });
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
  go(u.pathname === "/" ? "/birth-details" : u.pathname + u.search);
});
addEventListener("popstate", render);
render();
