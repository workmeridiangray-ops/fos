// SPDX-License-Identifier: AGPL-3.0-only
/* global location */
import { escape as esc } from "/kundli-model.js";
import { server, field, today, placeFields, bindPlaces } from "/fields.js";
import * as w from "/words.js";
import { icon } from "/shell.js";
const { t } = w;

const DELHI = { place: "Delhi, India", latitude: 28.65195, longitude: 77.23149, timezone: "Asia/Kolkata" };
const spot = () => { try { return JSON.parse(localStorage.getItem("fos-city")) || DELHI; } catch { return DELHI; } };
const keep = (key, v) => { try { localStorage.setItem(key, v); } catch { /* storage blocked */ } };
const kept = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const day = (s, extra) => new Intl.DateTimeFormat(t("en-IN", "hi-IN-u-nu-latn"), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC", ...extra }).format(new Date(s.slice(0, 10) + "T12:00:00Z"));
const clock = (s, base) => { const h = +s.slice(11, 13); return `${h % 12 || 12}:${s.slice(14, 16)} ${h < 12 ? "AM" : "PM"}${base && s.slice(0, 10) !== base ? t(" next day", " अगले दिन") : ""}`; };
const card = (title, inner, cls = "") => `<section class="k-card ${cls}">${title ? `<h2>${title}</h2>` : ""}${inner}</section>`;
const ask = () => `<section class="k-card d-ask"><span class="s-tile">${icon("chat")}</span><p><b>${t("Want an answer about your own chart?", "अपनी कुंडली पर उत्तर चाहिए?")}</b><small>${t("Tell us your question and we’ll suggest an astrologer.", "अपना प्रश्न बताएँ, हम ज्योतिषी सुझाएँगे।")}</small></p><a class="k-button k-primary" href="/consult">${t("Ask", "पूछें")}</a></section>`;
const GLYPH = "♈♉♊♋♌♍♎♏♐♑♒♓";
const glyph = (i) => `<span class="d-glyph" aria-hidden="true">${GLYPH[i]}\uFE0E</span>`;

// What the Moon's house from your sign is traditionally about.
const MOON = [
  ["The day turns towards you. People notice how you carry yourself, so begin with the thing that matters most to you.", "दिन आपके पक्ष में है। लोग आपके व्यवहार पर ध्यान देंगे, इसलिए सबसे ज़रूरी काम से शुरुआत करें।"],
  ["Money and family words need care. Check a bill twice, and speak softly at home.", "धन और घर की बातों में सावधानी रखें। बिल दोबारा जाँचें और घर में मधुर बोलें।"],
  ["Courage comes easily. A call, a message or a short trip you have put off can go well.", "साहस बढ़ा रहेगा। टाला हुआ फ़ोन, संदेश या छोटी यात्रा अच्छी रह सकती है।"],
  ["Home may ask for more of you than usual. Rest a little, and leave heavy decisions for another day.", "घर को आपकी अधिक ज़रूरत होगी। थोड़ा आराम करें और बड़े निर्णय टाल दें।"],
  ["Your mind may run in many directions. Pick one idea and finish it. Children or students may need your ear.", "मन कई दिशाओं में जा सकता है। एक विचार चुनें और पूरा करें। बच्चों की बात सुनें।"],
  ["You can get ahead of a rival or a pending task. Clear what has been waiting.", "रुके काम या प्रतिस्पर्धा में आप आगे निकल सकते हैं। लंबित काम निपटाएँ।"],
  ["Good for meeting people halfway. A partner or a customer is easier to talk to.", "मिलकर चलने का दिन है। जीवनसाथी या ग्राहक से बात सरल रहेगी।"],
  ["Go slowly. This is Chandrashtama, a time many people keep free of new starts. Finish old work and avoid arguments.", "धीरे चलें। यह चंद्राष्टम है, जिसमें लोग नई शुरुआत से बचते हैं। पुराने काम पूरे करें और विवाद टालें।"],
  ["Plans may shift at the last minute. Ask an elder or a teacher before you commit.", "योजना अंतिम समय में बदल सकती है। निर्णय से पहले बड़ों या गुरु से पूछें।"],
  ["Work moves. Something you finish today is likely to be seen by the right person.", "काम आगे बढ़ेगा। आज पूरा किया काम सही व्यक्ति की नज़र में आ सकता है।"],
  ["A helpful day for gains and friends. Ask for what you are owed.", "लाभ और मित्रों का दिन। अपना बकाया माँगने में संकोच न करें।"],
  ["Spending and tiredness can creep in. Keep the evening light and sleep early.", "खर्च और थकान बढ़ सकती है। शाम हल्की रखें और जल्दी सोएँ।"],
];
const PLANET = {
  Sun: ["your standing at work", "काम में आपकी प्रतिष्ठा"], Mars: ["your drive and temper", "आपका उत्साह और क्रोध"], Mercury: ["talks, papers and trade", "बातचीत, कागज़ और व्यापार"],
  Jupiter: ["advice, learning and savings", "सलाह, शिक्षा और बचत"], Venus: ["affection and comfort", "प्रेम और सुख"], Saturn: ["patience and long work", "धैर्य और लंबे काम"],
};
const AREA = { love: ["Love", "प्रेम"], work: ["Work", "काम"], money: ["Money", "धन"], energy: ["Energy", "ऊर्जा"] };
const th = (n) => t(`${n}${["th", "st", "nd", "rd"][n > 3 ? 0 : n]}`, `${n}वें`);
const shift = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };

function signText(x) {
  const [en, hi] = PLANET[x.planet];
  return t(...MOON[x.moon_house - 1]) + " " + (x.good
    ? t(`${w.planet(x.planet)} is in a helpful place, the ${th(x.house)} from your sign, which supports ${en}.`, `${w.planet(x.planet)} आपकी राशि से ${th(x.house)} स्थान पर शुभ है, जिससे ${hi} को बल मिलता है।`)
    : t(`${w.planet(x.planet)} is in the ${th(x.house)} from your sign, so give extra care to ${en}.`, `${w.planet(x.planet)} आपकी राशि से ${th(x.house)} स्थान पर है, इसलिए ${hi} पर ध्यान दें।`));
}

const PURPOSE = {
  marriage: ["Marriage (Vivah)", "विवाह"], home: ["New home (Griha Pravesh)", "गृह प्रवेश"], vehicle: ["Buying a vehicle", "वाहन खरीद"], business: ["Starting a business", "व्यापार आरंभ"],
  naming: ["Naming a baby (Namkaran)", "नामकरण"], property: ["Buying property", "संपत्ति खरीद"], travel: ["Travel", "यात्रा"],
};
// Planetary hours: the first hour of the day belongs to the weekday's planet.
const RING = ["Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter", "Mars"], DAY_LORD = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];

export const DAILY_VIEWS = {
  "/rashifal": {
    title: () => [t("Daily <span>Rashifal</span>", "आज का <span>राशिफल</span>"), ""],
    async show({ root }) {
      const picked = new URLSearchParams(location.search).get("sign");
      let when = 0, sign = /^(\d|1[01])$/.test(picked || "") ? +picked : +(kept("fos-sign") ?? -1);
      root.innerHTML = `<div class="k-segment d-days" role="group" aria-label="${t("Day", "दिन")}">${[[-1, t("Yesterday", "कल (बीता)")], [0, t("Today", "आज")], [1, t("Tomorrow", "कल")]].map(([n, l]) => `<button type="button" data-d="${n}" aria-pressed="${n === 0}">${l}</button>`).join("")}</div><div class="d-signs" role="group" aria-label="${t("Your Moon sign", "आपकी चंद्र राशि")}">${GLYPH.split("").map((_, i) => `<button type="button" data-s="${i}" aria-pressed="${i === sign}">${glyph(i)}<b>${w.rashi(i)}</b><small>${t(w.sign(i), "")}</small></button>`).join("")}</div><div data-out aria-live="polite"></div>${card("", `<p>${t("Not sure of your rashi? It comes from the Moon at your birth, not your birthday month.", "अपनी राशि नहीं पता? यह जन्म के समय के चंद्र से बनती है, जन्म के महीने से नहीं।")} <a href="/rashi"><u>${t("Find my rashi", "मेरी राशि जानें")}</u></a></p>`)}${ask()}<p class="k-help">${t("Each reading follows a fixed rule: where today’s planets fall, counted from your Moon sign. It is general guidance, the same for everyone with that sign.", "हर फल एक निश्चित नियम से बनता है: आज के ग्रह आपकी चंद्र राशि से किस स्थान पर हैं। यह सामान्य मार्गदर्शन है।")}</p>`;
      const out = root.querySelector("[data-out]");
      const load = async () => {
        if (sign < 0) { out.innerHTML = `<p class="d-pick">${t("Choose your Moon sign above.", "ऊपर अपनी चंद्र राशि चुनें।")}</p>`; return; }
        const r = await server("/rashifal?day=" + shift(when)), x = r.signs[sign];
        out.innerHTML = card(`${w.rashi(sign)} <small>${day(r.date)}</small>`, `<p class="d-read">${signText(x)}</p><div class="d-areas">${Object.entries(x.areas).map(([k, n]) => `<div><span>${t(...AREA[k])}</span><span class="d-dots" role="img" aria-label="${n} / 5">${"<i class='on'></i>".repeat(n)}${"<i></i>".repeat(5 - n)}</span></div>`).join("")}</div><p class="k-help">${t(`Moon in ${w.rashi(r.moon_sign)}, ${w.nakshatra(r.nakshatra)} nakshatra, at noon in India.`, `भारत में दोपहर को चंद्र ${w.rashi(r.moon_sign)} में, ${w.nakshatra(r.nakshatra)} नक्षत्र।`)}</p>`);
      };
      root.querySelectorAll("[data-d]").forEach((b) => (b.onclick = async () => { when = +b.dataset.d; root.querySelectorAll("[data-d]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); await load(); }));
      root.querySelectorAll("[data-s]").forEach((b) => (b.onclick = async () => { sign = +b.dataset.s; keep("fos-sign", sign); root.querySelectorAll("[data-s]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); await load(); }));
      await load();
    },
  },
  "/muhurat": {
    title: () => [t("Shubh <span>Muhurat</span>", "शुभ <span>मुहूर्त</span>"), t("Dates and times for your own town.", "आपके शहर के लिए तिथि और समय।")],
    show({ root, toast }) {
      root.innerHTML = card("", `<form class="k-form"><div class="form-grid"><label class="field d-for">${t("For", "किसलिए")}<select name="purpose">${Object.entries(PURPOSE).map(([k, v]) => `<option value="${k}">${t(...v)}</option>`).join("")}</select></label>${field("date", t("Starting from", "इस तारीख से"), "date", today(), "required")}${placeFields("", spot(), t("Town", "शहर"))}</div><button class="k-button k-primary" type="submit">${t("Find dates", "तिथियाँ खोजें")}</button></form>`) + `<div class="t-result" aria-live="polite"></div>`;
      bindPlaces(toast);
      const f = root.querySelector("form"), out = root.querySelector(".t-result"), b = f.querySelector("[type=submit]");
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        b.disabled = true;
        const v = (k) => f.elements[k].value;
        out.innerHTML = `<div class="k-loading"><span></span>${t("Checking 62 days…", "62 दिन जाँच रहे हैं…")}</div>`;
        try {
          const rows = await server("/muhurat", { purpose: v("purpose"), date: v("date"), timezone: v("timezone"), latitude: Number(v("latitude")), longitude: Number(v("longitude")) });
          keep("fos-city", JSON.stringify({ place: v("place"), timezone: v("timezone"), latitude: v("latitude"), longitude: v("longitude") }));
          out.innerHTML = card(`${t(...PURPOSE[v("purpose")])} · ${esc(v("place"))}`, rows.length ? rows.map((r) => `<div class="c-row d-date"><span class="d-cal"><b>${+r.date.slice(8)}</b>${day(r.date, { day: undefined, year: undefined, month: "short" })}</span><span><b>${w.weekday(r.weekday)}</b><small>${w.nakshatra(r.nakshatra)} · ${w.tithi(r.tithi)}</small></span><span>${r.times.map(([a, c]) => `${clock(a, r.date)} – ${clock(c, r.date)}`).join("<br>")}</span></div>`).join("")
            : `<p>${t("No date passes every rule in these 62 days. This is normal in Chaturmas, Kharmas, or when Jupiter or Venus can’t be seen. Try a later month.", "इन 62 दिनों में कोई तिथि सभी नियमों पर खरी नहीं उतरी। चातुर्मास, खरमास या गुरु-शुक्र अस्त में ऐसा सामान्य है। आगे का महीना देखें।")}</p>`) +
            `<p class="k-help">${t("Checked: nakshatra, tithi, yoga, Bhadra and the seasons usually avoided. Not checked: the lagna of the hour or your own charts. Families and regions follow different rules, so confirm a wedding or griha pravesh date with your pandit before booking.", "जाँचा गया: नक्षत्र, तिथि, योग, भद्रा और वर्जित काल। नहीं जाँचा: मुहूर्त का लग्न और आपकी कुंडली। परंपराएँ अलग होती हैं, इसलिए विवाह या गृह प्रवेश की तिथि अपने पंडित से पक्की करें।")}</p>` + ask();
        } catch (err) { out.innerHTML = `<p class="k-error" role="alert">${esc(err.message)}</p>`; }
        b.disabled = false;
      };
    },
  },
  "/choghadiya": {
    title: () => [t("Good times <span>today</span>", "आज के <span>शुभ समय</span>"), t("Rahu Kaal, Choghadiya and Hora.", "राहु काल, चौघड़िया और होरा।")],
    show({ root, toast }) {
      root.innerHTML = card("", `<form class="k-form"><div class="form-grid">${field("date", t("Date", "तारीख"), "date", today(), "required")}${placeFields("", spot(), t("Town", "शहर"))}</div><button class="k-button k-primary" type="submit">${t("Show times", "समय देखें")}</button></form>`) + `<div class="t-result" aria-live="polite"></div>`;
      bindPlaces(toast);
      const f = root.querySelector("form"), out = root.querySelector(".t-result");
      const load = async () => {
        const v = (k) => f.elements[k].value;
        try {
          const r = await server("/panchang", { date: v("date"), timezone: v("timezone"), latitude: Number(v("latitude")), longitude: Number(v("longitude")) });
          keep("fos-city", JSON.stringify({ place: v("place"), timezone: v("timezone"), latitude: v("latitude"), longitude: v("longitude") }));
          const local = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone: /^UTC/.test(v("timezone")) ? undefined : v("timezone") }).format(new Date()).replace(" ", "T");
          const live = (a, b) => (a <= local && local < b ? "now" : ""), span = (a, b) => `${clock(a, r.date)} – ${clock(b, r.date)}`;
          const cho = (rows) => rows.map((c) => { const [good, en, hi, e2, h2] = w.CHOGHADIYA[c.name]; return `<li class="${good ? "good" : "bad"} ${live(c.from, c.to)}"><b>${t(en, hi)}</b><small>${t(e2, h2)}</small><span>${span(c.from, c.to)}</span></li>`; }).join("");
          const ms = (s) => Date.parse(s + "Z"), iso = (n) => new Date(n).toISOString().slice(0, 16), start = RING.indexOf(DAY_LORD[r.weekday]);
          const hora = Array.from({ length: 24 }, (_, i) => { const night = i > 11, a = ms(night ? r.sunset : r.sunrise), len = (ms(night ? r.next_sunrise : r.sunset) - a) / 12, k = i % 12; return [RING[(start + i) % 7], iso(a + k * len), iso(a + (k + 1) * len)]; });
          out.innerHTML = `<div class="d-trio">${[[t("Rahu Kaal", "राहु काल"), r.rahu, "bad"], [t("Yamaganda", "यमगंड"), r.yamaganda, "bad"], [t("Abhijit", "अभिजीत"), r.abhijit, "good"]].map(([l, x, c]) => `<div class="k-card ${c}"><small>${c === "bad" ? t("Avoid", "टालें") : t("Good", "शुभ")}</small><b>${l}</b><span>${span(...x)}</span></div>`).join("")}</div><div class="t-two">${card(t("Day Choghadiya", "दिन का चौघड़िया"), `<ul class="d-slots">${cho(r.day_choghadiya)}</ul>`)}${card(t("Night Choghadiya", "रात का चौघड़िया"), `<ul class="d-slots">${cho(r.night_choghadiya)}</ul>`)}</div>${card(t("Hora", "होरा"), `<ul class="d-slots d-hora">${hora.map(([p, a, b]) => `<li class="${live(a, b)}"><b>${w.planet(p)}</b><span>${span(a, b)}</span></li>`).join("")}</ul>`)}<p class="k-help">${t(`Sunrise ${clock(r.sunrise)}, sunset ${clock(r.sunset)}. Every time here is measured from them.`, `सूर्योदय ${clock(r.sunrise)}, सूर्यास्त ${clock(r.sunset)}। सभी समय इन्हीं से निकाले गए हैं।`)}</p>`;
        } catch (err) { out.innerHTML = `<p class="k-error" role="alert">${esc(err.message)}</p>`; }
      };
      f.onsubmit = (ev) => { ev.preventDefault(); load(); };
      load();
    },
  },
};
