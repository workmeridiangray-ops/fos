// SPDX-License-Identifier: AGPL-3.0-only
/* global document */
import { escape as esc } from "/kundli-model.js";
import { t } from "/words.js";

export async function server(path, body) {
  let r;
  try {
    r = await fetch("/api" + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  } catch {
    throw new Error(t("Couldn’t reach the server. Check your connection and try again.", "सर्वर से संपर्क नहीं हो पाया। इंटरनेट जाँचकर फिर कोशिश करें।"));
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new Error(data?.error || t("The calculation didn’t finish. Please try again.", "गणना पूरी नहीं हुई। कृपया फिर कोशिश करें।"));
  return data;
}
export const field = (name, label, type, value, extra = "") =>
  `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value ?? "")}" ${extra}></label>`;
export const today = () => new Date().toLocaleDateString("en-CA");
const found = (d) => (d.latitude !== undefined && d.latitude !== "" ? `${Number(d.latitude).toFixed(4)}, ${Number(d.longitude).toFixed(4)} · ${esc(d.timezone)} (${t("edit", "बदलें")})` : t("Coordinates and timezone", "अक्षांश, देशांतर और समय क्षेत्र"));

export function placeFields(p = "", d = {}, label = t("Birthplace", "जन्म स्थान")) {
  return (
    `<div class="field k-place full" data-place="${p}"><label for="${p}k-place">${label}</label><input id="${p}k-place" name="${p}place" value="${esc(d.place ?? "")}" required maxlength="300" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="${p}k-place-list" aria-autocomplete="list" placeholder="${t("Start typing a town, e.g. Panipat", "शहर का नाम लिखें, जैसे पानीपत")}"><ul id="${p}k-place-list" class="k-place-list" role="listbox" hidden></ul></div>` +
    `<details class="k-exact full" data-exact="${p}"><summary>${found(d)}</summary><div class="form-grid">` +
    field(p + "latitude", t("Latitude (north is positive)", "अक्षांश (उत्तर धनात्मक)"), "number", d.latitude, 'required min="-90" max="90" step="any"') +
    field(p + "longitude", t("Longitude (east is positive)", "देशांतर (पूर्व धनात्मक)"), "number", d.longitude, 'required min="-180" max="180" step="any"') +
    field(p + "timezone", t("Timezone", "समय क्षेत्र"), "text", d.timezone, 'required maxlength="100"') +
    `</div></details>`
  );
}
export const momentFields = (p = "", d = {}) =>
  field(p + "date", t("Date of birth", "जन्म तिथि"), "date", d.date, `required min="1800-01-01" max="${today()}"`) +
  field(p + "time", t("Time of birth", "जन्म समय"), "time", d.time, "required");
export const birthFields = (p, d = {}) =>
  field("name", "Full name", "text", d.name, 'required maxlength="120" autocomplete="name"') + momentFields(p, d) + `<input type="checkbox" name="unknownTime" hidden>` + placeFields(p, d);

export function bindPlaces(onError = () => {}, onChoose = () => {}) {
  document.querySelectorAll("[data-place]").forEach((wrap) => {
    if (wrap.dataset.bound) return;
    wrap.dataset.bound = "1";
    const p = wrap.dataset.place, input = wrap.querySelector("input"), list = wrap.querySelector("ul"), f = input.form, box = f.querySelector(`[data-exact="${p}"]`);
    const summary = box.querySelector("summary");
    let rows = [], at = -1, timer, turn = 0;
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); at = -1; };
    const paint = () => {
      list.innerHTML = rows.length
        ? rows.map((r, i) => `<li id="${p}k-opt-${i}" role="option" data-i="${i}" aria-selected="${i === at}">${esc(r.name)}</li>`).join("")
        : `<li role="option" aria-disabled="true" aria-selected="false">${t("No match. Try a nearby town, or enter coordinates below.", "नहीं मिला। पास का शहर लिखें या नीचे निर्देशांक भरें।")}</li>`;
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      if (at >= 0) input.setAttribute("aria-activedescendant", p + "k-opt-" + at);
    };
    const choose = (r) => {
      turn++;
      input.value = r.name;
      for (const k of ["latitude", "longitude", "timezone"]) f.elements[p + k].value = r[k];
      summary.textContent = found(r);
      close();
      onChoose(r);
    };
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const mine = ++turn;
      // Coordinates must never survive a changed place.
      for (const k of ["latitude", "longitude", "timezone"]) f.elements[p + k].value = "";
      summary.textContent = found({});
      if (input.value.trim().length < 2) return close();
      timer = setTimeout(async () => {
        try {
          const hits = await server("/places?q=" + encodeURIComponent(input.value));
          if (mine !== turn) return;
          rows = hits; at = -1; paint();
        } catch (err) { if (mine === turn) onError(err.message); }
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
  });
}
