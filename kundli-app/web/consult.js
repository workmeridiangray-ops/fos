// SPDX-License-Identifier: AGPL-3.0-only
/* global document, location, setTimeout, confirm */
import { escape as esc, chartSVG } from "/kundli-model.js";
import { server, field, placeFields, momentFields, bindPlaces } from "/fields.js";
import { icon, verified } from "/shell.js";
import * as w from "/words.js";
const { t } = w;

export const api = (path, body) => server("/m" + path, body);
export const rupees = (p) => "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: p % 100 ? 2 : 0 }).format(p / 100);
export const when = (s) => (s ? new Intl.DateTimeFormat(t("en-IN", "hi-IN-u-nu-latn"), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(s * 1000)) : "—");
export const card = (title, inner, cls = "") => `<section class="k-card ${cls}">${title ? `<h2>${title}</h2>` : ""}${inner}</section>`;
export const me = () => api("/me");
export const TOPIC = {
  marriage: ["Marriage", "विवाह"], love: ["Love", "प्रेम"], career: ["Career and jobs", "करियर और नौकरी"], business: ["Business", "व्यापार"], money: ["Money", "धन"], children: ["Children", "संतान"], education: ["Studies", "शिक्षा"],
  property: ["House and property", "मकान और संपत्ति"], legal: ["Court matters", "कानूनी मामले"], travel: ["Travel abroad", "विदेश यात्रा"], family: ["Family", "परिवार"],
};
// Words people use, in English, Hindi and Hindi typed in English letters.
const HEARD = {
  marriage: /marr|wedding|shaadi|shadi|vivah|rishta|manglik|husband|wife|pati|patni|divorce|talaq|शादी|विवाह|रिश्त|पति|पत्नी|तलाक/i, love: /love|breakup|break up|relationship|boyfriend|girlfriend|\bex\b|pyaar|pyar|prem|प्यार|प्रेम|ब्रेकअप/i,
  career: /job|career|promotion|transfer|boss|office|naukri|interview|salary|नौकरी|करियर|प्रमोशन|तबादला/i, business: /business|shop|startup|partner|dhandha|vyapar|dukaan|dukan|व्यापार|दुकान|धंधा/i, money: /money|loan|debt|paisa|paise|karz|karza|savings|पैस|कर्ज|धन\b/i,
  children: /child|baby|pregnan|santan|bachch|kids|संतान|बच्च/i, education: /exam|study|studies|college|school|marks|padhai|neet|jee|upsc|पढ़ाई|परीक्षा/i, property: /house|home|flat|property|land|plot|ghar|makaan|makan|zameen|मकान|घर\b|ज़मीन|जमीन|संपत्ति/i,
  legal: /court|case|police|legal|lawyer|mukadma|कोर्ट|मुकदम|केस/i, travel: /abroad|visa|foreign|travel|videsh|settle|विदेश|वीज़ा|वीजा/i, family: /family|parents|mother|father|brother|sister|in-laws|sasural|saas|parivar|परिवार|माता|पिता|ससुराल/i,
};
export const heard = (words) => Object.keys(HEARD).filter((k) => HEARD[k].test(words));
// Topic first, then who is free now, then rating.
export const suggest = (rows, topics) => rows.map((a) => ({ a, fit: a.topics.filter((x) => topics.includes(x)) })).filter((x) => x.fit.length)
  .sort((x, y) => y.fit.length - x.fit.length || ["online", "busy", "offline"].indexOf(x.a.status) - ["online", "busy", "offline"].indexOf(y.a.status) || (y.a.rating || 0) - (x.a.rating || 0)).slice(0, 3);
const go = (href) => { const a = document.createElement("a"); a.href = href; document.body.append(a); a.click(); a.remove(); };
export const here = () => new URLSearchParams(location.search);
export const testNote = (m) => (m.mode === "test" && !m.practice ? `<p class="k-alert">${t("Test mode: no real money is used.", "परीक्षण मोड: असली पैसा नहीं लगता।")}${m.lasting ? "" : " " + t("Accounts and chats are wiped whenever the server restarts.", "सर्वर दोबारा शुरू होने पर खाते और चैट मिट जाते हैं।")}</p>` : "");
export const signIn = (text) => card("", `<div class="c-center"><h2>${text}</h2><a class="k-button k-primary" href="/account?next=${encodeURIComponent(location.pathname + location.search)}">${t("Sign in or create an account", "साइन इन करें या खाता बनाएँ")}</a></div>`);
export function submitting(form, work, toast) {
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const b = form.querySelector("[type=submit]");
    b.disabled = true;
    try { await work(form); } catch (err) { toast(err.message); } finally { b.disabled = false; }
  };
}
// Repeats while the page is on screen, and never overlaps itself.
export function every(root, ms, work) {
  const tick = async () => {
    if (!root.isConnected) return;
    try { await work(); } catch { /* the next try may succeed */ }
    setTimeout(tick, ms);
  };
  setTimeout(tick, ms);
}
const stars = (r) => (r.rating ? `<span class="c-stars" aria-label="${r.rating} / 5">★ ${r.rating}</span> <small>(${r.reviews})</small>` : `<small>${t("New", "नए")}</small>`);
const STATUS = { online: ["Online", "ऑनलाइन"], busy: ["In a chat", "चैट में"], offline: ["Offline", "ऑफ़लाइन"] };
export const face = (a, big = "") => `<span class="c-face ${big} ${a.status ? "is-" + a.status : ""}">${a.photo ? `<img src="${esc(a.photo)}" alt="" loading="lazy">` : esc(a.name[0])}</span>`;
const fiveStars = (a) => (a.rating ? `<span class="c-five" role="img" aria-label="${a.rating} / 5" style="--r:${(a.rating / 5) * 100}%">★★★★★</span>` : `<span class="c-new">${t("NEW", "नए")}</span>`);
const orders = (a) => (a.chats ? `<small>${t(a.chats === 1 ? "1 order" : `${a.chats} orders`, `${a.chats} ऑर्डर`)}</small>` : "");
const wait = (a) => (a.status === "offline" || !a.wait ? "" : `<small class="c-wait">${t(`Wait ~ ${a.wait}m`, `प्रतीक्षा ~ ${a.wait} मि`)}</small>`);
const cost = (a) => `${a.was > a.rate ? `<s>${rupees(a.was)}</s> ` : ""}<b>${rupees(a.rate)}</b>/${t("min", "मिनट")}`;
export const personCard = (a) => `<article class="k-card c-person" data-open="/astrologer?id=${a.id}"><div class="c-left">${face(a)}${fiveStars(a)}${orders(a)}${a.badge === "top" ? `<small class="c-top">${t("Top rated", "सर्वश्रेष्ठ")}</small>` : ""}</div><div class="c-mid"><h2><a href="/astrologer?id=${a.id}">${esc(a.name)}</a> ${verified()}</h2><p>${a.skills.map(esc).join(", ")}</p><p>${a.languages.map(esc).join(", ")}</p><p>${t(`Exp: ${a.years} years`, `अनुभव: ${a.years} वर्ष`)}</p><p class="c-rate">${cost(a)}</p></div><div class="c-side"><a class="c-chat ${a.status}" href="/astrologer?id=${a.id}#ask">${a.status === "offline" ? t("Offline", "ऑफ़लाइन") : t("Chat", "चैट")}</a>${wait(a)}</div></article>`;
// The whole card opens the profile; links inside keep working on their own.
export const wireCards = (box) => box.querySelectorAll("[data-open]").forEach((c) => (c.onclick = (ev) => { if (!ev.target.closest("a")) go(c.dataset.open); }));
const badge = (s) => `<span class="c-badge c-${s}">${t(...STATUS[s])}</span>`;
const queue = (a) => (a.waiting ? t(`${a.waiting} waiting`, `${a.waiting} प्रतीक्षा में`) : "");
const rate = (a) => `<b>${rupees(a.rate)}</b>/${t("min", "मिनट")}`;

export const REASONS = {
  customer_ended: ["Customer ended the chat", "ग्राहक ने चैट समाप्त की"], astrologer_ended: ["Astrologer ended the chat", "ज्योतिषी ने चैट समाप्त की"],
  customer_left: ["Customer’s connection dropped", "ग्राहक का संपर्क टूट गया"], astrologer_left: ["Astrologer’s connection dropped", "ज्योतिषी का संपर्क टूट गया"],
  balance: ["Time ran out", "समय समाप्त"], not_joined: ["Not joined in time", "समय पर नहीं जुड़े"], customer_cancelled: ["Cancelled", "रद्द किया"], astrologer_cancelled: ["Declined by astrologer", "ज्योतिषी ने स्वीकार नहीं किया"],
};

const VIEW = {
  "/consult": {
    title: () => [t("Chat with <span>Astrologer</span>", "ज्योतिषी से <span>चैट करें</span>"), ""],
    async show({ root }) {
      const m = await me();
      root.innerHTML = `${testNote(m)}${m.open_chat ? `<a class="k-card c-open" href="/chat?id=${m.open_chat}"><span><b>${t("Your chat is open", "आपकी चैट खुली है")}</b><small>${t("Tap to go back to it", "लौटने के लिए दबाएँ")}</small></span>${icon("arrow")}</a>` : ""}${m.user ? `<div class="c-balance"><span>${t("Available balance", "उपलब्ध राशि")} <b>${rupees(m.balance)}</b></span><a class="k-button" href="/wallet">${t("Recharge", "रिचार्ज")}</a></div>` : ""}<form class="k-card c-guide"><label for="need"><b>${t("Not sure whom to ask?", "किससे पूछें, पता नहीं?")}</b> ${t("Tell us in a few words.", "थोड़े शब्दों में बताएँ।")}</label><div><input id="need" maxlength="200" placeholder="${t("e.g. When will I get a new job?", "जैसे: नई नौकरी कब मिलेगी?")}"><button class="k-button k-primary" type="submit">${t("Suggest", "सुझाएँ")}</button></div><div data-fit aria-live="polite"></div></form><div class="c-tools" hidden><label class="c-find">${icon("search", 18)}<input type="search" placeholder="${t("Search name", "नाम खोजें")}" aria-label="${t("Search astrologers by name", "ज्योतिषी का नाम खोजें")}"></label><button type="button" class="c-pill" data-filter aria-expanded="false">${icon("filter", 18)}${t("Filter", "फ़िल्टर")}</button><div class="c-pills" role="group" aria-label="${t("Skill", "विद्या")}"></div></div><div class="k-card c-filters" hidden></div><div class="c-list" aria-live="polite"></div>`;
      const q = (x) => root.querySelector(x), list = q(".c-list"), bar = q(".c-tools"), filters = q(".c-filters");
      let rows = [], skill = "", name = "", tongue = "", only = false, sort = "";
      const SORT = { "": () => 0, low: (a, b) => a.rate - b.rate, high: (a, b) => b.rate - a.rate, exp: (a, b) => b.years - a.years, orders: (a, b) => b.chats - a.chats, rating: (a, b) => (b.rating || 0) - (a.rating || 0) };
      const guide = q(".c-guide");
      guide.onsubmit = (ev) => {
        ev.preventDefault();
        const words = guide.querySelector("input").value.trim(), box = guide.querySelector("[data-fit]"), topics = heard(words), found = suggest(rows, topics);
        if (WORRY.test(words)) { box.innerHTML = `<p class="k-alert">${t("Please talk to someone right now. In India, call Tele-MANAS on", "कृपया अभी किसी से बात करें। भारत में टेली-मानस को कॉल करें:")} <a href="tel:14416"><u>14416</u></a>${t(". It’s free, day or night.", "। निःशुल्क, दिन-रात।")}</p>`; return; }
        if (!words) return;
        box.innerHTML = found.length ? `<p>${t("These astrologers help with", "ये ज्योतिषी मदद करते हैं:")} <b>${topics.map((x) => t(...TOPIC[x]).toLowerCase()).join(", ")}</b></p><div class="c-list">${found.map((x) => personCard(x.a)).join("")}</div>` : `<p>${topics.length ? t("Nobody on our list covers that yet. Try anyone who is online.", "अभी कोई इस विषय पर नहीं है। जो ऑनलाइन हैं उनसे पूछें।") : t("Tell us a little more, such as job, marriage or house.", "थोड़ा और बताएँ, जैसे नौकरी, विवाह या मकान।")}</p>`;
        wireCards(box);
      };
      const paint = () => {
        const shown = rows.filter((a) => (!skill || a.skills.includes(skill)) && (!tongue || a.languages.includes(tongue)) && (!only || a.status === "online") && a.name.toLowerCase().includes(name)).sort(SORT[sort]);
        list.innerHTML = shown.length ? shown.map(personCard).join("") : card("", `<div class="c-center"><h2>${rows.length ? t("No astrologer matches", "कोई ज्योतिषी नहीं मिला") : t("Our first astrologers are joining", "हमारे पहले ज्योतिषी जुड़ रहे हैं")}</h2><p>${rows.length ? t("Try another name or clear a filter.", "दूसरा नाम लिखें या फ़िल्टर हटाएँ।") : t("We check every astrologer before listing them. Until then, your free kundli is ready.", "सूची में आने से पहले हम हर ज्योतिषी की जाँच करते हैं। तब तक आपकी निःशुल्क कुंडली तैयार है।")}</p>${rows.length ? "" : `<div class="k-actions c-mid-actions"><a class="k-button k-primary" href="/birth-details">${t("Get Free Kundli", "निःशुल्क कुंडली पाएँ")}</a><a class="k-button" href="/join">${t("Sign up as Astrologer", "ज्योतिषी बनें")}</a></div>`}</div>`);
        wireCards(list);
      };
      const load = async () => {
        rows = await api("/astrologers");
        guide.hidden = !rows.length;
        if (rows.length && bar.hidden) {
          bar.hidden = false;
          const all = (k) => [...new Set(rows.flatMap((a) => a[k]))].sort();
          const pills = q(".c-pills");
          pills.innerHTML = ["", ...all("skills")].map((x) => `<button type="button" class="c-pill" data-skill="${esc(x)}" aria-pressed="${x === ""}">${x ? esc(x) : t("All", "सभी")}</button>`).join("");
          pills.onclick = (ev) => { const b = ev.target.closest("[data-skill]"); if (!b) return; skill = b.dataset.skill; pills.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); paint(); };
          filters.innerHTML = `<label>${t("Sort by", "क्रम")}<select data-t><option value="">${t("Recommended", "सुझाए गए")}</option><option value="low">${t("Price: low to high", "दर: कम से अधिक")}</option><option value="high">${t("Price: high to low", "दर: अधिक से कम")}</option><option value="exp">${t("Experience", "अनुभव")}</option><option value="orders">${t("Orders", "ऑर्डर")}</option><option value="rating">${t("Rating", "रेटिंग")}</option></select></label><label>${t("Language", "भाषा")}<select data-l><option value="">${t("All", "सभी")}</option>${all("languages").map((x) => `<option>${esc(x)}</option>`).join("")}</select></label><label class="checkbox"><input type="checkbox" data-o> ${t("Online now", "अभी ऑनलाइन")}</label>`;
          q("[data-filter]").onclick = (ev) => { filters.hidden = !filters.hidden; ev.currentTarget.setAttribute("aria-expanded", String(!filters.hidden)); };
          q("[data-t]").onchange = (ev) => { sort = ev.target.value; paint(); };
          q("[data-l]").onchange = (ev) => { tongue = ev.target.value; paint(); };
          q("[data-o]").onchange = (ev) => { only = ev.target.checked; paint(); };
          q(".c-find input").oninput = (ev) => { name = ev.target.value.trim().toLowerCase(); paint(); };
        }
        paint();
      };
      await load();
      every(list, 15000, load);
    },
  },
  "/astrologer": {
    title: () => ["", ""],
    async show({ root, profiles, toast }) {
      const [a, m] = await Promise.all([api("/astrologers/" + encodeURIComponent(here().get("id"))), me()]);
      const need = a.rate * m.min_minutes, free = a.free_chat && (m.user ? m.free : m.free_minutes > 0);
      const why = a.status === "offline" ? t("Offline right now. Check back later.", "अभी ऑफ़लाइन हैं। बाद में देखें।") : m.open_chat ? t("Finish your open chat first.", "पहले अपनी खुली चैट समाप्त करें।") : m.user && !free && m.balance < need ? t(`To chat with ${esc(a.name)} you need a balance of ${m.min_minutes} minutes (${rupees(need)}).`, `${esc(a.name)} से चैट के लिए ${m.min_minutes} मिनट की राशि (${rupees(need)}) चाहिए।`) : "";
      root.innerHTML = `${testNote(m)}` + card("", `<div class="c-profile">${face(a, "big")}<div><h1>${esc(a.name)} ${verified()}</h1><p>${a.skills.map(esc).join(", ")}</p><p>${a.languages.map(esc).join(", ")}</p><p>${t(`Exp: ${a.years} years`, `अनुभव: ${a.years} वर्ष`)}</p><p class="c-rate">${cost(a)}</p>${a.offer_until ? `<p class="c-offer">${t("Offer until", "ऑफ़र")} ${esc(a.offer_until)}</p>` : ""}</div></div><ul class="c-facts"><li><b>${a.chats}</b>${t("Orders", "ऑर्डर")}</li><li><b>${a.rating ? "★ " + a.rating : t("New", "नए")}</b>${a.reviews ? t(`${a.reviews} ratings`, `${a.reviews} रेटिंग`) : t("Rating", "रेटिंग")}</li><li><b>${badge(a.status)}</b>${a.wait && a.status !== "offline" ? t(`Wait ~ ${a.wait}m`, `प्रतीक्षा ~ ${a.wait} मि`) : t("Status", "स्थिति")}</li></ul><h2>${t("About me", "मेरे बारे में")}</h2><p class="c-bio">${esc(a.bio)}</p>${a.topics.length ? `<h3>${t("Helps with", "इन विषयों में मदद")}</h3><p>${a.topics.map((x) => `<span class="c-badge">${t(...TOPIC[x])}</span>`).join(" ")}</p>` : ""}${a.method ? `<h3>${t("Method", "पद्धति")}</h3><p>${esc(a.method)}</p>` : ""}${a.avoid ? `<h3>${t("Doesn’t take", "नहीं लेते")}</h3><p>${esc(a.avoid)}</p>` : ""}${Object.values(a.hours).some((x) => x.length) ? `<h3>${t("Usual hours (India time)", "सामान्य समय (भारत)")}</h3><p>${[1, 2, 3, 4, 5, 6, 0].map((d, i) => (a.hours[i]?.length ? `${w.weekday(d).slice(0, w.getLang() === "en" ? 3 : 9)} ${a.hours[i].map((s) => s.join("–")).join(", ")}` : "")).filter(Boolean).join(" · ")}</p>` : ""}`) +
        (!m.user ? signIn(free ? t(`Your first ${m.free_minutes} minutes are free`, `आपके पहले ${m.free_minutes} मिनट निःशुल्क`) : t("Sign in to start a chat", "चैट के लिए साइन इन करें")) : why ? card("", `<div class="c-center"><p>${why}</p>${m.open_chat ? `<a class="k-button k-primary" href="/chat?id=${m.open_chat}">${t("Return to chat", "चैट पर लौटें")}</a>` : a.status === "offline" ? "" : `<a class="k-button k-primary" href="/wallet?next=${encodeURIComponent("/astrologer?id=" + a.id)}">${t("Recharge now", "अभी रिचार्ज करें")}</a>`}</div>`)
          : card(t("Chat Intake Form", "चैट फ़ॉर्म"), `<form class="k-form" id="ask"><div class="form-grid">${profiles.length ? `<label class="field full">${t("Use a saved profile", "सहेजी प्रोफ़ाइल चुनें")}<select data-p><option value="">${t("Enter new details", "नया विवरण भरें")}</option>${profiles.map((p) => `<option value="${esc(p.id)}">${esc(p.data.name)}</option>`).join("")}</select></label>` : ""}<label class="field full">${t("What would you like to ask?", "आप क्या पूछना चाहते हैं?")}<textarea name="topic" required maxlength="500" rows="3"></textarea></label>${momentFields()}${placeFields()}</div><p class="k-help">${free ? t(`Your first ${m.free_minutes} minutes are free. After that it’s ${rupees(a.rate)} a minute if you have money in your wallet; otherwise the chat ends.`, `पहले ${m.free_minutes} मिनट निःशुल्क। उसके बाद वॉलेट में पैसे हों तो ${rupees(a.rate)} प्रति मिनट, अन्यथा चैट समाप्त हो जाएगी।`) : t(`${rupees(a.rate)} a minute, charged as each minute begins.`, `${rupees(a.rate)} प्रति मिनट, हर मिनट शुरू होते ही कटेगा।`)} ${t("The astrologer sees your first name, question and birth details.", "ज्योतिषी को आपका पहला नाम, प्रश्न और जन्म विवरण दिखेगा।")}</p><button class="k-button k-primary" type="submit">${a.status === "busy" || a.waiting ? t("Join waitlist", "प्रतीक्षा सूची में जुड़ें") : t(`Start chat with ${esc(a.name)}`, `${esc(a.name)} से चैट शुरू करें`)}</button></form>`)) +
        card(t("Ratings and reviews", "रेटिंग और समीक्षाएँ"), a.latest.length ? a.latest.map((r) => `<div class="c-review"><p><b>${esc(r.name)}</b> <span class="c-stars">${"★".repeat(r.rating)}</span> <small>${when(r.ended)}</small></p>${r.review ? `<p>${esc(r.review)}</p>` : ""}</div>`).join("") : `<p>${t("No reviews yet. Only people who finished a chat here can leave one.", "अभी कोई समीक्षा नहीं। केवल यहाँ चैट पूरी करने वाले ही लिख सकते हैं।")}</p>`);
      const f = root.querySelector("form");
      if (location.hash === "#ask") (f || root.querySelector(".c-center"))?.scrollIntoView({ block: "start" });
      if (!f) return;
      bindPlaces(toast);
      const p = f.querySelector("[data-p]");
      if (p) p.onchange = () => { const d = profiles.find((x) => x.id === p.value)?.data; if (d) for (const k of ["place", "date", "time", "timezone", "latitude", "longitude"]) f.elements[k].value = d[k]; };
      submitting(f, async () => {
        const v = (k) => f.elements[k].value;
        const r = await api("/chats", { astrologer: a.id, topic: v("topic"), birth: { date: v("date"), time: v("time"), place: v("place"), timezone: v("timezone"), latitude: Number(v("latitude")), longitude: Number(v("longitude")) } });
        go("/chat?id=" + r.id);
      }, toast);
    },
  },
  "/chat": { title: () => ["", ""], show: chatRoom },
  "/my-chats": {
    title: () => [t("Order <span>History</span>", "ऑर्डर <span>इतिहास</span>"), ""],
    async show({ root, toast }) {
      const m = await me();
      if (!m.user) { root.innerHTML = signIn(t("Sign in to see your chats", "अपनी चैट देखने के लिए साइन इन करें")); return; }
      const [rows, mail] = await Promise.all([api("/chats"), api("/inbox")]);
      root.innerHTML = (mail.length ? card(t("Messages for you", "आपके लिए संदेश"), mail.map((x) => `<div class="c-row"><span><b>${esc(x.name)}</b><small>${esc(x.body)}</small><small>${when(x.created)}</small></span><span class="k-actions"><a class="k-button" href="/astrologer?id=${x.astrologer}">${t("Reply in a chat", "चैट में उत्तर दें")}</a><button type="button" class="k-button" data-mute="${x.astrologer}" data-to="${x.muted ? "" : 1}">${x.muted ? t("Turn on", "चालू करें") : t("Turn off", "बंद करें")}</button></span></div>`).join("")) : "") + card("", rows.length ? rows.map((c) => `<a class="c-row" href="/chat?id=${c.id}">${face(c.astrologer, "tiny")}<span><b>${esc(c.astrologer.name)}</b><small>${esc(c.topic)}</small></span><span>${when(c.created)}<small>${c.state === "ended" ? rupees(c.charged) : t(c.state === "missed" ? "Didn’t start" : "Open now", c.state === "missed" ? "शुरू नहीं हुई" : "अभी खुली")}</small></span></a>`).join("") : `<div class="c-center"><p>${t("Your chats will be kept here.", "आपकी चैट यहाँ रहेंगी।")}</p><a class="k-button k-primary" href="/consult">${t("Find an astrologer", "ज्योतिषी खोजें")}</a></div>`);
      root.querySelectorAll("[data-mute]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { await api("/inbox/mute", { astrologer: b.dataset.mute, muted: !!b.dataset.to }); go("/my-chats"); } catch (err) { toast(err.message); } }));
    },
  },
  "/wallet": {
    title: () => [t("Wallet", "वॉलेट"), ""],
    async show({ root, toast }) {
      const m = await me();
      if (!m.user) { root.innerHTML = signIn(t("Sign in to open your wallet", "वॉलेट के लिए साइन इन करें")); return; }
      const x = await api("/wallet"), live = x.mode === "live";
      const KIND = { topup: ["Recharge", "रिचार्ज"], test: ["Test credits", "परीक्षण क्रेडिट"], chat: ["Chat", "चैट"], refund: ["Refund", "वापसी"] };
      root.innerHTML = testNote(m) + `<div class="t-two">` + card(t("Available balance", "उपलब्ध राशि"), `<p class="t-score"><b>${rupees(x.balance)}</b></p>`) +
        card(live ? t("Recharge", "रिचार्ज") : t("Recharge (test)", "रिचार्ज (परीक्षण)"), `<div class="c-amounts">${(live ? [100, 200, 500, 1000, 2000] : [100, 200, 500]).map((a) => `<button type="button" class="k-button" data-a="${a * 100}">₹${a}</button>`).join("")}</div><p class="k-help">${live ? t("Paid securely through Razorpay (UPI, cards, netbanking).", "Razorpay से सुरक्षित भुगतान (UPI, कार्ड, नेटबैंकिंग)।") : t("These are for trying the site. They have no value.", "ये केवल आज़माने के लिए हैं, इनका कोई मूल्य नहीं।")}</p>`) + `</div>` +
        card(t("Wallet transactions", "वॉलेट लेनदेन"), x.lines.length ? x.lines.map((l) => `<div class="c-row"><span><b>${t(...KIND[l.kind])}</b><small>${when(l.created)}</small></span><span class="${l.amount > 0 ? "c-plus" : ""}">${l.amount > 0 ? "+" : "−"}${rupees(Math.abs(l.amount))}</span></div>`).join("") : `<p>${t("Nothing yet.", "अभी कुछ नहीं।")}</p>`);
      const next = here().get("next"), done = () => go(next && /^\/[a-z]/.test(next) ? next : "/wallet");
      root.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => {
        b.disabled = true;
        try {
          if (live) await payRazorpay(+b.dataset.a); else await api("/wallet/test", { amount: +b.dataset.a });
          done();
        } catch (err) { toast(err.message); } finally { b.disabled = false; }
      }));
    },
  },
  "/account": {
    title: () => [t("Your <span>Account</span>", "आपका <span>खाता</span>"), ""],
    async show({ root, toast }) {
      const m = await me(), next = here().get("next"), target = next && /^\/[a-z]/.test(next) ? next : "/consult";
      if (m.user) {
        const u = m.user;
        root.innerHTML = card(esc(u.name), `<p>${esc(u.email)}</p><div class="k-actions"><a class="k-button" href="/wallet">${t("Wallet", "वॉलेट")} ${rupees(m.balance)}</a><a class="k-button" href="/my-chats">${t("My chats", "मेरी चैट")}</a>${u.astrologer ? `<a class="k-button" href="/desk">${t("Astrologer desk", "ज्योतिषी डेस्क")}</a>` : ""}${u.areas.length ? '<a class="k-button" href="/admin">Office</a>' : ""}<a class="k-button" href="/help">${t("Help", "सहायता")}</a><button type="button" class="k-button" data-out>${t("Sign out", "साइन आउट")}</button></div>`) +
          card("", `<details><summary>${t("Delete my account", "मेरा खाता हटाएँ")}</summary><p>${t("This removes your birth details, messages and reviews for good.", "इससे आपका जन्म विवरण, संदेश और समीक्षाएँ हमेशा के लिए हट जाएँगी।")}</p><form class="k-form" data-del>${field("password", t("Password", "पासवर्ड"), "password", "", 'required autocomplete="current-password"')}<button class="k-button" type="submit">${t("Delete account", "खाता हटाएँ")}</button></form></details>`) +
          (u.admin ? "" : `<details class="c-owner"><summary>Site owner</summary><form class="k-form" data-claim>${field("code", "Owner code", "password", "", 'required autocomplete="off"')}<button class="k-button" type="submit">Open admin</button></form></details>`);
        root.querySelector("[data-out]").onclick = async () => { await api("/logout", {}); go("/consult"); };
        submitting(root.querySelector("[data-del]"), async (f) => { await api("/delete-account", { password: f.elements.password.value }); toast(t("Your account is deleted.", "आपका खाता हट गया।")); go("/"); }, toast);
        const c = root.querySelector("[data-claim]");
        if (c) submitting(c, async (f) => { await api("/admin/claim", { code: f.elements.code.value }); go("/admin"); }, toast);
        return;
      }
      root.innerHTML = testNote(m) + `<div class="t-two">` + card(t("Create an account", "खाता बनाएँ"), `<form class="k-form" data-up>${field("name", t("Name", "नाम"), "text", "", 'required maxlength="80" autocomplete="name"')}${field("email", t("Email", "ईमेल"), "email", "", 'required maxlength="160" autocomplete="email"')}${field("password", t("Password (8 or more characters)", "पासवर्ड (कम से कम 8 अक्षर)"), "password", "", 'required minlength="8" maxlength="200" autocomplete="new-password"')}<label class="checkbox"><input type="checkbox" name="adult" required> ${t("I’m 18 or older and have read", "मैं 18 वर्ष या अधिक का हूँ और पढ़ लिया है")} <a href="/how-it-works" target="_blank"><u>${t("how billing and refunds work", "बिलिंग और वापसी के नियम")}</u></a></label><button class="k-button k-primary" type="submit">${t("Create account", "खाता बनाएँ")}</button></form>`) +
        card(t("Sign in", "साइन इन"), `<form class="k-form" data-in>${field("email", t("Email", "ईमेल"), "email", "", 'required autocomplete="email"')}${field("password", t("Password", "पासवर्ड"), "password", "", 'required autocomplete="current-password"')}<button class="k-button k-primary" type="submit">${t("Sign in", "साइन इन")}</button></form>`) + `</div>`;
      submitting(root.querySelector("[data-up]"), async (f) => { await api("/signup", { name: f.elements.name.value, email: f.elements.email.value, password: f.elements.password.value, adult: f.elements.adult.checked }); go(target); }, toast);
      submitting(root.querySelector("[data-in]"), async (f) => { await api("/login", { email: f.elements.email.value, password: f.elements.password.value }); go(target); }, toast);
    },
  },
  "/help": {
    title: () => [t("Help", "सहायता"), t("Write to us. We aim to answer within a day.", "हमें लिखें। हम एक दिन में उत्तर देने का प्रयास करते हैं।")],
    async show({ root, toast, rerender }) {
      const m = await me();
      if (!m.user) { root.innerHTML = signIn(t("Sign in to write to us", "लिखने के लिए साइन इन करें")); return; }
      const rows = await api("/tickets"), KIND = { payment: t("Payment or refund", "भुगतान या वापसी"), chat: t("A chat", "चैट"), account: t("My account", "मेरा खाता"), astrologer: t("Working as an astrologer", "ज्योतिषी का काम"), other: t("Something else", "कुछ और") };
      root.innerHTML = card(t("New request", "नया अनुरोध"), `<form class="k-form" data-new><div class="form-grid"><label class="field">${t("About", "विषय")}<select name="kind">${Object.entries(KIND).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>${field("subject", t("In a few words", "संक्षेप में"), "text", "", 'required minlength="3" maxlength="120"')}<label class="field full">${t("What happened?", "क्या हुआ?")}<textarea name="body" rows="3" required minlength="5" maxlength="1500"></textarea></label></div><button class="k-button k-primary" type="submit">${t("Send", "भेजें")}</button></form>`) +
        rows.map((k) => card(`${esc(k.subject)} <span class="c-badge ${k.state === "answered" ? "c-online" : ""}">${{ open: t("Sent", "भेजा"), answered: t("Answered", "उत्तर आया"), closed: t("Closed", "बंद") }[k.state]}</span>`, k.lines.map((l) => `<div class="c-row"><span><b>${l.team ? t("Our team", "हमारी टीम") : t("You", "आप")}</b><small>${esc(l.body)}</small></span><span>${when(l.created)}</span></div>`).join("") + `<form class="k-form" data-more="${k.id}"><label class="field">${t("Add a message", "संदेश जोड़ें")}<textarea name="body" rows="2" required maxlength="1500"></textarea></label><button class="k-button" type="submit">${t("Send", "भेजें")}</button></form>`)).join("");
      const f = root.querySelector("[data-new]");
      submitting(f, async () => { await api("/tickets", { kind: f.elements.kind.value, subject: f.elements.subject.value, body: f.elements.body.value }); toast(t("Sent. The reply will appear here.", "भेज दिया। उत्तर यहाँ आएगा।")); await rerender(); }, toast);
      root.querySelectorAll("[data-more]").forEach((x) => submitting(x, async () => { await api("/tickets", { id: x.dataset.more, body: x.elements.body.value }); await rerender(); }, toast));
    },
  },
  "/how-it-works": {
    title: () => [t("Billing <span>& Refunds</span>", "बिलिंग <span>और वापसी</span>"), t("Billing, refunds and privacy in plain words.", "बिलिंग, वापसी और गोपनीयता, सरल शब्दों में।")],
    async show({ root }) {
      const m = await me();
      const part = (h, items) => card(h, `<ul class="c-rules">${items.map((i) => `<li>${i}</li>`).join("")}</ul>`);
      root.innerHTML = testNote(m) + part(t("Starting a chat", "चैट शुरू करना"), [
        t("Pick an astrologer, write your question and add birth details. If they’re busy, you wait in their queue. Waiting is free.", "ज्योतिषी चुनें, प्रश्न लिखें और जन्म विवरण भरें। वे व्यस्त हों तो कतार में रहें। प्रतीक्षा निःशुल्क है।"),
        t(`You need money for at least ${m.min_minutes} minutes to begin.`, `शुरू करने के लिए कम से कम ${m.min_minutes} मिनट की राशि चाहिए।`),
        ...(m.free_minutes ? [t(`The first ${m.free_minutes} minutes of your first chat are free.`, `आपकी पहली चैट के पहले ${m.free_minutes} मिनट निःशुल्क हैं।`)] : [])]) +
        part(t("Billing", "बिलिंग"), [
          t("The clock starts only when both of you are in the chat.", "समय तभी शुरू होता है जब दोनों चैट में हों।"),
          t("Each minute is charged as it begins. Time left is always on screen.", "हर मिनट शुरू होते ही कटता है। बचा समय स्क्रीन पर दिखता है।"),
          t("If either connection drops for over a minute, the chat ends and you aren’t charged past the point where it dropped.", "किसी का संपर्क एक मिनट से अधिक टूटे तो चैट समाप्त होती है और उसके बाद का पैसा नहीं कटता।"),
          t("If the astrologer never replies, you pay nothing.", "ज्योतिषी एक भी उत्तर न दें तो कुछ नहीं कटता।"),
          t("When your money runs out, the chat stops. You never owe more than your balance.", "पैसा समाप्त होते ही चैट रुक जाती है। शेष राशि से अधिक कभी नहीं कटता।")]) +
        part(t("Refunds", "वापसी"), [
          t("Ask within 3 days from the chat page, for example for slow or irrelevant replies or a language problem.", "3 दिन के भीतर चैट पेज से अनुरोध करें, जैसे देर से या असंगत उत्तर, या भाषा की समस्या।"),
          t("We read the reason and decide. Approved refunds go back to your wallet.", "हम कारण देखकर निर्णय लेते हैं। स्वीकृत राशि वॉलेट में लौटती है।"),
          t("A prediction not coming true isn’t a reason for a refund.", "भविष्यवाणी सच न होना वापसी का कारण नहीं है।")]) +
        part(t("Privacy and safety", "गोपनीयता और सुरक्षा"), [
          t("The astrologer sees your first name, question and birth details, not your email. Phone numbers and links are hidden in messages.", "ज्योतिषी को आपका पहला नाम, प्रश्न और जन्म विवरण दिखता है, ईमेल नहीं। संदेशों में फ़ोन नंबर और लिंक छिपा दिए जाते हैं।"),
          t("Chats are stored so you can reread them. Deleting your account removes them.", "चैट सहेजी जाती है ताकि आप फिर पढ़ सकें। खाता हटाने पर वह मिट जाती है।"),
          t("Our team may read a chat to settle a complaint or check quality. Each time is recorded.", "शिकायत या गुणवत्ता जाँच के लिए हमारी टीम चैट पढ़ सकती है। हर बार दर्ज होता है।"),
          t("Your astrologer can keep private notes about your chats and send you one message after each. You can turn messages off.", "ज्योतिषी आपकी चैट पर निजी नोट रख सकते हैं और हर चैट के बाद एक संदेश भेज सकते हैं। आप इसे बंद कर सकते हैं।"),
          t("Astrologers are independent. Their guidance is not medical, legal or financial advice.", "ज्योतिषी स्वतंत्र हैं। उनकी सलाह चिकित्सा, कानूनी या वित्तीय सलाह नहीं है।"),
          t("If you’re thinking of harming yourself, call Tele-MANAS on 14416 in India, free and day or night.", "यदि स्वयं को हानि पहुँचाने के विचार आएँ तो भारत में टेली-मानस 14416 पर कॉल करें, निःशुल्क, दिन-रात।")]);
    },
  },
};
export const CONSULT_VIEWS = VIEW;

function payRazorpay(amount) {
  return new Promise((ok, no) => {
    const begin = async () => {
      try {
        const o = await api("/wallet/order", { amount });
        new globalThis.Razorpay({ key: o.key, order_id: o.order, amount: o.amount, currency: "INR", name: "Flames of Shiva", description: "Wallet", prefill: { name: o.name, email: o.email }, theme: { color: "#80622f" },
          handler: (r) => api("/wallet/verify", r).then(ok, no), modal: { ondismiss: () => no(new Error(t("Payment cancelled. Nothing was added.", "भुगतान रद्द हुआ। कुछ नहीं जुड़ा।"))) } }).open();
      } catch (err) { no(err); }
    };
    if (globalThis.Razorpay) { begin(); return; }
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = begin;
    s.onerror = () => no(new Error(t("Couldn’t open the payment page. Try again.", "भुगतान पेज नहीं खुला। फिर कोशिश करें।")));
    document.head.append(s);
  });
}

const WORRY = /suicid|kill (?:myself|me)|end my life|want to die|self.?harm|आत्महत्या|मरना चाह|जान दे|marna chaht|suside|khudkushi/i;

async function chatRoom({ root, toast }) {
  const id = encodeURIComponent(here().get("id") || "");
  let last = 0, state = "", v, timer = 0;
  const lines = [];
  const load = async () => {
    v = await api(`/chats/${id}?after=${last}`);
    for (const m of v.messages) if (m.n > last) { lines.push(m); last = m.n; }
    if (v.state !== state) { state = v.state; frame(); }
    refresh();
  };
  const other = () => esc(v.me === "customer" ? v.astrologer.name : v.customer.name);
  const at = (x) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date(x * 1000));
  const bubble = (m) => `<div class="c-msg ${m.mine ? "mine" : ""}"><p>${esc(m.body)}</p><small>${at(m.at)}</small></div>`;
  const who = () => face(v.me === "customer" ? v.astrologer : v.customer, "tiny");
  function refresh() {
    const log = root.querySelector(".c-log");
    if (log) {
      const have = log.childElementCount;
      if (have < lines.length) { log.insertAdjacentHTML("beforeend", lines.slice(have).map(bubble).join("")); log.scrollTop = log.scrollHeight; }
    }
    if (state === "waiting") root.querySelector(".c-place").textContent = v.astrologer.status === "offline" ? t("The astrologer has gone offline. You can wait or cancel.", "ज्योतिषी ऑफ़लाइन हो गए हैं। प्रतीक्षा करें या रद्द करें।") : v.ahead ? t(`${v.ahead} ahead of you, about ${v.wait} min`, `आपसे आगे ${v.ahead}, लगभग ${v.wait} मिनट`) : t("You’re next", "अगली बारी आपकी है");
    timer = v.seconds_left === null ? 0 : Date.now() + v.seconds_left * 1000;
    clock();
  }
  const clock = () => {
    const c = root.querySelector(".c-clock");
    if (!c || !timer) return;
    const s = Math.max(0, Math.round((timer - Date.now()) / 1000)), low = s < 120;
    c.textContent = v.me === "customer" ? t(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} left`, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} शेष`) : t(`Earned ${rupees(v.earned)}`, `कमाई ${rupees(v.earned)}`);
    c.classList.toggle("low", low);
    const add = root.querySelector(".c-low");
    if (add) add.hidden = !(low && v.me === "customer");
  };
  function frame() {
    const b = v.birth || {};
    const birth = b.date ? `<details class="c-birth" ${v.me === "astrologer" && state !== "ended" ? "open" : ""}><summary>${v.me === "astrologer" ? t("Question and birth details", "प्रश्न और जन्म विवरण") : t("What you shared", "आपने जो बताया")}</summary><p>${esc(v.topic)}</p><p>${esc(b.date)} · ${esc(b.time)} · ${esc(b.place)}</p>${v.me === "astrologer" ? `<button type="button" class="k-button" data-kundli>${t("Open kundli", "कुंडली देखें")}</button><div class="c-kundli"></div>` : ""}</details>` : "";
    if (state === "waiting" || state === "accepted") {
      root.innerHTML = card("", `<div class="c-center">${face(v.astrologer, "big")}<div class="k-loading"><span></span>${t(`Waiting for ${other()}`, `${other()} की प्रतीक्षा`)}</div><h2 class="c-place">${state === "accepted" ? t("Connecting…", "जुड़ रहे हैं…") : ""}</h2><p>${t("Keep this page open. Waiting is free, and the clock starts only when you’re both here.", "यह पेज खुला रखें। प्रतीक्षा निःशुल्क है, समय दोनों के आने पर ही शुरू होगा।")}</p><button type="button" class="k-button" data-end>${t("Cancel request", "अनुरोध रद्द करें")}</button></div>`);
    } else if (state === "active") {
      root.innerHTML = `<section class="k-card c-room"><header>${who()}<div><h2>${other()}</h2><span class="c-clock" role="timer"></span></div><button type="button" class="k-button" data-end>${t("End", "समाप्त")}</button></header>${birth}<p class="k-alert c-low" hidden>${t("Under 2 minutes left.", "2 मिनट से कम शेष।")} <button type="button" class="k-button" data-add>${v.mode === "test" ? t("Add ₹100 test credits", "₹100 परीक्षण क्रेडिट जोड़ें") : t("Add ₹100", "₹100 जोड़ें")}</button></p><div class="c-help" hidden></div><div class="c-log" aria-live="polite"></div><form class="c-say"><input name="body" maxlength="2000" autocomplete="off" aria-label="${t("Message", "संदेश")}" placeholder="${t("Write a message", "संदेश लिखें")}"><button class="k-button k-primary" type="submit">${t("Send", "भेजें")}</button></form></section>`;
      root.querySelector("[data-add]").onclick = async (ev) => { ev.target.disabled = true; try { if (v.mode === "test") await api("/wallet/test", { amount: 10000 }); else await payRazorpay(10000); await load(); } catch (err) { toast(err.message); } ev.target.disabled = false; };
      const f = root.querySelector(".c-say");
      if (v.me === "astrologer") api("/desk/profile").then((d) => {
        const list = d.prefs.replies || [];
        if (!list.length || !f.isConnected) return;
        f.insertAdjacentHTML("beforebegin", `<div class="c-quick">${list.map((x, i) => `<button type="button" class="c-pill" data-i="${i}">${esc(x)}</button>`).join("")}</div>`);
        root.querySelectorAll(".c-quick button").forEach((b) => (b.onclick = () => { f.elements.body.value = list[b.dataset.i]; f.elements.body.focus(); }));
      }).catch(() => {});
      submitting(f, async () => {
        const body = f.elements.body.value.trim();
        if (!body) return;
        const r = await api(`/chats/${id}/message`, { body });
        f.elements.body.value = "";
        if (r.hidden) toast(t("Phone numbers, emails and links are hidden to protect you both.", "दोनों की सुरक्षा के लिए फ़ोन नंबर, ईमेल और लिंक छिपा दिए जाते हैं।"));
        if (WORRY.test(body)) {
          const h = root.querySelector(".c-help");
          h.hidden = false;
          h.innerHTML = `<p><b>${t("You matter more than any chart.", "आप किसी भी कुंडली से अधिक महत्वपूर्ण हैं।")}</b> ${t("If you’re thinking of harming yourself, please talk to someone now. In India, call Tele-MANAS on", "यदि स्वयं को हानि पहुँचाने के विचार आ रहे हैं, तो अभी किसी से बात करें। भारत में टेली-मानस को कॉल करें:")} <a href="tel:14416"><u>14416</u></a>${t(". It’s free, day or night. In an emergency call", "। यह निःशुल्क है, दिन-रात। आपात स्थिति में")} <a href="tel:112"><u>112</u></a>.</p>`;
        }
        await load();
        f.elements.body.focus();
      }, toast);
    } else {
      const ended = state === "ended", mine = v.me === "customer", minutes = v.started ? Math.max(1, Math.ceil((v.ended - v.started) / 60)) : 0;
      root.innerHTML = card(ended ? t(`Chat with ${other()}`, `${other()} के साथ चैट`) : t("This chat didn’t start", "यह चैट शुरू नहीं हुई"), `<p>${t(...(REASONS[v.reason] || ["", ""]))}${ended ? ` · ${t(`${minutes} min`, `${minutes} मिनट`)} · ${mine ? t(`Charged ${rupees(v.charged)}`, `कटे ${rupees(v.charged)}`) : t(`Earned ${rupees(v.earned)}`, `कमाई ${rupees(v.earned)}`)}${v.refunded ? " · " + t("Refunded", "राशि लौटाई गई") : ""}` : t(". Nothing was charged.", "। कुछ नहीं कटा।")}</p><div class="k-actions"><a class="k-button k-primary" href="${mine ? "/consult" : "/desk"}">${mine ? t("Astrologers", "ज्योतिषी") : t("Back to desk", "डेस्क पर लौटें")}</a></div>`) +
        (ended && mine && !v.rating ? card(t("How was it?", "अनुभव कैसा रहा?"), `<form class="k-form" data-rate><div class="c-stars-in" role="radiogroup" aria-label="${t("Rating", "रेटिंग")}">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" id="r${n}" value="${n}" required><label for="r${n}" title="${n}"><span class="k-sr-only">${n}</span>★</label>`).join("")}</div><label class="field">${t("Review (optional, shown publicly with your first name)", "समीक्षा (ऐच्छिक, आपके पहले नाम के साथ सबको दिखेगी)")}<textarea name="review" maxlength="600" rows="3"></textarea></label><button class="k-button k-primary" type="submit">${t("Send review", "समीक्षा भेजें")}</button></form>`) : "") +
        (lines.length ? card(t("Messages", "संदेश"), `<div class="c-log c-past">${lines.map(bubble).join("")}</div>`) : "") + (birth ? card("", birth) : "") +
        (ended && mine && v.charged ? card(t("Problem with this chat?", "चैट में समस्या?"), v.refund ? `<p>${{ open: t("Your refund request is being reviewed.", "आपका अनुरोध देखा जा रहा है।"), approved: t("Refund approved. It’s in your wallet.", "राशि आपके वॉलेट में लौटा दी गई।"), declined: t("This refund request was declined.", "यह अनुरोध स्वीकार नहीं हुआ।") }[v.refund]}</p>` : `<form class="k-form" data-refund><label class="field">${t("What went wrong?", "क्या समस्या हुई?")}<textarea name="reason" required minlength="5" maxlength="600" rows="2"></textarea></label><button class="k-button" type="submit">${t("Ask for a refund", "राशि वापसी माँगें")}</button></form>`) : "");
      const r = root.querySelector("[data-rate]"), q = root.querySelector("[data-refund]");
      const again = async () => { state = ""; await load(); };
      if (r) submitting(r, async () => { await api(`/chats/${id}/rate`, { rating: +r.elements.rating.value, review: r.elements.review.value }); toast(t("Thank you.", "धन्यवाद।")); await again(); }, toast);
      if (q) submitting(q, async () => { await api(`/chats/${id}/refund`, { reason: q.elements.reason.value }); await again(); }, toast);
    }
    const end = root.querySelector("[data-end]");
    if (end) end.onclick = async () => {
      if (state === "active" && !confirm(t("End this chat now?", "क्या चैट अभी समाप्त करें?"))) return;
      end.disabled = true;
      try { await api(`/chats/${id}/end`, {}); await load(); } catch (err) { toast(err.message); end.disabled = false; }
    };
    const k = root.querySelector("[data-kundli]");
    if (k) k.onclick = async () => {
      k.disabled = true;
      try {
        const { place, ...moment } = v.birth;
        void place;
        const c = await server("/chart", moment), D = c.D1, dash = Object.values(c.Dashas.Vimshottari.mahadashas).concat().find((p) => new Date(p.startDate) <= new Date() && new Date(p.endDate) > new Date());
        root.querySelector(".c-kundli").innerHTML = `<p>${t("Lagna", "लग्न")} ${esc(D.ascendant.sign)} · ${t("Moon", "चंद्र")} ${esc(D.planets.Moon.sign)}, ${esc(D.planets.Moon.nakshatra)} ${D.planets.Moon.pada}${dash ? ` · ${esc(dash.lord)} ${t("Mahadasha to", "महादशा,")} ${dash.endDate.slice(0, 10)}` : ""}</p><div class="t-two"><div>${chartSVG(D, "north", "D1")}<p class="k-chart-caption">D1</p></div><div>${chartSVG(c.D9, "north", "D9")}<p class="k-chart-caption">D9</p></div></div>`;
        k.remove();
      } catch (err) { toast(err.message); k.disabled = false; }
    };
  }
  const m = await me();
  if (!m.user) { root.innerHTML = signIn(t("Sign in to open this chat", "चैट खोलने के लिए साइन इन करें")); return; }
  await load();
  const hold = document.createElement("i");
  hold.hidden = true;
  root.after(hold);
  every(hold, 2500, async () => { if (state === "waiting" || state === "accepted" || state === "active") await load(); });
  every(hold, 1000, async () => clock());
}
