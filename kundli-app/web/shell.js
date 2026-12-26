// SPDX-License-Identifier: AGPL-3.0-only
/* global document */
import { server } from "/fields.js";
import * as w from "/words.js";
const { t } = w;

const PATHS = {
  menu: "M4 7h16M4 12h16M4 17h16", close: "M6 6l12 12M18 6L6 18", search: "M20 20l-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0", filter: "M4 8h9M17 8h3M4 16h3M11 16h9M15 5.5v5M9 13.5v5",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", chat: "M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5", kundli: "M4 4h16v16H4zM4 4l16 16M20 4L4 20M12 4l8 8-8 8-8-8z", match: "M12 20C5 15.5 3 11.5 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5c0 3-2 7-9 11.5z",
  panchang: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2", dosha: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v5M12 16h.01", rashi: "M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10zM17 4v4M15 6h4", gochar: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 12c0-3 4-5 9-5s9 2 9 5-4 5-9 5-9-2-9-5z",
  festivals: "M12 3c2 3 3 4 3 6a3 3 0 0 1-6 0c0-2 1-3 3-6zM5 14h14c0 4-3 6-7 6s-7-2-7-6z", tarot: "M8 4h10v15H8zM8 7L5 8l2 12 6-1M13 9l1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2L10 11.3l2-.3z", numerology: "M9 4L7 20M17 4l-2 16M4 9h16M3.5 15h16", wallet: "M4 7h15v12H4zM4 7l11-3v3M15 13h4", user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-6 8-6s7 2 8 6", arrow: "M5 12h14M13 6l6 6-6 6",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5", lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3", check: "M5 12.5l4.5 4.5L19 7.5", desk: "M3 5h18v11H3zM8 20h8M12 16v4", history: "M4 5h16M4 10h16M4 15h10M4 20h7",
};
export const icon = (n, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`;
export const verified = () => `<svg class="s-tick" width="18" height="18" viewBox="0 0 24 24" role="img" aria-label="${t("Checked by us", "हमारे द्वारा जाँचे गए")}"><path fill="currentColor" d="M12 1.5l2.7 2.2 3.5-.2.9 3.4 3 1.8-1.3 3.3 1.3 3.3-3 1.8-.9 3.4-3.5-.2L12 22.5l-2.7-2.2-3.5.2-.9-3.4-3-1.8L3.2 12 1.9 8.7l3-1.8.9-3.4 3.5.2z"/><path d="M8 12.2l2.7 2.7L16 9.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const TOOLS = () => [
  ["/birth-details", "kundli", t("Free Kundli", "निःशुल्क कुंडली"), t("Charts, dasha and strengths", "चार्ट, दशा और बल")],
  ["/milan", "match", t("Kundli Matching", "कुंडली मिलान"), t("36 gunas and Manglik", "36 गुण और मांगलिक")],
  ["/rashifal", "star", t("Daily Rashifal", "आज का राशिफल"), t("Yesterday, today, tomorrow", "कल, आज और आने वाला कल")],
  ["/panchang", "panchang", t("Today’s Panchang", "आज का पंचांग"), t("Rahu Kaal, Choghadiya", "राहु काल, चौघड़िया")],
  ["/tarot", "tarot", t("Tarot Reading", "टैरो रीडिंग"), t("Love, career, yes or no", "प्रेम, करियर, हाँ या नहीं")],
  ["/choghadiya", "clock", t("Choghadiya & Hora", "चौघड़िया और होरा"), t("Good times today", "आज के शुभ समय")],
  ["/muhurat", "check", t("Shubh Muhurat", "शुभ मुहूर्त"), t("Wedding, home, vehicle", "विवाह, गृह प्रवेश, वाहन")],
  ["/dosha", "dosha", t("Dosha & Sade Sati", "दोष और साढ़े साती"), t("Manglik and Kaal Sarp", "मांगलिक और काल सर्प")],
  ["/rashi", "rashi", t("Rashi & Baby Names", "राशि और शिशु नाम"), t("Moon sign and letters", "चंद्र राशि और अक्षर")],
  ["/gochar", "gochar", t("Today’s Transit", "आज का गोचर"), t("Planets on your chart", "आपकी कुंडली पर ग्रह")],
  ["/festivals", "festivals", t("Festivals & Vrat", "त्योहार और व्रत"), t("Ekadashi and more", "एकादशी आदि")],
  ["/numerology", "numerology", t("Numerology", "अंक ज्योतिष"), t("Name and mobile number", "नाम और मोबाइल अंक")],
];
const TALK = ["/consult", "/astrologer", "/chat", "/my-chats", "/how-it-works", "/join"];
const MINE = ["/wallet", "/account", "/desk", "/admin", "/help", "/practice"];
const KUNDLI = ["/birth-details", "/kundli", "/kundli-saved", "/kundli-overview"];
const on = (href, path) => href === path || (href === "/consult" && TALK.includes(path)) || (href === "/tarot" && path.startsWith("/tarot")) || (href === "/birth-details" && KUNDLI.includes(path)) || (href === "/account" && MINE.includes(path));

export function shell(path, inner) {
  const a = (href, label, i = "") => `<a href="${href}" ${on(href, path) ? 'aria-current="page"' : ""}>${i ? icon(i) : ""}<span>${label}</span></a>`;
  const T = TOOLS();
  return `<div class="s-app ${path === "/" ? "s-home" : ""}">
  <header class="s-top"><button type="button" class="s-icon" data-menu aria-label="${t("Menu", "मेनू")}" aria-expanded="false">${icon("menu", 26)}</button><a class="s-logo" href="/"><img src="/assets/kundli-wordmark.webp" alt="Flames of Shiva"></a>
    <nav class="s-links" aria-label="${t("Main", "मुख्य")}">${a("/consult", t("Chat with Astrologer", "ज्योतिषी से चैट"))}${T.slice(0, 4).map(([h, , l]) => a(h, l)).join("")}</nav>
    <div class="s-right"><button type="button" class="s-lang" data-lang="${w.getLang() === "en" ? "hi" : "en"}" lang="${w.getLang() === "en" ? "hi" : "en"}">${w.getLang() === "en" ? "हिंदी" : "English"}</button><a class="s-me" href="/account" data-me aria-label="${t("Account", "खाता")}">${icon("user", 20)}</a></div></header>
  <div class="s-practice" data-practice role="group" aria-label="${t("Practice mode", "अभ्यास मोड")}" hidden></div>
  <div class="s-veil" data-close hidden></div>
  <aside class="s-drawer" data-drawer aria-label="${t("All services", "सभी सेवाएँ")}" inert><div class="s-drawer-top"><img src="/assets/kundli-wordmark.webp" alt=""><button type="button" class="s-icon" data-close aria-label="${t("Close menu", "मेनू बंद करें")}">${icon("close")}</button></div>
    <h2>${t("Consult", "परामर्श")}</h2>${a("/consult", t("Chat with Astrologer", "ज्योतिषी से चैट"), "chat")}${a("/my-chats", t("Order History", "ऑर्डर इतिहास"), "history")}${a("/wallet", t("Wallet", "वॉलेट"), "wallet")}
    <h2>${t("Free services", "निःशुल्क सेवाएँ")}</h2>${T.map(([h, i, l]) => a(h, l, i)).join("")}${a("/kundli-saved", t("Saved Kundlis", "सहेजी कुंडलियाँ"), "history")}
    <h2>${t("More", "और")}</h2>${a("/how-it-works", t("Billing & Refunds", "बिलिंग और वापसी"), "shield")}${a("/help", t("Help", "सहायता"), "chat")}${a("/join", t("Sign up as Astrologer", "ज्योतिषी बनें"), "desk")}</aside>
  <div class="s-body">${inner}</div>
  <footer class="s-foot"><ul><li>${icon("lock")}${t("Private and confidential", "निजी और गोपनीय")}</li><li>${icon("shield")}${t("Astrologers checked by us", "जाँचे हुए ज्योतिषी")}</li><li>${icon("clock")}${t("Pay by the minute", "प्रति मिनट भुगतान")}</li></ul><p><a href="/how-it-works">${t("Billing & Refunds", "बिलिंग और वापसी")}</a><a href="/join">${t("Sign up as Astrologer", "ज्योतिषी बनें")}</a><a href="/practice">${t("Try practice mode", "अभ्यास मोड")}</a><a href="/source.html" target="_blank" rel="noopener">${t("Source and credits", "सोर्स और श्रेय")}</a></p></footer>
  <div class="s-float" data-float hidden></div>
  <nav class="s-tabs" aria-label="${t("Quick links", "मुख्य लिंक")}">${a("/", t("Home", "होम"), "home")}${a("/consult", t("Chat", "चैट"), "chat")}${a("/birth-details", t("Kundli", "कुंडली"), "kundli")}${a("/tarot", t("Tarot", "टैरो"), "tarot")}${a("/account", t("Account", "खाता"), "user")}</nav></div>`;
}

let hidden = false;
export function wireShell(main, path, rerender, practiceBar) {
  const drawer = main.querySelector("[data-drawer]"), veil = main.querySelector(".s-veil"), menu = main.querySelector("[data-menu]");
  const set = (open) => {
    drawer.classList.toggle("open", open); drawer.inert = !open; veil.hidden = !open; menu.setAttribute("aria-expanded", String(open));
    if (open) drawer.querySelector("[data-close]").focus(); else if (drawer.contains(document.activeElement)) menu.focus();
  };
  menu.onclick = () => set(true);
  main.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => set(false)));
  main.querySelector(".s-app").onkeydown = (ev) => { if (ev.key === "Escape" && drawer.classList.contains("open")) set(false); };
  const lang = main.querySelector("[data-lang]");
  lang.onclick = () => { w.setLang(lang.dataset.lang); rerender(); };
  server("/m/me").then((m) => {
    const me = main.querySelector("[data-me]"), float = main.querySelector("[data-float]");
    if (!me) return;
    if (m.practice) practiceBar(main.querySelector("[data-practice]"), m.practice);
    if (m.user) { me.href = "/wallet"; me.classList.add("has"); me.innerHTML = `${icon("wallet", 18)}<span>₹${Math.floor(m.balance / 100)}</span>`; me.setAttribute("aria-label", t("Wallet", "वॉलेट") + ` ₹${Math.floor(m.balance / 100)}`); }
    // Offered only when someone is really there to answer.
    if (!hidden && m.online && m.free_minutes && (!m.user || m.free) && ["/", "/kundli-overview"].includes(path)) {
      float.hidden = false;
      float.innerHTML = `<button type="button" aria-label="${t("Hide", "छिपाएँ")}">${icon("close", 14)}</button><span class="s-tile">${icon("chat")}</span><p><b>${t("First chat is free", "पहली चैट निःशुल्क")}</b><small>${t(`${m.free_minutes} minutes, no recharge`, `${m.free_minutes} मिनट, रिचार्ज की ज़रूरत नहीं`)}</small></p><a class="k-button k-primary" href="/consult">${t("Chat now", "चैट करें")}</a>`;
      float.querySelector("button").onclick = () => { hidden = true; float.hidden = true; };
    }
  }).catch(() => {});
}
