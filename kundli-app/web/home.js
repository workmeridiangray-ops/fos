// SPDX-License-Identifier: AGPL-3.0-only
import { server } from "/fields.js";
import { rashi, t } from "/words.js";
import { icon, TOOLS } from "/shell.js";
import { personCard, wireCards } from "/consult.js";

const TAROT = () => [["/tarot-daily", t("Card of the Day", "आज का कार्ड")], ["/tarot-yes-no", t("Yes or No", "हाँ या नहीं")], ["/tarot-love", t("Love", "प्रेम")], ["/tarot-career", t("Career", "करियर")], ["/tarot-three-card", t("Past, Present, Future", "भूत, वर्तमान, भविष्य")]];

export function homePage(root) {
  const T = TOOLS();
  root.innerHTML = `<section class="h-hero"><div><p class="h-online" data-online hidden></p>
    <h1>${t("Ask your question. <span>Read your stars.</span>", "अपना प्रश्न पूछें। <span>सितारों को समझें।</span>")}</h1>
    <ul class="h-points"><li>${icon("check", 16)}${t("Free detailed kundli with dasha", "निःशुल्क विस्तृत कुंडली")}</li><li>${icon("check", 16)}${t("Chat live and pay only for the minutes you use", "लाइव चैट, केवल उपयोग किए मिनट का भुगतान")}</li></ul>
    <div class="h-cta"><a class="k-button k-primary" href="/consult">${icon("chat", 20)}${t("Chat with Astrologer", "ज्योतिषी से चैट करें")}</a><a class="k-button" href="/birth-details">${t("Get Free Kundli", "निःशुल्क कुंडली पाएँ")}</a></div></div>
    <div class="h-art" aria-hidden="true"><img src="/assets/kundli-emblem.webp" alt=""></div></section>
  <section class="h-block"><div class="h-tiles">${[["/consult", "chat", t("Chat with Astrologer", "ज्योतिषी से चैट")], ...T.slice(0, 3)].map(([h, i, l]) => `<a href="${h}"><span class="s-tile">${icon(i)}</span><b>${l}</b></a>`).join("")}</div></section>
  <section class="h-block"><div class="h-head"><h2>${t("Today’s <span>Rashifal</span>", "आज का <span>राशिफल</span>")}</h2><a href="/rashifal">${t("All signs", "सभी राशियाँ")}</a></div><div class="h-signs">${[..."♈♉♊♋♌♍♎♏♐♑♒♓"].map((g, i) => `<a href="/rashifal?sign=${i}"><span class="d-glyph" aria-hidden="true">${g}\uFE0E</span><b>${rashi(i)}</b></a>`).join("")}</div></section>
  <section class="h-block" data-people hidden><div class="h-head"><h2>${t("Our <span>Astrologers</span>", "हमारे <span>ज्योतिषी</span>")}</h2><a href="/consult">${t("View all", "सभी देखें")}</a></div><div class="c-list"></div></section>
  <section class="h-block"><div class="h-head"><h2>${t("Free <span>Services</span>", "निःशुल्क <span>सेवाएँ</span>")}</h2></div><div class="h-services">${T.map(([h, i, l, s]) => `<a href="${h}"><span class="s-round">${icon(i, 26)}</span><b>${l}</b><small>${s}</small></a>`).join("")}</div></section>
  <section class="h-block"><div class="h-head"><h2>${t("Pick a <span>Tarot card</span>", "एक <span>टैरो कार्ड</span> चुनें")}</h2><a href="/tarot">${t("View all", "सभी देखें")}</a></div><div class="h-tarot">${TAROT().map(([h, l]) => `<a href="${h}"><span aria-hidden="true">${icon("tarot", 34)}</span><b>${l}</b></a>`).join("")}</div></section>
  <section class="h-block"><div class="h-head"><h2>${t("How a <span>chat</span> works", "<span>चैट</span> कैसे होती है")}</h2></div><ol class="h-steps"><li><b>${t("Choose an astrologer", "ज्योतिषी चुनें")}</b><p>${t("See their skills, languages, reviews and price per minute.", "विद्या, भाषा, समीक्षा और प्रति मिनट दर देखें।")}</p></li><li><b>${t("Fill the intake form", "फ़ॉर्म भरें")}</b><p>${t("Your question and birth details, so they can open your kundli.", "अपना प्रश्न और जन्म विवरण, ताकि वे कुंडली देख सकें।")}</p></li><li><b>${t("Chat and get answers", "चैट करें और उत्तर पाएँ")}</b><p>${t("The timer starts when you’re both in. End it whenever you like.", "दोनों के आने पर समय शुरू होता है। जब चाहें समाप्त करें।")}</p></li></ol></section>`;
  server("/m/astrologers").then((rows) => {
    if (!rows.length || !root.isConnected) return;
    const live = rows.filter((a) => a.status !== "offline").length, box = root.querySelector("[data-people]"), pill = root.querySelector("[data-online]");
    box.hidden = false;
    box.querySelector(".c-list").innerHTML = rows.slice(0, 6).map(personCard).join("");
    wireCards(box);
    if (live) { pill.hidden = false; pill.textContent = live === 1 ? t("1 astrologer online now", "1 ज्योतिषी अभी ऑनलाइन") : t(`${live} astrologers online now`, `${live} ज्योतिषी अभी ऑनलाइन`); }
  }).catch(() => {});
}
