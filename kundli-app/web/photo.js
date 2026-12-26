// SPDX-License-Identifier: AGPL-3.0-only
/* global document */
import { t } from "/words.js";
import { api, face } from "/consult.js";

// Shrinks a picked photo to a small square before it leaves the phone.
export function photoBox(box, person, toast) {
  box.innerHTML = `<div class="c-photo">${face(person, "big")}<label class="k-button">${person.photo ? t("Change photo", "फ़ोटो बदलें") : t("Add your photo", "अपनी फ़ोटो जोड़ें")}<input type="file" accept="image/*" class="k-sr-only"></label></div>`;
  box.querySelector("input").onchange = async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      const img = await globalThis.createImageBitmap(file), c = document.createElement("canvas"), side = Math.min(img.width, img.height);
      c.width = c.height = 320;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, 320, 320);
      g.drawImage(img, (img.width - side) / 2, Math.max(0, (img.height - side) / 4), side, side, 0, 0, 320, 320);
      let q = .85, data = "";
      do { data = c.toDataURL("image/jpeg", q).split(",")[1]; q -= .12; } while (data.length > 56000 && q > .2);
      const r = await api("/photo", { jpeg: data });
      photoBox(box, { ...person, photo: r.photo }, toast);
    } catch (err) { toast(err.name === "InvalidStateError" ? t("That file isn’t a photo we can read.", "यह फ़ोटो नहीं खुल पाई।") : err.message); }
  };
}
