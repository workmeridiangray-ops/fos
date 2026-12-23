// SPDX-License-Identifier: AGPL-3.0-only
/* global document */
import { escape as esc } from "/kundli-model.js";
import { field } from "/fields.js";
import { t } from "/words.js";
import { api, card, every, face, me, REASONS, rupees, signIn, submitting, testNote, when } from "/consult.js";

const split = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
const paise = (v) => Math.round(Number(v) * 100);
const share = (rate, part) => rupees(Math.floor((rate * part) / 100));

function applyForm(root, toast, old, redo) {
  root.querySelector("[data-apply]").innerHTML = `<form class="k-form"><div class="form-grid">${field("name", t("Display name", "प्रदर्शित नाम"), "text", old?.name, 'required maxlength="80"')}${field("years", t("Years of experience", "अनुभव (वर्ष)"), "number", old?.years, 'required min="0" max="70"')}${field("skills", t("Skills, separated by commas", "विद्याएँ, कॉमा से अलग"), "text", old?.skills.join(", "), 'required placeholder="Vedic, Tarot, Numerology"')}${field("languages", t("Languages, separated by commas", "भाषाएँ, कॉमा से अलग"), "text", old?.languages.join(", "), 'required placeholder="Hindi, English"')}${field("rate", t("Rate you’d like, ₹ per minute", "आपकी दर, ₹ प्रति मिनट"), "number", old ? old.rate / 100 : "", 'required min="5" max="500" step="1"')}<label class="field full">${t("About you: training, experience and how you help", "आपके बारे में: शिक्षा, अनुभव और आप कैसे मदद करते हैं")}<textarea name="bio" required minlength="40" maxlength="1500" rows="5">${esc(old?.bio || "")}</textarea></label></div><button class="k-button k-primary" type="submit">${t("Send application", "आवेदन भेजें")}</button></form>`;
  const f = root.querySelector("[data-apply] form");
  submitting(f, async () => {
    const v = (k) => f.elements[k].value;
    await api("/apply", { name: v("name"), years: +v("years"), skills: split(v("skills")), languages: split(v("languages")), rate: paise(v("rate")), bio: v("bio") });
    redo();
  }, toast);
}

// Shrinks a picked photo to a small square before it leaves the phone.
function photoBox(box, person, toast) {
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

let sound;
function ring() {
  // A short tone, so a request is noticed when the tab is in the background.
  try {
    sound ??= new globalThis.AudioContext();
    const o = sound.createOscillator(), g = sound.createGain();
    o.frequency.value = 660; g.gain.setValueAtTime(.15, sound.currentTime); g.gain.exponentialRampToValueAtTime(.001, sound.currentTime + .7);
    o.connect(g).connect(sound.destination); o.start(); o.stop(sound.currentTime + .7);
  } catch { /* sound is optional */ }
}

export const DESK_VIEWS = {
  "/join": {
    title: () => [t("Sign up <span>as Astrologer</span>", "ज्योतिषी <span>बनें</span>"), t("Set your rate, choose your hours, get paid for each minute.", "अपनी दर रखें, समय चुनें, हर मिनट की कमाई पाएँ।")],
    async show({ root, toast, rerender }) {
      const m = await me();
      if (m.user?.astrologer) { root.innerHTML = card("", `<div class="c-center"><p>${t("You’ve already applied.", "आप आवेदन कर चुके हैं।")}</p><a class="k-button k-primary" href="/desk">${t("Open your desk", "डेस्क खोलें")}</a></div>`); return; }
      root.innerHTML = testNote(m) + card(t("How it works", "यह कैसे काम करता है"), `<ol class="c-rules"><li>${t("Apply below. We check your experience, then approve your profile and rate.", "नीचे आवेदन करें। अनुभव जाँचकर हम प्रोफ़ाइल और दर स्वीकृत करते हैं।")}</li><li>${t("Go online from your desk whenever you’re free. Customers join your queue.", "खाली होने पर डेस्क से ऑनलाइन हों। ग्राहक आपकी कतार में आते हैं।")}</li><li>${t("Accept a request, open their kundli and chat.", "अनुरोध स्वीकार करें, कुंडली खोलें और चैट करें।")}</li><li>${t("Your share is added every minute. Ask for a payout to your UPI ID.", "हर मिनट आपका हिस्सा जुड़ता है। UPI पर भुगतान माँगें।")}</li></ol><p>${t("Please don’t promise results, frighten people, sell black-magic remedies or give medical advice.", "कृपया परिणाम की गारंटी न दें, डराएँ नहीं, काला जादू के उपाय न बेचें और चिकित्सा सलाह न दें।")}</p>`) + (m.user ? card(t("Your application", "आपका आवेदन"), "<div data-apply></div>") : signIn(t("Sign in to apply", "आवेदन के लिए साइन इन करें")));
      if (m.user) applyForm(root, toast, null, rerender);
    },
  },
  "/desk": {
    title: () => [t("Astrologer <span>Desk</span>", "ज्योतिषी <span>डेस्क</span>"), ""],
    async show({ root, toast, rerender }) {
      const m = await me();
      if (!m.user) { root.innerHTML = signIn(t("Sign in to open your desk", "डेस्क के लिए साइन इन करें")); return; }
      if (!m.user.astrologer) { root.innerHTML = card("", `<div class="c-center"><p>${t("This desk is for approved astrologers.", "यह डेस्क स्वीकृत ज्योतिषियों के लिए है।")}</p><a class="k-button k-primary" href="/join">${t("Apply to join", "आवेदन करें")}</a></div>`); return; }
      let d = await api("/desk");
      const p = d.profile;
      if (p.status !== "approved") {
        root.innerHTML = card({ applied: t("Application received", "आवेदन मिल गया"), rejected: t("Changes needed", "बदलाव आवश्यक"), suspended: t("Profile paused", "प्रोफ़ाइल रोकी गई") }[p.status], `<p>${p.status === "applied" ? t("We’re reviewing it. You can go online once it’s approved.", "हम इसे देख रहे हैं। स्वीकृति के बाद आप ऑनलाइन हो सकते हैं।") : esc(p.note)}</p>`) + card(t("Profile photo", "प्रोफ़ाइल फ़ोटो"), "<div data-photo></div>") + (p.status === "rejected" ? card(t("Send it again", "फिर भेजें"), "<div data-apply></div>") : "");
        photoBox(root.querySelector("[data-photo]"), p, toast);
        if (p.status === "rejected") applyForm(root, toast, p, rerender);
        return;
      }
      root.innerHTML = testNote(m) + `<div class="t-two"><section class="k-card" data-now></section><section class="k-card" data-money></section></div><section class="k-card"><h2>${t("Requests", "अनुरोध")}</h2><div data-queue aria-live="polite"></div></section><section class="k-card"><h2>${t("Recent chats", "हाल की चैट")}</h2><div data-recent></div></section><section class="k-card"><h2>${t("Profile photo", "प्रोफ़ाइल फ़ोटो")}</h2><div data-photo></div></section>`;
      photoBox(root.querySelector("[data-photo]"), p, toast);
      const q = (s) => root.querySelector(s);
      let known = new Set(d.queue.map((c) => c.id)), drawn = "", title = document.title;
      const act = (work) => async (ev) => { ev.target.disabled = true; try { await work(); } catch (err) { toast(err.message); } if (root.isConnected) { drawn = ""; await load(); } };
      const paint = () => {
        const key = JSON.stringify([d.profile.online, d.earnings, d.payouts, d.queue.map((c) => [c.id, c.state]), d.recent.map((c) => c.id)]);
        if (key === drawn) return;
        drawn = key;
        const on = d.profile.online;
        q("[data-now]").innerHTML = `<h2>${esc(p.name)}</h2><p class="t-answer">${on ? t("You’re online", "आप ऑनलाइन हैं") : t("You’re offline", "आप ऑफ़लाइन हैं")}</p><p>${on ? t("Keep this page open to stay visible.", "दिखते रहने के लिए यह पेज खुला रखें।") : t("Customers can’t send requests.", "ग्राहक अनुरोध नहीं भेज सकते।")}</p><button type="button" class="k-button ${on ? "" : "k-primary"}" data-on>${on ? t("Go offline", "ऑफ़लाइन हों") : t("Go online", "ऑनलाइन हों")}</button><p class="k-help">${t(`${rupees(p.rate)} a minute, your share ${share(p.rate, p.share)}`, `${rupees(p.rate)} प्रति मिनट, आपका हिस्सा ${share(p.rate, p.share)}`)}</p>`;
        q("[data-on]").onclick = act(() => { ring(); return api("/desk/online", { online: !on }); });
        const open = d.payouts.some((x) => x.state === "open");
        q("[data-money]").innerHTML = `<h2>${t("Earnings to be paid", "देय कमाई")}</h2><p class="t-score"><b>${rupees(d.earnings)}</b></p>${d.earnings >= d.min_payout && d.earnings > 0 ? `<form class="k-form">${field("send_to", "UPI ID", "text", "", 'required placeholder="name@bank" autocomplete="off"')}<button class="k-button k-primary" type="submit">${t("Ask for payout", "भुगतान माँगें")}</button></form>` : `<p>${open ? t("A payout is on its way.", "भुगतान प्रक्रिया में है।") : t(`Payouts start at ${rupees(d.min_payout)}.`, `भुगतान ${rupees(d.min_payout)} से शुरू होता है।`)}</p>`}${d.payouts.map((x) => `<div class="c-row"><span>${when(x.created)}<small>${{ open: t("Requested", "माँगा गया"), paid: t("Paid", "भुगतान हुआ") + " · " + esc(x.reference), returned: t("Returned to earnings", "कमाई में लौटाया") }[x.state]}</small></span><span>${rupees(x.amount)}</span></div>`).join("")}`;
        const f = q("[data-money] form");
        if (f) submitting(f, async () => { await api("/desk/payout", { send_to: f.elements.send_to.value }); drawn = ""; await load(); }, toast);
        q("[data-queue]").innerHTML = d.queue.length ? d.queue.map((c) => `<div class="c-row"><span><b>${esc(c.customer.name)}</b><small>${esc(c.topic)}</small></span><span class="k-actions">${c.state === "waiting" ? `<button type="button" class="k-button k-primary" data-yes="${c.id}">${t("Accept", "स्वीकारें")}</button><button type="button" class="k-button" data-no="${c.id}">${t("Decline", "मना करें")}</button>` : `<a class="k-button k-primary" href="/chat?id=${c.id}">${t("Open chat", "चैट खोलें")}</a>`}</span></div>`).join("") : `<p>${on ? t("No one is waiting. You’ll hear a tone when someone asks.", "अभी कोई प्रतीक्षा में नहीं। अनुरोध आने पर ध्वनि बजेगी।") : t("Go online to receive requests.", "अनुरोध पाने के लिए ऑनलाइन हों।")}</p>`;
        q("[data-queue]").querySelectorAll("[data-yes]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { const r = await api("/desk/accept", { chat: b.dataset.yes }); const a = document.createElement("a"); a.href = "/chat?id=" + r.id; document.body.append(a); a.click(); a.remove(); } catch (err) { toast(err.message); drawn = ""; await load(); } }));
        q("[data-queue]").querySelectorAll("[data-no]").forEach((b) => (b.onclick = act(() => api(`/chats/${b.dataset.no}/end`, {}))));
        q("[data-recent]").innerHTML = d.recent.length ? d.recent.map((c) => `<a class="c-row" href="/chat?id=${c.id}"><span><b>${esc(c.customer.name)}</b><small>${when(c.created)} · ${t(...(REASONS[c.reason] || ["", ""]))}</small></span><span>${rupees(c.earned)}${c.rating ? `<small>★ ${c.rating}</small>` : ""}</span></a>`).join("") : `<p>${t("None yet.", "अभी कोई नहीं।")}</p>`;
      };
      const load = async () => {
        d = await api("/desk");
        const fresh = d.queue.filter((c) => c.state === "waiting" && !known.has(c.id));
        if (fresh.length) ring();
        known = new Set(d.queue.map((c) => c.id));
        const n = d.queue.filter((c) => c.state === "waiting").length;
        document.title = n ? `(${n}) ${title}` : title;
        paint();
      };
      paint();
      every(root.firstElementChild, 5000, load);
    },
  },
  "/admin": {
    title: () => ["Admin", "Applications, refunds, payouts and settings."],
    async show({ root, toast, rerender }) {
      const m = await me();
      if (!m.user) { root.innerHTML = signIn("Sign in to open admin"); return; }
      if (!m.user.admin) { root.innerHTML = card("", '<div class="c-center"><p>Open your account page and enter the owner code first.</p><a class="k-button k-primary" href="/account">Account</a></div>'); return; }
      const d = await api("/admin"), s = d.settings, T = d.totals;
      const ready = [["Permanent database", d.lasting, "Add DATABASE_URL in Render"], ["Razorpay keys", d.keys, "Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET"], ["Razorpay webhook", d.webhook, "Add RAZORPAY_WEBHOOK_SECRET"], ["An approved astrologer", d.astrologers.some((a) => a.status === "approved"), "Approve an application below"]];
      const group = (title, inner, empty) => card(title, inner || `<p>${empty}</p>`);
      root.innerHTML = card(d.mode === "live" ? "Real payments are on" : "Test mode", `<ul class="c-ready">${ready.map(([a, ok, how]) => `<li class="${ok ? "ok" : ""}"><b>${ok ? "Done" : "To do"}</b> ${a}${ok ? "" : ` <small>${how}</small>`}</li>`).join("")}</ul>`) +
        card(d.mode === "live" ? "Totals" : "Totals (test)", `<dl class="t-facts">${[["Customers paid", rupees(T.gross)], ["Astrologers earn", rupees(T.astrologers)], ["Platform keeps", rupees(T.platform)], ["Money held in wallets", rupees(T.held)], ["Paid minutes", T.minutes], ["Finished chats", T.chats], ["Accounts", T.customers]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`) +
        group("Astrologers", d.astrologers.map((a) => `<form class="c-admin" data-a="${a.id}"><p>${face(a, "tiny")} <b>${esc(a.name)}</b> <span class="c-badge c-${a.status === "approved" ? a.presence : "offline"}">${a.status}${a.status === "approved" ? ", " + a.presence : ""}</span></p><p><small>${esc(a.email)} · ${a.skills.map(esc).join(", ")} · ${a.languages.map(esc).join(", ")} · ${a.years} years · owed ${rupees(a.owed)}</small></p><p>${esc(a.bio)}</p><div class="form-grid">${field("rate", "Rate, ₹ per minute", "number", a.rate / 100, 'required min="5" max="500"')}${field("share", "Astrologer’s share, %", "number", a.share, 'required min="1" max="100"')}${field("note", "Note to them (for reject or suspend)", "text", a.note, 'maxlength="500"')}</div><div class="k-actions"><button class="k-button k-primary" type="submit" value="approved">${a.status === "approved" ? "Save" : "Approve"}</button>${a.status === "approved" ? '<button class="k-button" type="submit" value="suspended">Suspend</button>' : a.status === "applied" ? '<button class="k-button" type="submit" value="rejected">Reject</button>' : ""}</div></form>`).join(""), "No applications yet. Share the /join page with astrologers you trust.") +
        group("Refund requests", d.refunds.map((r) => `<div class="c-row"><span><b>${rupees(r.amount)}</b> ${esc(r.astrologer)}<small>${esc(r.reason)} · ${r.replies} replies from astrologer · ${when(r.created)}</small></span>${r.state === "open" ? `<span class="k-actions"><button type="button" class="k-button k-primary" data-r="${r.id}">Refund</button><button type="button" class="k-button" data-rn="${r.id}">Decline</button></span>` : `<span>${r.state}</span>`}</div>`).join(""), "None.") +
        group("Payouts", d.payouts.map((p) => `<div class="c-row"><span><b>${rupees(p.amount)}</b> ${esc(p.name || "Former astrologer")}${p.mode === "test" ? " (test)" : ""}<small>${esc(p.send_to)} · ${when(p.created)}</small></span>${p.state === "open" ? `<form class="k-actions" data-p="${p.id}"><input name="reference" aria-label="Payment reference" placeholder="UPI reference" required minlength="3"><button class="k-button k-primary" type="submit">Mark paid</button><button type="button" class="k-button" data-pn="${p.id}">Return</button></form>` : `<span>${p.state} ${esc(p.reference)}</span>`}</div>`).join(""), "None. Pay the UPI ID yourself, then enter the reference here.") +
        card("Settings", `<form class="k-form" data-s><div class="form-grid">${field("min_minutes", "Minimum balance, in minutes", "number", s.min_minutes, 'required min="1" max="30"')}${field("free_minutes", "Free minutes on a first chat", "number", s.free_minutes, 'required min="0" max="10"')}${field("share", "Default astrologer’s share, %", "number", s.share, 'required min="1" max="100"')}${field("min_payout", "Smallest payout, ₹", "number", s.min_payout / 100, 'required min="0" max="10000"')}</div><button class="k-button k-primary" type="submit">Save settings</button></form>`) +
        group("Recent chats", d.chats.map((c) => `<div class="c-row"><span><b>${esc(c.astrologer || "Former astrologer")}</b><small>${when(c.created)} · ${c.state}${c.reason ? ", " + c.reason.replaceAll("_", " ") : ""}${c.mode === "test" ? " · test" : ""}</small></span><span>${rupees(c.amount)}<small>${c.paid_minutes} paid min${c.rating ? " · ★ " + c.rating : ""}</small></span></div>`).join(""), "None yet.") +
        card("", '<details><summary>Clear test data</summary><p>Removes every test chat, balance and payout. Accounts and astrologer profiles stay. Do this before you switch on real payments.</p><button type="button" class="k-button" data-clear>Clear test data</button></details>');
      const did = (work) => async (ev) => { ev.target.disabled = true; try { await work(); await rerender(); } catch (err) { toast(err.message); ev.target.disabled = false; } };
      root.querySelectorAll("[data-a]").forEach((f) => (f.onsubmit = (ev) => { ev.preventDefault(); const v = (k) => f.elements[k].value; did(() => api("/admin/astrologer", { id: f.dataset.a, status: ev.submitter.value, rate: paise(v("rate")), share: +v("share"), note: v("note") }))({ target: ev.submitter }); }));
      root.querySelectorAll("[data-r]").forEach((b) => (b.onclick = did(() => api("/admin/refund", { id: b.dataset.r, approve: true }))));
      root.querySelectorAll("[data-rn]").forEach((b) => (b.onclick = did(() => api("/admin/refund", { id: b.dataset.rn, approve: false }))));
      root.querySelectorAll("[data-p]").forEach((f) => submitting(f, async () => { await api("/admin/payout", { id: f.dataset.p, paid: true, reference: f.elements.reference.value }); await rerender(); }, toast));
      root.querySelectorAll("[data-pn]").forEach((b) => (b.onclick = did(() => api("/admin/payout", { id: b.dataset.pn, paid: false }))));
      const f = root.querySelector("[data-s]");
      submitting(f, async () => { const v = (k) => +f.elements[k].value; await api("/admin/settings", { min_minutes: v("min_minutes"), free_minutes: v("free_minutes"), share: v("share"), min_payout: paise(v("min_payout")) }); toast("Saved."); await rerender(); }, toast);
      root.querySelector("[data-clear]").onclick = did(() => api("/admin/clear-test", {}));
    },
  },
};
