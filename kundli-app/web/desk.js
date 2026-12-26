// SPDX-License-Identifier: AGPL-3.0-only
// The astrologer's desk: requests, their own customer records, earnings and profile.
/* global document, print */
import { escape as esc } from "/kundli-model.js";
import { field, today } from "/fields.js";
import { t, weekday } from "/words.js";
import { api, card, every, face, here, me, personCard, REASONS, rupees, signIn, submitting, testNote, TOPIC, when } from "/consult.js";
import { papersCard, profileFields, readProfile, wirePapers } from "/join.js";
import { photoBox } from "/photo.js";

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

const facts = (rows) => `<dl class="t-facts">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
const TABS = () => [["", t("Today", "आज")], ["customers", t("My customers", "मेरे ग्राहक")], ["earnings", t("Earnings", "कमाई")], ["profile", t("Profile", "प्रोफ़ाइल")]];
export const tabs = (path, list, at) => `<nav class="k-tabs" aria-label="${t("Sections", "अनुभाग")}">${list.map(([k, l, n]) => `<a href="${path}${k ? "?tab=" + k : ""}" ${k === at ? 'aria-current="page"' : ""}>${l}${n ? ` <b>${n}</b>` : ""}</a>`).join("")}</nav>`;

const share = (rate, part) => rupees(Math.floor((rate * part) / 100));
function todayTab(root, d, toast) {
  const p = d.profile;
  root.innerHTML = `<div class="t-two"><section class="k-card" data-now></section><section class="k-card" data-money></section></div><section class="k-card"><h2>${t("Requests", "अनुरोध")}</h2><div data-queue aria-live="polite"></div></section><section class="k-card"><h2>${t("Recent chats", "हाल की चैट")}</h2><div data-recent></div></section>`;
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
      q("[data-money]").innerHTML = `<h2>${t("Earnings to be paid", "देय कमाई")}</h2><p class="t-score"><b>${rupees(d.earnings)}</b></p>${d.earnings >= d.min_payout && d.earnings > 0 ? `<form class="k-form">${d.paid_to ? `<p>${t("Goes to", "भेजा जाएगा:")} ${esc(d.paid_to)}</p>` : field("send_to", "UPI ID", "text", "", 'required placeholder="name@bank" autocomplete="off"')}<button class="k-button k-primary" type="submit">${t("Ask for payout", "भुगतान माँगें")}</button></form>` : `<p>${open ? t("A payout is on its way.", "भुगतान प्रक्रिया में है।") : t(`Payouts start at ${rupees(d.min_payout)}.`, `भुगतान ${rupees(d.min_payout)} से शुरू होता है।`)}</p>`}${d.payouts.map((x) => `<div class="c-row"><span>${when(x.created)}<small>${{ open: t("Requested", "माँगा गया"), paid: t("Paid", "भुगतान हुआ") + " · " + esc(x.reference), returned: t("Returned to earnings", "कमाई में लौटाया") }[x.state]}</small></span><span>${rupees(x.amount)}</span></div>`).join("")}`;
      const f = q("[data-money] form");
      if (f) submitting(f, async () => { await api("/desk/payout", { send_to: f.elements.send_to?.value }); drawn = ""; await load(); }, toast);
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
}

const GROUPS = () => ["New", "Regular", "Follow up"];
async function customersTab(root, toast, rerender) {
  const id = here().get("id");
  if (id) { await customerPage(root, id, toast, rerender); return; }
  const d = await api("/desk/customers");
  let sort = "last", find = "", group = "";
  const missed = d.customers.filter((c) => c.missed && !c.blocked), groups = [...new Set([...GROUPS(), ...d.customers.map((c) => c.grp).filter(Boolean)])];
  const link = (c) => `/desk?tab=customers&id=${c.id}`;
  root.innerHTML = (d.reminders.length ? card(t("Reminders", "याद दिलाएँ"), d.reminders.map((r) => `<div class="c-row"><span><b><a href="/desk?tab=customers&id=${r.customer}">${esc(r.name)}</a></b><small>${esc(r.body)}</small></span><span class="k-actions"><span class="c-badge ${r.due <= d.today ? "c-busy" : ""}">${r.due <= d.today ? t("Due", "आज") : esc(r.due)}</span><button type="button" class="k-button" data-done="${r.id}">${t("Done", "हो गया")}</button></span></div>`).join("")) : "") +
    (missed.length ? card(t("Missed requests", "छूटे अनुरोध"), missed.map((c) => `<a class="c-row" href="${link(c)}"><span><b>${esc(c.nickname || c.name)}</b><small>${esc(c.topic)}</small></span><span>${when(c.missed)}</span></a>`).join("")) : "") +
    card(t("Customers", "ग्राहक"), d.customers.length ? `<div class="p-bar"><input type="search" data-find placeholder="${t("Search name or topic", "नाम या विषय खोजें")}" aria-label="${t("Search", "खोजें")}"><select data-group aria-label="${t("Group", "समूह")}"><option value="">${t("All groups", "सभी समूह")}</option>${groups.map((g) => `<option>${esc(g)}</option>`).join("")}</select><select data-sort aria-label="${t("Sort", "क्रम")}"><option value="last">${t("Latest first", "नवीनतम")}</option><option value="chats">${t("Most chats", "सबसे अधिक चैट")}</option><option value="earned">${t("Most earned", "सबसे अधिक कमाई")}</option></select></div><div data-list></div>` : `<p>${t("People you chat with are kept here, with your notes.", "जिनसे आप चैट करेंगे वे यहाँ रहेंगे, आपके नोट्स के साथ।")}</p>`);
  const list = root.querySelector("[data-list]");
  const paint = () => {
    const rows = d.customers.filter((c) => (!group || c.grp === group) && (c.name + " " + c.nickname + " " + c.topic).toLowerCase().includes(find)).sort((a, b) => b[sort] - a[sort]);
    list.innerHTML = rows.map((c) => `<a class="c-row" href="${link(c)}"><span><b>${esc(c.nickname || c.name)}</b> ${c.grp ? `<span class="c-badge">${esc(c.grp)}</span>` : ""}${c.blocked ? `<span class="c-badge c-busy">${t("Blocked", "अवरुद्ध")}</span>` : ""}<small>${esc(c.topic)}</small></span><span>${t(`${c.chats} chat${c.chats === 1 ? "" : "s"} · ${c.minutes} min`, `${c.chats} चैट · ${c.minutes} मि`)}<small>${rupees(c.earned)} · ${when(c.last)}</small></span></a>`).join("") || `<p>${t("No match.", "कोई नहीं मिला।")}</p>`;
  };
  if (list) {
    paint();
    root.querySelector("[data-find]").oninput = (ev) => { find = ev.target.value.trim().toLowerCase(); paint(); };
    root.querySelector("[data-group]").onchange = (ev) => { group = ev.target.value; paint(); };
    root.querySelector("[data-sort]").onchange = (ev) => { sort = ev.target.value; paint(); };
  }
  root.querySelectorAll("[data-done]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { await api("/desk/note-state", { id: b.dataset.done, state: "done" }); await rerender(); } catch (err) { toast(err.message); } }));
}

async function customerPage(root, id, toast, rerender) {
  const c = await api("/desk/customer?id=" + encodeURIComponent(id)), b = c.birth;
  const kind = { note: t("Note", "नोट"), remedy: t("Remedy", "उपाय"), reminder: t("Reminder", "याद"), followup: t("Message sent", "भेजा संदेश") };
  root.innerHTML = `<a class="p-back" href="/desk?tab=customers">← ${t("All customers", "सभी ग्राहक")}</a>` + card(`${esc(c.nickname || c.name)}`, (b ? `<p>${esc(b.date)} · ${esc(b.time)} · ${esc(b.place)}</p>` : "") + `<form class="k-form" data-contact><div class="form-grid">${field("nickname", t("Your private name for them", "आपका रखा नाम"), "text", c.nickname, 'maxlength="60"')}<label class="field">${t("Group", "समूह")}<input name="grp" list="grps" maxlength="40" value="${esc(c.grp)}"><datalist id="grps">${GROUPS().map((g) => `<option value="${g}">`).join("")}</datalist></label><label class="field full">${t("Key facts to remember", "याद रखने की मुख्य बातें")}<textarea name="facts" rows="2" maxlength="1500">${esc(c.facts)}</textarea></label></div><button class="k-button k-primary" type="submit">${t("Save", "सहेजें")}</button></form><p class="k-help">${t("Only you can see this. Don’t write phone numbers or anything they asked you to forget.", "यह केवल आपको दिखता है। फ़ोन नंबर न लिखें।")}</p>`) +
    card(t("Send a message", "संदेश भेजें"), c.can_message ? `<form class="k-form" data-follow><label class="field full"><textarea name="body" rows="2" required maxlength="600" placeholder="${t("Namaste! How did things go after we spoke?", "नमस्ते! हमारी बात के बाद सब कैसा रहा?")}"></textarea></label><button class="k-button" type="submit">${t("Send", "भेजें")}</button></form><p class="k-help">${t("One free message after each chat. They see it on their chats page and can turn messages off.", "हर चैट के बाद एक निःशुल्क संदेश। ग्राहक इसे बंद कर सकते हैं।")}</p>` : `<p>${c.muted ? t("They’ve turned off messages from you.", "उन्होंने आपके संदेश बंद किए हैं।") : t("You’ve sent your message for the last chat. You can send another after the next one.", "पिछली चैट का संदेश भेज दिया है। अगली चैट के बाद फिर भेज सकते हैं।")}</p>`) +
    card(t("Notes, remedies and reminders", "नोट, उपाय और याद"), `<form class="k-form" data-note><div class="form-grid"><label class="field">${t("Add", "जोड़ें")}<select name="kind"><option value="note">${kind.note}</option><option value="remedy">${kind.remedy}</option><option value="reminder">${kind.reminder}</option></select></label><div data-due hidden>${field("due", t("On", "तारीख"), "date", today())}</div><label class="field full"><textarea name="body" rows="2" required maxlength="600" aria-label="${t("Text", "लिखें")}"></textarea></label></div><button class="k-button" type="submit">${t("Add", "जोड़ें")}</button></form>` +
      c.notes.map((n) => `<div class="c-row"><span><b>${kind[n.kind]}</b> ${n.state === "done" ? `<span class="c-badge c-online">${n.kind === "remedy" ? t("They did it", "उन्होंने किया") : t("Done", "हो गया")}</span>` : n.due ? `<span class="c-badge">${esc(n.due)}</span>` : ""}<small>${esc(n.body)}</small><small>${when(n.created)}</small></span>${n.kind === "followup" ? "" : `<span class="k-actions">${n.kind === "note" ? "" : `<button type="button" class="k-button" data-state="${n.state === "done" ? "open" : "done"}" data-id="${n.id}">${n.state === "done" ? t("Undo", "वापस") : t("Done", "हो गया")}</button>`}<button type="button" class="k-button" data-state="gone" data-id="${n.id}">${t("Delete", "हटाएँ")}</button></span>`}</div>`).join("")) +
    card(t("Chats", "चैट"), c.chats.map((x) => `<a class="c-row" href="/chat?id=${x.id}"><span><b>${esc(x.topic)}</b><small>${when(x.created)} · ${t(...(REASONS[x.reason] || ["", ""]))}</small></span><span>${rupees(Number(x.earned))}${x.rating ? `<small>★ ${x.rating}</small>` : ""}</span></a>`).join("")) +
    card("", c.blocked ? `<p>${t("This customer is blocked and can’t send you requests.", "यह ग्राहक अवरुद्ध है और अनुरोध नहीं भेज सकता।")}</p><button type="button" class="k-button" data-unblock>${t("Unblock", "अनब्लॉक करें")}</button>` : `<details><summary>${t("Block or report this customer", "ग्राहक को ब्लॉक या रिपोर्ट करें")}</summary><form class="k-form" data-block><label class="field">${t("What happened? This goes to our team.", "क्या हुआ? यह हमारी टीम को जाएगा।")}<textarea name="why" rows="2" required minlength="5" maxlength="400"></textarea></label><button class="k-button" type="submit">${t("Block", "ब्लॉक करें")}</button></form></details>`);
  const q = (s) => root.querySelector(s), f = q("[data-contact]"), n = q("[data-note]"), fu = q("[data-follow]"), bl = q("[data-block]");
  const contact = (more) => api("/desk/contact", { customer: id, nickname: f.elements.nickname.value, facts: f.elements.facts.value, grp: f.elements.grp.value, blocked: !!c.blocked, ...more });
  submitting(f, async () => { await contact(); toast(t("Saved.", "सहेजा गया।")); await rerender(); }, toast);
  n.elements.kind.onchange = () => { q("[data-due]").hidden = n.elements.kind.value !== "reminder"; };
  submitting(n, async () => { await api("/desk/note", { customer: id, kind: n.elements.kind.value, body: n.elements.body.value, due: n.elements.due.value }); await rerender(); }, toast);
  if (fu) submitting(fu, async () => { await api("/desk/note", { customer: id, kind: "followup", body: fu.elements.body.value }); toast(t("Message sent.", "संदेश भेजा गया।")); await rerender(); }, toast);
  if (bl) submitting(bl, async () => { await contact({ blocked: true, why: bl.elements.why.value }); await rerender(); }, toast);
  if (q("[data-unblock]")) q("[data-unblock]").onclick = async () => { await contact({ blocked: false }); await rerender(); };
  root.querySelectorAll("[data-state]").forEach((x) => (x.onclick = async () => { x.disabled = true; try { await api("/desk/note-state", { id: x.dataset.id, state: x.dataset.state }); await rerender(); } catch (err) { toast(err.message); } }));
}

const monthName = (m) => new Intl.DateTimeFormat(t("en-IN", "hi-IN-u-nu-latn"), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(m + "-15T12:00:00Z"));
async function earningsTab(root, p) {
  const e = await api("/desk/earnings" + (here().get("month") ? "?month=" + encodeURIComponent(here().get("month")) : "")), r = e.record, s = e.statement;
  root.innerHTML = `<div class="d-trio">${[[t("Today", "आज"), e.periods.today], [t("7 days", "7 दिन"), e.periods.week], [t("30 days", "30 दिन"), e.periods.month]].map(([l, x]) => `<div class="k-card"><small>${l}</small><b>${rupees(x.earned)}</b><span>${t(`${x.chats} chat${x.chats === 1 ? "" : "s"}`, `${x.chats} चैट`)}</span></div>`).join("")}</div>` +
    card(t("How you’re doing", "आपका प्रदर्शन"), facts([[t("Rating", "रेटिंग"), r.rating ? "★ " + r.rating : "—"], [t("First reply", "पहला उत्तर"), r.first_reply === null ? "—" : t(`${r.first_reply} sec`, `${r.first_reply} से`)], [t("Requests missed", "छूटे अनुरोध"), r.missed + "%"], [t("Customers who came back", "लौटे ग्राहक"), r.repeat + "%"], [t("Usual chat", "सामान्य चैट"), t(`${r.minutes} min`, `${r.minutes} मि`)], [t("Finished chats", "पूरी चैट"), r.chats]])) +
    `<section class="k-card p-print"><div class="h-head"><h2>${t("Statement", "विवरण")} · ${monthName(s.month)}</h2><span class="k-actions"><input type="month" value="${s.month}" aria-label="${t("Month", "महीना")}" data-m><button type="button" class="k-button" data-print>${t("Print or save PDF", "प्रिंट या PDF")}</button></span></div><p><b>${esc(p.name)}</b> · ${t(`Your share ${p.share}%`, `आपका हिस्सा ${p.share}%`)}</p>` +
    (s.chats.length ? `<div class="k-table-wrap" tabindex="0" role="region" aria-label="${t("Statement", "विवरण")}"><table><thead><tr>${[t("Chat", "चैट"), t("Paid minutes", "सशुल्क मिनट"), t("Customer paid", "ग्राहक ने दिया"), t("Our share", "हमारा हिस्सा"), t("You earned", "आपकी कमाई")].map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${s.chats.map((c) => `<tr><th scope="row">${when(c.created)}${c.refunded ? ` <span class="c-badge c-busy">${t("Refunded", "वापस")}</span>` : ""}</th><td>${c.paid_minutes}${c.free_minutes ? ` <small>+ ${t("free", "निःशुल्क")}</small>` : ""}</td><td>${rupees(c.paid)}</td><td>${rupees(c.platform)}</td><td>${rupees(c.yours_kept)}</td></tr>`).join("")}</tbody><tfoot><tr><th scope="row">${t("Total", "कुल")}</th><td></td><td>${rupees(s.gross)}</td><td>${rupees(s.gross - s.earned)}</td><td><b>${rupees(s.earned)}</b></td></tr></tfoot></table></div>` : `<p>${t("No finished chats this month.", "इस महीने कोई चैट पूरी नहीं हुई।")}</p>`) +
    (s.payouts.length ? `<h3>${t("Payouts", "भुगतान")}</h3>${s.payouts.map((x) => `<div class="c-row"><span>${when(x.created)}<small>${x.state === "paid" ? t("Paid", "भुगतान हुआ") + " · " + esc(x.reference) : x.state === "open" ? t("Requested", "माँगा गया") : t("Returned", "लौटाया")}</small></span><span>${rupees(x.amount)}</span></div>`).join("")}` : "") +
    `<p class="k-help">${t(`Customers have paid ${rupees(e.year)} for your chats since 1 April. Refunded chats aren’t counted. Keep this for your tax return.`, `1 अप्रैल से ग्राहकों ने आपकी चैट के लिए ${rupees(e.year)} दिए। वापस की गई चैट शामिल नहीं।`)}</p></section>`;
  root.querySelector("[data-m]").onchange = (ev) => { if (ev.target.value) { const a = document.createElement("a"); a.href = "/desk?tab=earnings&month=" + ev.target.value; document.body.append(a); a.click(); a.remove(); } };
  root.querySelector("[data-print]").onclick = () => print();
}

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first; the server counts Monday as 0
async function profileTab(root, desk, toast, rerender) {
  const [d, j] = await Promise.all([api("/desk/profile"), api("/join")]), p = d.prefs, done = Object.values(d.checks).filter(Boolean).length, all = Object.keys(d.checks).length;
  const NEED = { photo: t("Add a photo", "फ़ोटो जोड़ें"), about: t("Write a longer About you", "अपने बारे में थोड़ा और लिखें"), topics: t("Choose what you help with", "विषय चुनें"), method: t("Describe your method", "अपनी पद्धति लिखें"), hours: t("Set your weekly hours", "साप्ताहिक समय रखें"), replies: t("Save a quick reply", "एक तैयार उत्तर सहेजें"), papers: t("Get your papers checked", "दस्तावेज़ जाँच कराएँ") };
  const LEVEL = { reminder: t("Reminder", "स्मरण"), warning: t("Warning", "चेतावनी"), pause: t("Paused", "रोका गया"), removal: t("Removed", "हटाया गया") };
  const c = d.change, open = c?.state === "open", f0 = open ? c.fields : {};
  root.innerHTML = card(t("Your profile", "आपकी प्रोफ़ाइल"), `<progress max="${all}" value="${done}" aria-label="${t("Profile completeness", "प्रोफ़ाइल पूर्णता")}"></progress><p><b>${t(`${done} of ${all} done`, `${all} में से ${done} पूरे`)}</b></p>${done < all ? `<ul class="c-rules">${Object.entries(d.checks).filter(([, v]) => !v).map(([k]) => `<li>${NEED[k]}</li>`).join("")}</ul>` : ""}`) +
    d.steps.filter((s) => ["open", "appealed"].includes(s.state)).map((s) => card(LEVEL[s.level], `<p>${esc(s.reason)}</p><p class="k-help">${when(s.created)}</p>${s.state === "appealed" ? `<p><b>${t("Your appeal is being read.", "आपकी अपील देखी जा रही है।")}</b> ${esc(s.appeal)}</p>` : `<details><summary>${t("I disagree", "मैं सहमत नहीं")}</summary><form class="k-form" data-appeal="${s.id}"><label class="field">${t("Tell us your side", "अपना पक्ष बताएँ")}<textarea name="body" rows="3" required minlength="10" maxlength="800"></textarea></label><button class="k-button" type="submit">${t("Send appeal", "अपील भेजें")}</button></form></details>`}`)).join("") +
    `<div class="t-two">${card(t("Changes at once", "तुरंत बदलने वाली बातें"), `<div data-photo></div><form class="k-form" data-now><h3>${t("Weekly hours", "साप्ताहिक समय")}</h3><div class="p-week">${WEEK.map((w, i) => { const s = p.hours?.[i]?.[0] || []; return `<div><span>${weekday(w)}</span><input type="time" name="from${i}" value="${s[0] || ""}" aria-label="${weekday(w)} ${t("from", "से")}"><input type="time" name="to${i}" value="${s[1] || ""}" aria-label="${weekday(w)} ${t("to", "तक")}"></div>`; }).join("")}</div><p class="k-help">${t("Customers see these as your usual hours. You still go online yourself.", "ग्राहकों को यह आपका सामान्य समय दिखेगा। ऑनलाइन आपको स्वयं होना है।")}</p>
      <div class="form-grid"><label class="field full">${t("Days off (dates, separated by commas)", "छुट्टी के दिन (तारीखें, कॉमा से अलग)")}<input name="holidays" value="${esc((p.holidays || []).join(", "))}" placeholder="2027-01-14, 2027-03-22"></label>${field("pause", t("Break between chats, minutes", "चैट के बीच विराम, मिनट"), "number", p.pause || 0, 'min="0" max="60"')}${field("daily", t("Most chats in a day (0 = no limit)", "दिन में अधिकतम चैट (0 = सीमा नहीं)"), "number", p.daily || 0, 'min="0" max="200"')}
      <label class="field">${t("Offer", "ऑफ़र")}<select name="percent">${[0, 10, 20, 30, 50].map((n) => `<option value="${n}" ${n === (p.offer?.percent || 0) ? "selected" : ""}>${n ? n + t("% off", "% छूट") : t("No offer", "कोई नहीं")}</option>`).join("")}</select></label>${field("until", t("Offer ends on", "ऑफ़र कब तक"), "date", p.offer?.until || "")}
      <label class="field full">${t("Quick replies, one on each line", "तैयार उत्तर, हर पंक्ति में एक")}<textarea name="replies" rows="4">${esc((p.replies || []).join("\n"))}</textarea></label><label class="checkbox full"><input type="checkbox" name="free_ok" ${p.free_ok === false ? "" : "checked"}> <span>${t("Take first-time customers on their free minutes", "पहली बार आए ग्राहकों की निःशुल्क चैट लें")}</span></label></div><button class="k-button k-primary" type="submit">${t("Save", "सहेजें")}</button></form>`)}
    <div class="p-stack">${card(t("What customers see", "ग्राहकों को क्या दिखता है"), `<div class="p-preview">${personCard({ ...d.card, status: d.card.status })}</div>`)}${card(t("Changes we check first", "जाँच के बाद लागू होने वाली बातें"), `${c ? `<p class="${c.state === "declined" ? "k-alert" : "k-help"}">${{ open: t("Your last change is waiting for approval.", "पिछला बदलाव स्वीकृति की प्रतीक्षा में है।"), approved: t("Your last change was approved.", "पिछला बदलाव स्वीकृत हुआ।"), declined: t("Your last change was declined: ", "पिछला बदलाव स्वीकृत नहीं हुआ: ") + esc(c.note) }[c.state]}</p>` : ""}<form class="k-form" data-ask><div class="form-grid">${field("skills", t("Skills, separated by commas", "विद्याएँ, कॉमा से अलग"), "text", (f0.skills || d.card.skills).join(", "), "required")}${field("languages", t("Languages, separated by commas", "भाषाएँ, कॉमा से अलग"), "text", (f0.languages || d.card.languages).join(", "), "required")}${profileFields({ name: f0.name || d.card.name, rate: f0.rate || d.rate, bio: f0.bio || d.bio }, d.topics, { ...d.details, ...f0 })}</div><p class="k-help">${t("Your rate can change once every 30 days.", "दर 30 दिन में एक बार बदल सकती है।")}</p><button class="k-button k-primary" type="submit">${t("Send for approval", "स्वीकृति के लिए भेजें")}</button></form>`)}</div></div>` + papersCard(j);
  photoBox(root.querySelector("[data-photo]"), desk.profile, toast);
  const preview = root.querySelector(".p-preview");
  preview.inert = true;
  wirePapers(root, toast, rerender);
  const n = root.querySelector("form[data-now]"), a = root.querySelector("[data-ask]"), split = (x) => x.split(",").map((y) => y.trim()).filter(Boolean);
  submitting(n, async () => {
    const v = (k) => n.elements[k].value, hours = {};
    for (let i = 0; i < 7; i++) hours[i] = v("from" + i) && v("to" + i) ? [[v("from" + i), v("to" + i)]] : [];
    if (+v("percent") && !v("until")) throw new Error(t("Choose the last day of the offer.", "ऑफ़र की अंतिम तारीख चुनें।"));
    await api("/desk/prefs", { hours, holidays: split(v("holidays")), pause: +v("pause"), daily: +v("daily"), replies: v("replies").split("\n").map((x) => x.trim()).filter(Boolean), free_ok: n.elements.free_ok.checked, offer: +v("percent") ? { percent: +v("percent"), until: v("until") } : null });
    toast(t("Saved. It’s live now.", "सहेजा गया, अब लागू है।"));
    await rerender();
  }, toast);
  submitting(a, async () => { await api("/desk/change", { ...readProfile(a), skills: split(a.elements.skills.value), languages: split(a.elements.languages.value) }); toast(t("Sent for approval.", "स्वीकृति के लिए भेजा।")); await rerender(); }, toast);
  root.querySelectorAll("[data-appeal]").forEach((f) => submitting(f, async () => { await api("/desk/appeal", { id: f.dataset.appeal, body: f.elements.body.value }); await rerender(); }, toast));
}

export const DESK_VIEWS = {
  "/desk": {
    title: () => [t("Astrologer <span>Desk</span>", "ज्योतिषी <span>डेस्क</span>"), ""],
    async show({ root, toast, rerender }) {
      const m = await me();
      if (!m.user) { root.innerHTML = signIn(t("Sign in to open your desk", "डेस्क के लिए साइन इन करें")); return; }
      if (!m.user.astrologer) { root.innerHTML = card("", `<div class="c-center"><p>${t("This desk is for approved astrologers.", "यह डेस्क स्वीकृत ज्योतिषियों के लिए है।")}</p><a class="k-button k-primary" href="/join">${t("Apply to join", "आवेदन करें")}</a></div>`); return; }
      const d = await api("/desk"), p = d.profile;
      if (p.status === "applied" || p.status === "rejected") { root.innerHTML = card("", `<div class="c-center"><p>${t("You’re still joining. See what’s next.", "आपका जुड़ना अभी पूरा नहीं हुआ। अगला कदम देखें।")}</p><a class="k-button k-primary" href="/join">${t("Continue", "आगे बढ़ें")}</a></div>`); return; }
      const tab = TABS().some(([k]) => k === here().get("tab")) ? here().get("tab") : "";
      root.innerHTML = testNote(m) + (p.status === "suspended" ? `<p class="k-alert"><b>${t("Your profile is paused.", "आपकी प्रोफ़ाइल रोकी गई है।")}</b> ${esc(p.note)} <a href="/desk?tab=profile"><u>${t("Reply", "उत्तर दें")}</u></a></p>` : "") + tabs("/desk", TABS(), tab) + `<div class="p-stack" data-tab></div>`;
      const box = root.querySelector("[data-tab]");
      if (!tab) { todayTab(box, d, toast); return; }
      // Requests still ring while another tab is open.
      let known = new Set(d.queue.map((x) => x.id));
      every(box, 8000, async () => {
        const x = await api("/desk"), fresh = x.queue.filter((c) => c.state === "waiting" && !known.has(c.id));
        known = new Set(x.queue.map((c) => c.id));
        if (fresh.length) { ring(); toast(t("A customer is waiting. Open Today.", "एक ग्राहक प्रतीक्षा में है। आज खोलें।")); }
      });
      if (tab === "customers") await customersTab(box, toast, rerender);
      else if (tab === "earnings") await earningsTab(box, p);
      else await profileTab(box, d, toast, rerender);
    },
  },
};
