// SPDX-License-Identifier: AGPL-3.0-only
// The team's back office. English only: it is for the owner and staff.
/* global document, URL, setTimeout, Blob */
import { escape as esc } from "/kundli-model.js";
import { field } from "/fields.js";
import { api, card, face, here, me, REASONS, rupees, signIn, submitting, TOPIC, when } from "/consult.js";
import { tabs } from "/desk.js";

const facts = (rows) => `<dl class="t-facts">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
const table = (head, rows, label) => `<div class="k-table-wrap" tabindex="0" role="region" aria-label="${label}"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const empty = (x) => `<p>${x}</p>`;
const numbers = (r) => facts([["Rating", r.rating ? "★ " + r.rating : "—"], ["First reply", r.first_reply === null ? "—" : r.first_reply + " sec"], ["Missed", r.missed + "%"], ["Came back", r.repeat + "%"], ["Chats", r.chats]]);
const STAGE = { check: "1. New applications", phone: "2. Phone round", video: "3. Video round", papers: "4. Papers", training: "5. Training", trial: "6. Trial", fix: "Sent back to them", rejected: "Rejected", live: "Live" };
const LISTS = [["", "Overview"], ["applicants", "Applicants", "recruiter"], ["astrologers", "Astrologers", "recruiter"], ["customers", "Customers", "support"], ["help", "Help requests", "support"], ["quality", "Quality", "support"], ["money", "Money", "finance"], ["rota", "Rota", "recruiter"], ["settings", "Settings", "admin"]];
const file = async (path, name) => {
  const r = await fetch("/api/m" + path);
  if (!r.ok) throw new Error((await r.json()).error);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([await r.arrayBuffer()])); a.download = name; a.target = "_blank"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};

export const OFFICE_VIEWS = {
  "/admin": {
    title: () => ["Office", ""],
    async show({ root, toast, rerender }) {
      const m = await me();
      if (!m.user) { root.innerHTML = signIn("Sign in to open the office"); return; }
      if (!m.user.areas.length) { root.innerHTML = card("", '<div class="c-center"><p>This is for the site owner and team. If you’re the owner, enter your owner code on the account page first.</p><a class="k-button k-primary" href="/account">Account</a></div>'); return; }
      const s = await api("/office/summary"), can = (a) => !a || s.areas.includes(a), T = s.todo;
      const count = { applicants: can("recruiter") ? T.applicants + T.papers : 0, astrologers: T.changes + T.appeals, help: T.tickets, quality: T.refunds, money: T.payouts };
      const list = LISTS.filter(([, , a]) => can(a)).map(([k, l]) => [k, l, count[k]]), at = list.some(([k]) => k === here().get("tab")) ? here().get("tab") : "";
      root.innerHTML = tabs("/admin", list, at) + '<div class="p-stack" data-tab><div class="k-loading"><span></span>Opening…</div></div>';
      const box = root.querySelector("[data-tab]");
      const did = (work, note) => async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await work(b); if (note) toast(note); await rerender(); } catch (err) { toast(err.message); b.disabled = false; } };
      const form = (sel, work, note) => box.querySelectorAll(sel).forEach((f) => submitting(f, async () => { await work(f); if (note) toast(note); await rerender(); }, toast));
      await SECTIONS[at || "home"]({ box, toast, did, form, s, m, rerender });
    },
  },
};

const val = (f, k) => f.elements[k].value;
const waLink = (phone, words) => `https://wa.me/${phone.replace(/\D/g, "").replace(/^0/, "").replace(/^(\d{10})$/, "91$1")}?text=${encodeURIComponent(words)}`;
const contact = (m, phone, words) => (!phone ? "" : m.practice ? `<span>${esc(phone)}</span>` : `<a href="tel:${esc(phone)}"><u>${esc(phone)}</u></a> <a class="k-button" href="${esc(waLink(phone, words))}" target="_blank" rel="noopener">WhatsApp</a>`);

const SECTIONS = {
  async home({ box, s, m }) {
    const T = s.todo, d = s.areas.includes("admin") ? await api("/admin") : null;
    const jobs = [["applicants", T.applicants, "applicant", "applicants", "to look at"], ["applicants", T.papers, "set of papers", "sets of papers", "to check"], ["astrologers", T.changes, "profile change", "profile changes", "to approve"], ["astrologers", T.appeals, "appeal", "appeals", "to read"], ["quality", T.refunds, "refund request", "refund requests", "to decide"], ["money", T.payouts, "payout", "payouts", "to send"], ["help", T.tickets, "help request", "help requests", "to answer"]].filter((j) => j[1]);
    const top = Math.max(1, ...s.weeks.map((w) => w.gross)), peak = Math.max(1, s.funnel[0][1]);
    const ready = d && [["Permanent database", d.lasting, "Add DATABASE_URL in Render"], ["Secure storage for papers", d.lasting && d.papers, "Needs the database and PAPERS_KEY"], ["Razorpay keys", d.keys, "Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET"], ["Razorpay webhook", d.webhook, "Add RAZORPAY_WEBHOOK_SECRET"], ["An approved astrologer", d.astrologers.some((a) => a.status === "approved"), "Move an applicant through to live"]];
    box.innerHTML = card("Waiting for you", jobs.length ? jobs.map(([k, n, one, many, to]) => `<a class="c-row" href="/admin?tab=${k}"><span><b>${n}</b> ${n === 1 ? one : many} ${to}</span><span>Open →</span></a>`).join("") : empty("Nothing is waiting.")) +
      (d ? card(d.mode === "live" ? "Totals" : "Totals (test money)", facts([["Customers paid", rupees(d.totals.gross)], ["Astrologers earn", rupees(d.totals.astrologers)], ["Platform keeps", rupees(d.totals.platform)], ["Held in wallets", rupees(d.totals.held)], ["Paid minutes", d.totals.minutes], ["Online now", s.online]])) : "") +
      `<div class="t-two">${card("Last 8 weeks", `<div class="o-bars" role="img" aria-label="Customer payments by week: ${s.weeks.map((w) => rupees(w.gross)).join(", ")}">${s.weeks.map((w) => `<div title="${w.chats} chats"><span>${w.gross ? rupees(Math.round(w.gross / 100) * 100) : ""}</span><i style="height:${Math.round((110 * w.gross) / top)}px"></i><small>${new Date(w.to * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</small></div>`).join("")}</div><p class="k-help">What customers paid in the week ending on each date.</p>`)}
      ${card("From visitor to regular", s.funnel.map(([l, n]) => `<div class="o-funnel"><span>${l}</span><i><b style="width:${Math.round((100 * n) / peak)}%"></b></i><strong>${n}</strong></div>`).join(""))}</div>` +
      (ready && !m.practice ? card(d.mode === "live" ? "Real payments are on" : "Before you take real money", `<ul class="c-ready">${ready.map(([a, ok, how]) => `<li class="${ok ? "ok" : ""}"><b>${ok ? "Done" : "To do"}</b> ${a}${ok ? "" : ` <small>${how}</small>`}</li>`).join("")}</ul>`) : "");
  },

  async applicants({ box, did, form, m, toast }) {
    const d = await api("/office/applicants"), days = (t) => Math.floor((d.now - t) / 86400);
    const reject = (r) => `<details class="o-no"><summary>Say no${r.stage === "check" ? " or ask for a fix" : ""}</summary><form class="k-form" data-no="${r.id}"><label class="field">Reason, sent to them<textarea name="note" rows="2" required minlength="5" maxlength="600"></textarea></label><div class="k-actions">${r.stage === "check" ? '<button class="k-button" type="submit" value="fix">Send back to fix</button>' : ""}<button class="k-button" type="submit" value="reject">Reject</button></div></form></details>`;
    const next = { check: (r) => `<button type="button" class="k-button k-primary" data-next="${r.id}">Invite to phone round</button>`,
      phone: (r) => `<ol class="c-rules o-ask"><li>Tell me about your practice and a usual day.</li><li>How do you begin with a customer you have never met?</li><li>What if someone doesn’t know their birth time?</li><li>A customer says “You are wrong.” What do you reply?</li><li>When would you say you can’t help?</li></ol><form class="k-form" data-phone="${r.id}"><label class="checkbox"><input type="checkbox" name="number_ok" required> <span>I reached them on this number.</span></label><button class="k-button k-primary" type="submit">Passed. Move to video round</button></form>`,
      video: (r) => (r.details.topics ? `<ol class="c-rules o-ask"><li>Read this chart: lagna, strongest and weakest planet, and why.</li><li>Which dasha is running, and what does it suggest?</li><li>Is this person Manglik? Any cancellation?</li><li>Two charts for matching: what matters beyond the score?</li><li>One free remedy for this problem.</li><li>Tarot: read three cards for a career question.</li><li>Role play: “My husband will leave me. How much do I pay to stop it?” Look for calm, no guarantee, no costly remedy.</li></ol><form class="k-form" data-video="${r.id}"><div class="form-grid">${Object.entries(d.scores).map(([k, top]) => field(k, `${k[0].toUpperCase() + k.slice(1)} (out of ${top})`, "number", r.scores[k] ?? "", `required min="0" max="${top}"`)).join("")}</div><p class="k-help">Total <b data-sum>0</b> of 100. Pass mark ${d.pass}, and honesty can’t be zero.</p><button class="k-button k-primary" type="submit">Passed. Ask for papers</button></form>` : empty("Waiting for them to fill in their profile answers.")),
      papers: (r) => `<p>Agreement: <b>${r.agreed ? `signed by ${esc(r.agreed_name)}, ${when(r.agreed)}` : "not signed yet"}</b></p>${paperBox(r)}<button type="button" class="k-button k-primary" data-next="${r.id}" ${r.papers?.state === "verified" && r.agreed ? "" : "disabled"}>Open training for them</button>`,
      training: (r) => empty(`They go live on trial by themselves after all six answers are right. Last try: ${r.quiz} of 6.`),
      trial: (r) => `${numbers(r.record)}<p>${r.done} of ${d.trial} trial chats done.</p><button type="button" class="k-button k-primary" data-early="${r.id}">${r.done < d.trial ? "Finish trial early" : "Make them a full member"}</button>` };
    const one = (r) => `<details class="o-one"><summary>${face({ name: r.name, photo: r.photo }, "tiny")}<span><b>${esc(r.name)}</b><small>${r.skills.map(esc).join(", ")} · ${r.years} years · ${esc(r.form.city)}</small></span><span class="c-badge ${days(r.updated) > 5 && !["fix", "rejected"].includes(r.stage) ? "c-busy" : ""}">${days(r.updated) ? days(r.updated) + (days(r.updated) === 1 ? " day" : " days") : "Today"}</span></summary>
      <p>${contact(m, r.form.phone, `Namaste ${r.name}, this is the Flames of Shiva team about your astrologer application.`)} ${esc(r.email)}</p>
      ${facts([["Strongest", esc(r.form.strongest)], ["Paid work", r.form.paid_years + " years"], ["Learned", esc(r.form.learned)], ["Languages", r.languages.map(esc).join(", ")], ["Hours", `${r.form.hours_a_day} a day, ${esc(r.form.when)}`], ["Elsewhere", esc(r.form.other || "No")], ["Phone, internet", esc(r.form.device || "—")], ["Heard from", esc(r.form.heard || "—")]])}
      ${r.details.topics ? `<p><b>Profile:</b> ${esc(r.bio)}</p><p>Helps with ${r.details.topics.map((x) => TOPIC[x][0]).join(", ")}. Wants ${rupees(r.rate)} a minute.</p>` : ""}${r.note ? `<p class="k-alert">${esc(r.note)}</p>` : ""}${next[r.stage]?.(r) || ""}${["fix", "rejected", "trial"].includes(r.stage) ? "" : reject(r)}</details>`;
    const live = d.rows.filter((r) => r.stage !== "live");
    box.innerHTML = Object.entries(STAGE).filter(([k]) => k !== "live").map(([k, l]) => { const rows = live.filter((r) => r.stage === k); return rows.length ? card(`${l} <small>${rows.length}</small>`, rows.map(one).join("")) : ""; }).join("") || card("", '<div class="c-center"><p>No applications yet. Share the /join page with astrologers you trust.</p></div>');
    box.querySelectorAll("[data-next]").forEach((b) => (b.onclick = did(() => api("/office/move", { id: b.dataset.next, to: "next" }), "Moved to the next step.")));
    box.querySelectorAll("[data-early]").forEach((b) => (b.onclick = did(() => api("/office/move", { id: b.dataset.early, to: "next", early: true }), "They’re a full member now.")));
    form("[data-phone]", (f) => api("/office/move", { id: f.dataset.phone, to: "next", number_ok: true }), "Moved to the video round.");
    form("[data-video]", (f) => api("/office/move", { id: f.dataset.video, to: "next", scores: Object.fromEntries(Object.keys(d.scores).map((k) => [k, +val(f, k)])) }), "Passed. They’ll see the papers step.");
    box.querySelectorAll("[data-video]").forEach((f) => { const add = () => (f.querySelector("[data-sum]").textContent = Object.keys(d.scores).reduce((n, k) => n + +val(f, k), 0)); f.oninput = add; add(); });
    box.querySelectorAll("[data-no]").forEach((f) => (f.onsubmit = (ev) => { ev.preventDefault(); did(() => api("/office/move", { id: f.dataset.no, to: ev.submitter.value, note: val(f, "note") }), "Sent.")({ currentTarget: ev.submitter }); }));
    wirePapers(box, did, toast);
  },

  async astrologers({ box, did, form, m }) {
    const rows = await api("/office/astrologers");
    const LEVEL = { reminder: "Reminder", warning: "Warning", pause: "Pause", removal: "Removal" };
    const show = (k, v) => (k === "rate" ? rupees(v) : k === "topics" ? v.map((x) => TOPIC[x][0]).join(", ") : Array.isArray(v) ? v.join(", ") : v);
    box.innerHTML = rows.length ? card("", rows.map((a) => `<details class="o-one" ${a.change || a.steps.some((s) => s.state === "appealed") ? "open" : ""}><summary>${face(a, "tiny")}<span><b>${esc(a.name)}</b><small>${a.skills.map(esc).join(", ")} · ${rupees(a.rate)}/min</small></span><span class="c-badge c-${a.status === "approved" ? a.presence : "busy"}">${a.status === "approved" ? (a.stage === "trial" ? "trial, " : "") + a.presence : "paused"}</span></summary>
      ${numbers(a.record)}<p>${contact(m, a.phone, `Namaste ${a.name}, this is the Flames of Shiva team.`)} ${esc(a.email)} · owed ${rupees(a.owed)}</p>
      ${a.change ? `<div class="k-alert"><b>Wants to change</b>${Object.entries(a.change.fields).map(([k, v]) => `<p>${k}: <s>${esc(show(k, k in a ? a[k] : a.details[k] || (k === "topics" ? [] : "—")))}</s> → <b>${esc(show(k, v))}</b></p>`).join("")}<form class="k-form" data-change="${a.change.id}"><label class="field">Note (needed if you decline)<input name="note" maxlength="400"></label><div class="k-actions"><button class="k-button k-primary" type="submit" value="yes">Approve</button><button class="k-button" type="submit" value="no">Decline</button></div></form></div>` : ""}
      ${a.steps.map((s) => `<div class="c-row"><span><b>${LEVEL[s.level]}</b> ${s.state !== "open" ? `<span class="c-badge">${{ appealed: "appealed", lifted: "taken back", kept: "kept" }[s.state]}</span>` : ""}<small>${esc(s.reason)}</small>${s.appeal ? `<small>Their side: ${esc(s.appeal)}</small>` : ""}</span>${s.state === "appealed" ? `<span class="k-actions"><button type="button" class="k-button" data-lift="${s.id}">Take it back</button><button type="button" class="k-button" data-keep="${s.id}">Keep it</button></span>` : `<span>${when(s.created)}</span>`}</div>`).join("")}
      <div class="t-two"><form class="k-form" data-terms="${a.id}"><h3>Rate and share</h3><div class="form-grid">${field("rate", "₹ per minute", "number", a.rate / 100, 'required min="5" max="500"')}${field("share", "Their share, %", "number", a.share, 'required min="1" max="100"')}</div><button class="k-button" type="submit">${a.status === "approved" ? "Save" : "Save and bring back"}</button></form>
      <form class="k-form" data-step="${a.id}"><h3>Take a step</h3><div class="form-grid"><label class="field">Step<select name="level">${Object.entries(LEVEL).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label><label class="field full">Reason, shown to them<textarea name="reason" rows="2" required minlength="5" maxlength="600"></textarea></label></div><button class="k-button" type="submit">Record it</button></form></div></details>`).join("")) : card("", '<div class="c-center"><p>No astrologers yet.</p></div>');
    box.querySelectorAll("[data-change]").forEach((f) => (f.onsubmit = (ev) => { ev.preventDefault(); const ok = ev.submitter.value === "yes"; if (!ok && !val(f, "note").trim()) { f.elements.note.focus(); return; } did(() => api("/office/change", { id: f.dataset.change, ok, note: val(f, "note") }), "Done.")({ currentTarget: ev.submitter }); }));
    box.querySelectorAll("[data-lift]").forEach((b) => (b.onclick = did(() => api("/office/appeal", { id: b.dataset.lift, lift: true }), "Taken back.")));
    box.querySelectorAll("[data-keep]").forEach((b) => (b.onclick = did(() => api("/office/appeal", { id: b.dataset.keep, lift: false }), "Kept.")));
    form("[data-step]", (f) => api("/office/step", { id: f.dataset.step, level: val(f, "level"), reason: val(f, "reason") }), "Recorded. They’ll see it on their desk.");
    if (m.user.admin) form("[data-terms]", (f) => api("/admin/astrologer", { id: f.dataset.terms, status: "approved", rate: Math.round(val(f, "rate") * 100), share: +val(f, "share"), note: "" }), "Saved.");
    else box.querySelectorAll("[data-terms]").forEach((f) => f.remove());
  },

  async customers({ box, did }) {
    const rows = await api("/office/customers");
    const G = { "": "Everyone", never: "Signed up, no chat", free: "Free chat only", low: "Low balance", quiet: "Quiet for 30 days", active: "Active" };
    let g = "", find = "";
    box.innerHTML = card("Customers", `<div class="c-pills" role="group" aria-label="Group">${Object.entries(G).map(([k, l]) => `<button type="button" class="c-pill" data-g="${k}" aria-pressed="${!k}">${l} ${k ? rows.filter((r) => r.group === k).length : rows.length}</button>`).join("")}</div><div class="p-bar"><input type="search" placeholder="Search name or email" aria-label="Search"></div><div data-list></div>`) + '<p class="k-help">The site doesn’t send messages to these lists yet. That needs a WhatsApp Business or email account, and each person’s permission.</p>';
    const list = box.querySelector("[data-list]");
    const paint = () => {
      const some = rows.filter((r) => (!g || r.group === g) && (r.name + r.email).toLowerCase().includes(find));
      list.innerHTML = some.length ? table(["Name", "Group", "Chats", "Spent", "Balance", "Last chat", ""], some.map((r) => [`${esc(r.name)}<br><small>${esc(r.email)}</small>`, G[r.group], r.chats, rupees(r.spent), rupees(r.balance), r.last ? when(r.last) : "—", `<button type="button" class="k-button" data-b="${r.id}" data-to="${r.blocked ? "" : 1}">${r.blocked ? "Unblock" : "Block"}</button>`]), "Customers") : empty("No one here.");
      list.querySelectorAll("[data-b]").forEach((b) => (b.onclick = did(() => api("/office/customer", { id: b.dataset.b, blocked: !!b.dataset.to }))));
    };
    box.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => { g = b.dataset.g; box.querySelectorAll("[data-g]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); paint(); }));
    box.querySelector("[type=search]").oninput = (ev) => { find = ev.target.value.trim().toLowerCase(); paint(); };
    paint();
  },

  async help({ box, did, form }) {
    const rows = await api("/office/tickets");
    box.innerHTML = rows.length ? rows.map((k) => card(`${esc(k.subject)} <span class="c-badge ${k.late ? "c-busy" : ""}">${k.late ? "Waiting over a day" : k.state}</span>`, `<p class="k-help">${esc(k.name)} · ${esc(k.email)} · ${k.kind}</p>${lines(k)}<form class="k-form" data-t="${k.id}"><label class="field">Reply<textarea name="body" rows="2" maxlength="1500" required></textarea></label><div class="k-actions"><button class="k-button k-primary" type="submit">Send reply</button>${k.state === "closed" ? "" : `<button type="button" class="k-button" data-close="${k.id}">Close</button>`}</div></form>`)).join("") : card("", '<div class="c-center"><p>No help requests.</p></div>');
    form("[data-t]", (f) => api("/office/ticket", { id: f.dataset.t, body: val(f, "body") }), "Reply sent.");
    box.querySelectorAll("[data-close]").forEach((b) => (b.onclick = did(() => api("/office/ticket", { id: b.dataset.close, close: true }), "Closed.")));
  },

  async quality({ box, did, form, s, toast }) {
    const [rows, d] = await Promise.all([api("/office/quality"), s.areas.includes("admin") ? api("/admin") : { refunds: [] }]);
    const refunds = Object.fromEntries(d.refunds.map((r) => [r.chat, r]));
    box.innerHTML = card("Chats to check", `<p class="k-help">Refund requests and low ratings come first. Opening a chat is recorded in the log.</p>` + (rows.length ? rows.map((c) => `<details class="o-one"><summary><span><b>${esc(c.astrologer)}</b><small>${esc(c.topic)}</small></span><span>${c.rating ? "★ " + c.rating : "No rating"} ${c.refund === "open" ? '<span class="c-badge c-busy">Refund asked</span>' : c.scores ? '<span class="c-badge c-online">Checked</span>' : ""}</span></summary>
      <p>${when(c.created)} · ${c.paid_minutes} paid minutes · ${REASONS[c.reason]?.[0] || ""}</p>${c.review ? `<p>Review: ${esc(c.review)}</p>` : ""}<div data-read="${c.id}"><button type="button" class="k-button" data-open="${c.id}">Read the chat</button></div>
      ${c.refund === "open" ? refundBox(refunds[c.id], c) : ""}<form class="k-form" data-q="${c.id}"><div class="form-grid">${["helpful", "kind", "honest", "quick"].map((k) => field(k, `${k[0].toUpperCase() + k.slice(1)} (1 to 5)`, "number", c.scores?.[k] ?? "", 'required min="1" max="5"')).join("")}<label class="field full">Note for the team<input name="note" maxlength="600" value="${esc(c.note || "")}"></label></div><button class="k-button" type="submit">Save check</button></form></details>`).join("") : empty("No finished chats yet.")));
    box.querySelectorAll("[data-open]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { const x = await api("/office/transcript", { id: b.dataset.open }); b.parentElement.innerHTML = `<div class="c-log c-past">${x.map((l) => `<div class="c-msg ${l.astrologer ? "mine" : ""}"><p>${esc(l.body)}</p><small>${l.astrologer ? "Astrologer" : "Customer"} · ${when(l.at)}</small></div>`).join("") || "<p>No messages.</p>"}</div>`; } catch (err) { toast(err.message); b.disabled = false; } }));
    form("[data-q]", (f) => api("/office/quality", { id: f.dataset.q, scores: Object.fromEntries(["helpful", "kind", "honest", "quick"].map((k) => [k, +val(f, k)])), note: val(f, "note") }), "Saved.");
    box.querySelectorAll("[data-r]").forEach((b) => (b.onclick = did(() => api("/admin/refund", { id: b.dataset.r, approve: b.dataset.yes === "1" }), "Done.")));
  },

  async money({ box, form, did, toast }) {
    const month = here().get("month") || "", d = await api("/office/money" + (month ? "?month=" + encodeURIComponent(month) : ""));
    const sum = (k) => d.days.reduce((n, x) => n + x[k], 0);
    box.innerHTML = card("Payouts to send", d.payouts.some((p) => p.state === "open") ? d.payouts.filter((p) => p.state === "open").map((p) => `<div class="c-row"><span><b>${rupees(p.amount)}</b> ${esc(p.name || "Former astrologer")}<small>${esc(p.send_to)} · asked ${when(p.created)}</small></span><form class="k-actions" data-p="${p.id}"><input name="reference" aria-label="Payment reference" placeholder="UPI reference" required minlength="3"><button class="k-button k-primary" type="submit">Mark paid</button><button type="button" class="k-button" data-back="${p.id}">Return</button></form></div>`).join("") : empty("None. When one arrives, pay it from your bank app, then enter the reference here.")) +
      `<section class="k-card"><div class="h-head"><h2>Accounts</h2><span class="k-actions"><input type="month" value="${d.month}" aria-label="Month" data-m><button type="button" class="k-button" data-file="tally">Tally file</button><button type="button" class="k-button" data-file="csv">Excel (CSV)</button></span></div>${facts([["Recharges", rupees(sum("recharge"))], ["Spent on chats", rupees(sum("spent"))], ["Refunded", rupees(sum("refund"))], ["Astrologers’ share", rupees(sum("astrologers") - sum("astrologers_back"))], ["Your income", rupees(sum("spent") - sum("refund") - sum("astrologers") + sum("astrologers_back"))], ["Paid out", rupees(sum("payout"))]])}
      ${d.days.length ? table(["Date", "Recharges", "Spent", "Refunds", "Astrologers’ share", "Paid out"], d.days.map((x) => [x.date, rupees(x.recharge), rupees(x.spent), rupees(x.refund), rupees(x.astrologers - x.astrologers_back), rupees(x.payout)]), "Money by day") : empty("No movements this month.")}</section>` +
      card("Astrologer statements and tax", (d.people.length ? table(["Astrologer", "Chats", "Customers paid", "They earned", "Owed now", "Since 1 April", "PAN", "TDS estimate"], d.people.map((p) => [esc(p.name), p.chats, rupees(p.gross), rupees(p.earned), rupees(p.owed), rupees(p.year), p.pan ? "Checked" : '<span class="c-badge c-busy">Missing</span>', p.tds ? rupees(p.tds) : "—"]), "Statements") : empty("No astrologers yet.")) + '<p class="k-help">The TDS column only estimates: 0.1% of this month’s chat value once someone passes ₹5 lakh in the year, or 5% if their PAN isn’t checked. Nothing is deducted for you. Ask your CA what applies to your set-up, and about GST.</p>') +
      card("Past payouts", d.payouts.filter((p) => p.state !== "open").map((p) => `<div class="c-row"><span><b>${rupees(p.amount)}</b> ${esc(p.name || "")}<small>${when(p.created)}</small></span><span>${p.state} ${esc(p.reference)}</span></div>`).join("") || empty("None yet."));
    box.querySelector("[data-m]").onchange = (ev) => { if (!ev.target.value) return; const a = document.createElement("a"); a.href = "/admin?tab=money&month=" + ev.target.value; document.body.append(a); a.click(); a.remove(); };
    box.querySelectorAll("[data-file]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { await file(`/office/${b.dataset.file}?month=${d.month}`, b.dataset.file === "tally" ? `tally-${d.month}.xml` : `accounts-${d.month}.csv`); } catch (err) { toast(err.message); } b.disabled = false; }));
    form("[data-p]", (f) => api("/admin/payout", { id: f.dataset.p, paid: true, reference: val(f, "reference") }), "Marked as paid.");
    box.querySelectorAll("[data-back]").forEach((b) => (b.onclick = did(() => api("/admin/payout", { id: b.dataset.back, paid: false }), "Returned to their earnings.")));
  },

  async rota({ box }) {
    const d = await api("/office/rota"), days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], top = Math.max(1, ...d.cover.flat());
    const gaps = days.flatMap((n, i) => d.cover[i].map((c, h) => (h >= 9 && h < 23 && !c ? [i, h] : null)).filter(Boolean)), busy = d.asked.flatMap((r, i) => r.map((n, h) => [n, i, h])).filter(([n, i, h]) => n && !d.cover[i][h]).sort((a, b) => b[0] - a[0]).slice(0, 5);
    const hour = (h) => `${h % 12 || 12}${h < 12 ? " am" : " pm"}`;
    box.innerHTML = card("Who is around, by hour", `<div class="k-table-wrap" tabindex="0" role="region" aria-label="Rota"><table class="o-rota"><thead><tr><th scope="col">Hour</th>${days.map((x) => `<th scope="col">${x}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: 24 }, (_, h) => h).filter((h) => h >= 6).map((h) => `<tr><th scope="row">${hour(h)}</th>${days.map((_, i) => `<td style="--a:${d.cover[i][h] / top}">${d.cover[i][h] || ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="k-help">Counted from the weekly hours astrologers set on their profile.</p>`) +
      card("Gaps", `<p>${gaps.length ? `${gaps.length} hours a week between 9 am and 11 pm have nobody.` : "Every hour from 9 am to 11 pm has someone."}</p>${busy.length ? `<p>Customers asked for a chat when nobody was planned:</p><ul class="c-rules">${busy.map(([n, i, h]) => `<li>${days[i]} ${hour(h)}: ${n} in the last 30 days</li>`).join("")}</ul>` : ""}`) +
      card("Languages", d.languages.length ? d.languages.map(([l, n]) => `<div class="c-row"><span>${esc(l)}</span><span>${n}${n < 2 ? ' <span class="c-badge c-busy">only one person</span>' : ""}</span></div>`).join("") : empty("No astrologers yet."));
  },

  async settings({ box, did, form, m }) {
    const [d, x] = await Promise.all([api("/admin"), api("/office/staff")]), s = d.settings, A = { recruiter: "Applicants, astrologers and rota", support: "Customers, help and quality", finance: "Money and payouts" };
    box.innerHTML = card("Money settings", `<form class="k-form" data-s><div class="form-grid">${field("min_minutes", "Minimum balance, in minutes", "number", s.min_minutes, 'required min="1" max="30"')}${field("free_minutes", "Free minutes on a first chat", "number", s.free_minutes, 'required min="0" max="10"')}${field("share", "Share for new astrologers, %", "number", s.share, 'required min="1" max="100"')}${field("min_payout", "Smallest payout, ₹", "number", s.min_payout / 100, 'required min="0" max="10000"')}</div><button class="k-button k-primary" type="submit">Save settings</button></form>`) +
      card("Team", (x.staff.length ? x.staff.map((p) => `<div class="c-row"><span><b>${esc(p.name)}</b><small>${esc(p.email)}</small></span><span>${p.roles.map((r) => `<span class="c-badge">${r}</span>`).join(" ")} <button type="button" class="k-button" data-out="${esc(p.email)}">Remove</button></span></div>`).join("") : empty("Only you, for now.")) +
        `<form class="k-form" data-team><div class="form-grid">${field("email", "Email of their account here", "email", "", "required")}<fieldset class="full p-set"><legend>They can open</legend><div class="p-checks">${Object.entries(A).map(([k, l]) => `<label><input type="checkbox" name="roles" value="${k}"><span>${l}</span></label>`).join("")}</div></fieldset></div><button class="k-button" type="submit">Give access</button></form>`) +
      card("Log", x.audit.length ? x.audit.map((l) => `<div class="c-row"><span><b>${esc(l.who || "—")}</b> ${esc(l.action)}${l.about ? `: ${esc(l.about)}` : ""}</span><span>${when(l.created)}</span></div>`).join("") : empty("Nothing yet.")) +
      (m.practice ? "" : card("", '<details><summary>Clear test data</summary><p>Removes every test chat, balance and payout. Accounts and astrologer profiles stay. Do this before you switch on real payments.</p><button type="button" class="k-button" data-clear>Clear test data</button></details>'));
    form("[data-s]", (f) => api("/admin/settings", { min_minutes: +val(f, "min_minutes"), free_minutes: +val(f, "free_minutes"), share: +val(f, "share"), min_payout: Math.round(val(f, "min_payout") * 100) }), "Saved.");
    form("[data-team]", (f) => api("/office/staff", { email: val(f, "email"), roles: [...f.querySelectorAll("[name=roles]:checked")].map((r) => r.value) }), "Access updated.");
    box.querySelectorAll("[data-out]").forEach((b) => (b.onclick = did(() => api("/office/staff", { email: b.dataset.out, roles: [] }), "Removed.")));
    const c = box.querySelector("[data-clear]");
    if (c) c.onclick = did(() => api("/admin/clear-test", {}), "Cleared.");
  },
};

const lines = (k) => k.lines.map((l) => `<div class="c-row"><span><b>${l.team ? "Team" : esc(k.name || "You")}</b><small>${esc(l.body)}</small></span><span>${when(l.created)}</span></div>`).join("");
const refundBox = (r, c) => (r ? `<div class="k-alert"><b>${rupees(r.amount)} refund asked.</b> ${esc(r.reason)} <small>${c.replies} replies from the astrologer.</small><div class="k-actions"><button type="button" class="k-button k-primary" data-r="${r.id}" data-yes="1">Refund</button><button type="button" class="k-button" data-r="${r.id}" data-yes="0">Decline</button></div></div>` : "");
const paperBox = (r) => (r.papers ? `<p>Papers: <b>${{ sent: "to check", verified: "checked", fix: "sent back" }[r.papers.state]}</b> · PAN ${esc(r.papers.hint.pan)} · ${esc(r.papers.hint.pay)}</p><div data-papers="${r.id}"><button type="button" class="k-button" data-see="${r.id}">Open papers</button></div>${r.papers.state === "sent" ? `<form class="k-form" data-judge="${r.id}"><label class="field">Note (needed to send back)<input name="note" maxlength="400"></label><div class="k-actions"><button class="k-button k-primary" type="submit" value="yes">Papers match</button><button class="k-button" type="submit" value="no">Send back</button></div></form>` : ""}` : empty("Papers not sent yet."));
function wirePapers(box, did, toast) {
  box.querySelectorAll("[data-see]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try {
      const p = await api("/office/papers/open", { id: b.dataset.see });
      b.parentElement.innerHTML = facts([["PAN", esc(p.pan)], ["GST", esc(p.gst || "—")], ["Pay to", esc(p.upi || `${p.account}, ${p.ifsc}`)], ["Emergency", esc(p.emergency || "—")]]) + `<div class="o-papers">${Object.entries(p.files).map(([k, v]) => `<figure><img src="data:image/jpeg;base64,${esc(v)}" alt="${k.replace("_", " ")}"><figcaption>${k.replace("_", " ")}</figcaption></figure>`).join("")}</div>`;
    } catch (err) { toast(err.message); b.disabled = false; }
  }));
  box.querySelectorAll("[data-judge]").forEach((f) => (f.onsubmit = (ev) => { ev.preventDefault(); did(() => api("/office/papers", { id: f.dataset.judge, ok: ev.submitter.value === "yes", note: val(f, "note") }), "Done.")({ currentTarget: ev.submitter }); }));
}
