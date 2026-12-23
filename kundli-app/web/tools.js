// SPDX-License-Identifier: AGPL-3.0-only
/* global document */
import { escape as esc } from "/kundli-model.js";
import { server, field, today, placeFields, momentFields, bindPlaces } from "/fields.js";
import * as w from "/words.js";
import { TAROT_VIEWS } from "/tarot.js";
import { CONSULT_VIEWS } from "/consult.js";
import { DESK_VIEWS } from "/desk.js";
const { t } = w;

const DELHI = { place: "Delhi, India", latitude: 28.65195, longitude: 77.23149, timezone: "Asia/Kolkata" };
let spot = DELHI, me = {}, pair = {};
try { spot = JSON.parse(localStorage.getItem("fos-city")) || DELHI; } catch { /* storage blocked */ }
const keepSpot = (s) => { spot = s; try { localStorage.setItem("fos-city", JSON.stringify(s)); } catch { /* storage blocked */ } };

const LIST = () => [
  ["/birth-details", t("Full Kundli", "पूरी कुंडली"), t("All 16 charts, dashas and strengths.", "सभी 16 चार्ट, दशा और बल।")],
  ["/consult", t("Talk to an Astrologer", "ज्योतिषी से बात"), t("Chat live and pay by the minute.", "लाइव चैट करें, प्रति मिनट भुगतान।")],
  ["/milan", t("Kundli Milan", "कुंडली मिलान"), t("36 gunas and Manglik check for marriage.", "विवाह के लिए 36 गुण और मांगलिक जाँच।")],
  ["/panchang", t("Panchang", "पंचांग"), t("Tithi, Rahu Kaal and Choghadiya for your town.", "आपके शहर की तिथि, राहु काल और चौघड़िया।")],
  ["/dosha", t("Dosha & Sade Sati", "दोष और साढ़े साती"), t("Manglik, Kaal Sarp and every Sade Sati date.", "मांगलिक, काल सर्प और साढ़े साती की तिथियाँ।")],
  ["/rashi", t("Rashi & Name Letters", "राशि और नाम अक्षर"), t("Moon sign, birth star and baby name letters.", "चंद्र राशि, नक्षत्र और शिशु नाम के अक्षर।")],
  ["/gochar", t("Today’s Transits", "आज का गोचर"), t("Where the planets are now on your chart.", "आपकी कुंडली पर ग्रहों की आज की स्थिति।")],
  ["/festivals", t("Festivals & Vrat", "त्योहार और व्रत"), t("Ekadashi, Purnima and festival dates.", "एकादशी, पूर्णिमा और त्योहारों की तिथियाँ।")],
  ["/tarot", t("Tarot", "टैरो"), t("Daily card, yes or no, love, career and more.", "आज का कार्ड, हाँ या नहीं, प्रेम, करियर और अन्य।")],
  ["/numerology", t("Numerology", "अंक ज्योतिष"), t("Mulank, Bhagyank, name and mobile number.", "मूलांक, भाग्यांक, नाम और मोबाइल अंक।")],
];
export const isTool = (path) => path === "/" || Object.hasOwn(VIEWS, path);

const day = (s, extra = {}) => new Intl.DateTimeFormat(t("en-IN", "hi-IN-u-nu-latn"), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC", ...extra }).format(new Date(s.slice(0, 10) + "T12:00:00Z"));
const clock = (s, base) => {
  if (!s) return "—";
  const h = +s.slice(11, 13), m = s.slice(14, 16);
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}${base && s.slice(0, 10) !== base ? `, ${day(s, { year: undefined })}` : ""}`;
};
const span = (r, base) => `${clock(r[0], base)} – ${clock(r[1], base)}`;
const take = (f, p = "") => Object.fromEntries(["place", "date", "time", "timezone", "latitude", "longitude"].filter((k) => f.elements[p + k]).map((k) => [k, f.elements[p + k].value]));
const send = ({ date, time, timezone, latitude, longitude }) => ({ date, time, timezone: timezone.trim(), latitude: Number(latitude), longitude: Number(longitude) });
const facts = (rows) => `<dl class="t-facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const card = (title, inner, cls = "") => `<section class="k-card ${cls}">${title ? `<h2>${title}</h2>` : ""}${inner}</section>`;
const table = (head, rows, caption) => `<div class="k-table-wrap" tabindex="0" role="region" aria-label="${esc(caption)}"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const row = (cells, cls = "") => `<tr class="${cls}"><th scope="row">${cells[0]}</th>${cells.slice(1).map((c) => `<td>${c}</td>`).join("")}</tr>`;
const signName = (i) => t(`${w.sign(i)} <small>${w.rashi(i)}</small>`, w.sign(i));
const house = (n) => t(`${n}${["th", "st", "nd", "rd"][n > 3 ? 0 : n]}`, `${n}वाँ`);

function picker(ctx, p = "") {
  return ctx.profiles.length
    ? `<label class="field full">${t("Use a saved profile", "सहेजी प्रोफ़ाइल चुनें")}<select data-profile="${p}"><option value="">${t("Enter new details", "नया विवरण भरें")}</option>${ctx.profiles.map((r) => `<option value="${esc(r.id)}">${esc(r.data.name)}</option>`).join("")}</select></label>`
    : "";
}
function wire(ctx, submit) {
  const f = ctx.root.querySelector("form"), out = ctx.root.querySelector(".t-result"), go = f.querySelector("[type=submit]");
  bindPlaces(ctx.toast);
  f.querySelectorAll("[data-profile]").forEach((s) => {
    s.onchange = () => {
      const d = ctx.profiles.find((r) => r.id === s.value)?.data;
      if (!d) return;
      const p = s.dataset.profile;
      for (const k of ["place", "date", "time", "timezone", "latitude", "longitude"]) f.elements[p + k].value = d[k];
    };
  });
  let run = 0;
  const start = async () => {
    const mine = ++run;
    if (go) go.disabled = true;
    out.innerHTML = `<div class="k-loading" role="status"><span></span>${t("Calculating…", "गणना हो रही है…")}</div>`;
    try {
      const html = await submit(f);
      if (mine === run) out.innerHTML = html;
      if (mine === run && go) out.scrollIntoView({ block: "start", behavior: "smooth" });
    } catch (err) {
      if (mine === run) out.innerHTML = `<p class="k-error" role="alert">${esc(err.message)}</p>`;
    } finally { if (go) go.disabled = false; }
  };
  f.onsubmit = (ev) => { ev.preventDefault(); start(); };
  return { f, start };
}
const submitButton = (label) => `<div class="k-actions"><button class="k-button k-primary" type="submit">${label}</button></div>`;
const note = (text) => `<p class="k-help t-note">${text}</p>`;

function person(ctx, label, render) {
  ctx.root.innerHTML = card("", `<form class="k-form"><div class="form-grid">${picker(ctx)}${momentFields("", me)}${placeFields("", me)}</div>${submitButton(label)}</form>`) + '<div class="t-result" aria-live="polite"></div>';
  const { start } = wire(ctx, async (f) => { me = take(f); return render(await server("/about", send(me))); });
  if (me.timezone && me.time) start();
}

const VIEWS = {
  "/milan": {
    title: () => [t("Kundli Milan", "कुंडली मिलान"), t("Match two charts by the traditional 36 gunas.", "परंपरागत 36 गुणों से दो कुंडलियाँ मिलाएँ।")],
    show(ctx) {
      const side = (p, title) => `<fieldset><legend>${title}</legend><div class="form-grid">${picker(ctx, p)}${momentFields(p, pair[p])}${placeFields(p, pair[p])}</div></fieldset>`;
      ctx.root.innerHTML = card("", `<form class="k-form"><div class="t-two">${side("g_", t("Groom", "वर"))}${side("b_", t("Bride", "कन्या"))}</div>${submitButton(t("Match kundlis", "कुंडली मिलाएँ"))}</form>`) + '<div class="t-result" aria-live="polite"></div>';
      wire(ctx, async (f) => {
        pair = { g_: take(f, "g_"), b_: take(f, "b_") };
        const r = await server("/match", { groom: send(pair.g_), bride: send(pair.b_) });
        const band = r.total < 18 ? t("Below the traditional minimum of 18", "परंपरागत न्यूनतम 18 से कम") : r.total < 25 ? t("Acceptable by tradition", "परंपरा अनुसार स्वीकार्य") : r.total < 33 ? t("A good match by tradition", "परंपरा अनुसार उत्तम") : t("An excellent match by tradition", "परंपरा अनुसार अति उत्तम");
        const mars = (m) => (m.lagna || m.moon ? t("Manglik", "मांगलिक") + ` <small>${[m.lagna && t("from Lagna", "लग्न से"), m.moon && t("from Moon", "चंद्र से")].filter(Boolean).join(", ")}</small>` : t("Not Manglik", "मांगलिक नहीं"));
        const m = [r.groom.manglik, r.bride.manglik].map((x) => x.lagna || x.moon);
        const zero = (n) => r.kootas.find((k) => k.name === n).points === 0;
        return `<div class="t-two">` + card(t("Guna score", "गुण अंक"), `<p class="t-score"><b>${r.total}</b> / 36</p><progress max="36" value="${r.total}" aria-label="${r.total} / 36"></progress><p>${band}</p>`) +
          card(t("Both people", "दोनों का विवरण"), table(["", t("Groom", "वर"), t("Bride", "कन्या")], [
            row([t("Moon sign", "चंद्र राशि"), signName(r.groom.moon_sign), signName(r.bride.moon_sign)]),
            row([t("Nakshatra", "नक्षत्र"), ...[r.groom, r.bride].map((x) => `${w.nakshatra(x.nakshatra)} · ${x.pada}`)]),
            row([t("Manglik", "मांगलिक"), mars(r.groom.manglik), mars(r.bride.manglik)])], t("Both people", "दोनों का विवरण"))) + `</div>` +
          card(t("The eight kootas", "अष्टकूट"), table([t("Koota", "कूट"), t("Looks at", "विषय"), t("Points", "अंक")], [...r.kootas.map((k) => row([t(...w.KOOTAS[k.name].slice(0, 2)), t(...w.KOOTAS[k.name].slice(2)), `${k.points} / ${k.max}`])), row([t("Total", "कुल"), "", `${r.total} / 36`], "k-total")], t("The eight kootas", "अष्टकूट")) +
            (zero("nadi") ? note(t("Nadi scored 0 (Nadi dosha). Many astrologers accept exceptions, for example when the couple share a Moon sign but not a nakshatra.", "नाड़ी में 0 अंक (नाड़ी दोष)। कई ज्योतिषी अपवाद मानते हैं, जैसे राशि समान पर नक्षत्र अलग हो।")) : "") +
            (zero("bhakoot") ? note(t("Bhakoot scored 0. It is often set aside when both Moon signs have the same or friendly lords.", "भकूट में 0 अंक। दोनों राशियों के स्वामी समान या मित्र हों तो इसे प्रायः नहीं माना जाता।")) : "") +
            (m[0] !== m[1] ? note(t("Only one of you is Manglik. Traditions differ on cancellations, so ask an astrologer to read both full charts.", "केवल एक व्यक्ति मांगलिक है। परिहार के नियम अलग-अलग हैं, इसलिए किसी ज्योतिषी से दोनों कुंडलियाँ दिखाएँ।")) : "") +
            note(t("This score compares only the two Moons. It can’t tell you whether a marriage will be happy. Vashya, Yoni and Gana tables vary between traditions, so other sites may show a slightly different total.", "यह अंक केवल दोनों चंद्रमा की तुलना है। इससे विवाह के सुख का निर्णय नहीं होता। वश्य, योनि और गण की तालिकाएँ परंपरा अनुसार अलग होती हैं, इसलिए अन्य साइट पर कुल अंक थोड़ा अलग हो सकता है।")));
      });
    },
  },
  "/panchang": {
    title: () => [t("Panchang", "पंचांग"), t("The day’s timings, calculated for your town.", "आपके शहर के अनुसार दिन के समय।")],
    show(ctx) {
      ctx.root.innerHTML = card("", `<form class="k-form"><div class="form-grid">${field("date", t("Date", "तारीख"), "date", today(), 'required min="1800-01-01" max="2199-12-31"')}${placeFields("", spot, t("Town", "शहर"))}</div>${submitButton(t("Show panchang", "पंचांग देखें"))}</form>`) + '<div class="t-result" aria-live="polite"></div>';
      const { start } = wire(ctx, async (f) => {
        const { date, ...where } = take(f);
        const p = await server("/panchang", { date, timezone: where.timezone, latitude: Number(where.latitude), longitude: Number(where.longitude) });
        keepSpot(where);
        const until = (items, name) => items.map((x) => `<span class="t-line">${name(x.index)} <small>${x.after_day ? t("through the night", "रात भर") : t("until ", "") + clock(x.ends, date) + t("", " तक")}</small></span>`).join("");
        const chog = (rows) => table([t("Period", "चौघड़िया"), t("Time", "समय"), ""], rows.map((c) => { const [good, en, hi, a, b] = w.CHOGHADIYA[c.name]; return row([t(en, hi), span([c.from, c.to], date), `<span class="${good ? "k-chip" : "t-avoid"}">${t(a, b)}</span>`]); }), t("Choghadiya", "चौघड़िया"));
        return card(`${w.weekday(p.weekday)}, ${day(date, { month: "long" })}`, `<p>${esc(where.place)}</p>` + facts([
          [t("Tithi", "तिथि"), until(p.tithi, w.tithi)], [t("Nakshatra", "नक्षत्र"), until(p.nakshatra, w.nakshatra)], [t("Yoga", "योग"), until(p.yoga, w.yoga)], [t("Karana", "करण"), until(p.karana, w.karana)],
          [t("Lunar month", "मास"), (p.added ? t("Adhika ", "अधिक ") : "") + w.month(p.month) + (p.month_north !== null && p.month_north !== p.month ? ` <small>${t("amanta", "अमांत")}</small> · ${w.month(p.month_north)} <small>${t("purnimanta", "पूर्णिमांत")}</small>` : "")],
          [t("Moon sign at sunrise", "सूर्योदय पर चंद्र राशि"), signName(p.moon_sign)], [t("Sun sign", "सूर्य राशि"), signName(p.sun_sign)]])) +
          `<div class="t-two">` + card(t("Sun and Moon", "सूर्य और चंद्र"), facts([[t("Sunrise", "सूर्योदय"), clock(p.sunrise)], [t("Sunset", "सूर्यास्त"), clock(p.sunset)], [t("Moonrise", "चंद्रोदय"), clock(p.moonrise)], [t("Moonset", "चंद्रास्त"), clock(p.moonset)]])) +
          card(t("Times to note", "विशेष समय"), facts([[t("Rahu Kaal (avoid)", "राहु काल (टालें)"), span(p.rahu)], [t("Yamaganda (avoid)", "यमगंड (टालें)"), span(p.yamaganda)], [t("Gulika Kaal", "गुलिक काल"), span(p.gulika)], [t("Abhijit Muhurat", "अभिजित मुहूर्त"), p.weekday === 3 ? t("Not used on Wednesday", "बुधवार को मान्य नहीं") : span(p.abhijit)]])) +
          card(t("Day Choghadiya", "दिन का चौघड़िया"), chog(p.day_choghadiya)) + card(t("Night Choghadiya", "रात का चौघड़िया"), chog(p.night_choghadiya)) + `</div>`;
      });
      start();
    },
  },
  "/dosha": {
    title: () => [t("Dosha & Sade Sati", "दोष और साढ़े साती"), t("What your chart shows, without the alarm.", "आपकी कुंडली क्या कहती है, बिना डर के।")],
    show(ctx) {
      person(ctx, t("Check my chart", "मेरी कुंडली जाँचें"), (r) => {
        const m = r.manglik, s = r.sade_sati, k = r.kaal_sarp, names = [t("Rising", "प्रथम चरण"), t("Peak", "मध्य चरण"), t("Setting", "अंतिम चरण")];
        const from = [m.lagna && t("Lagna", "लग्न"), m.moon && t("Moon", "चंद्र")].filter(Boolean).join(t(" and ", " और "));
        return `<div class="t-two">` + card(t("Manglik", "मांगलिक"), `<p class="t-answer">${from ? t(`Yes, from your ${from}`, `हाँ, ${from} से`) : t("No", "नहीं")}</p><p>${t(`Mars is in the ${house(m.from_lagna)} house from your Lagna and the ${house(m.from_moon)} from your Moon. Houses 1, 2, 4, 7, 8 and 12 count.`, `मंगल लग्न से ${m.from_lagna}वें और चंद्र से ${m.from_moon}वें भाव में है। 1, 2, 4, 7, 8 और 12 भाव गिने जाते हैं।`)}</p>${from && m.own_or_exalted ? `<p>${t("Mars is in its own or exalted sign, which many astrologers treat as a cancellation.", "मंगल स्वराशि या उच्च राशि में है, जिसे कई ज्योतिषी दोष का परिहार मानते हैं।")}</p>` : ""}`) +
          card(t("Kaal Sarp", "काल सर्प"), `<p class="t-answer">${k.present ? t("Yes", "हाँ") : t("No", "नहीं")}</p><p>${k.present ? t("All seven planets sit on one side of the Rahu–Ketu line. Older classical texts don’t describe this dosha, and opinions on it differ.", "सातों ग्रह राहु-केतु रेखा के एक ओर हैं। प्राचीन ग्रंथों में इस दोष का वर्णन नहीं मिलता और इस पर मतभेद है।") : t(`Planets fall on both sides of the Rahu–Ketu line (${k.one_side} and ${7 - k.one_side}).`, `ग्रह राहु-केतु रेखा के दोनों ओर हैं (${k.one_side} और ${7 - k.one_side})।`)}</p>`) + `</div>` +
          card(t("Sade Sati", "साढ़े साती"), `<p class="t-answer">${s.phase !== null ? t(`Running now: ${names[s.phase]} phase`, `अभी चल रही है: ${names[s.phase]}`) : t("Not running now", "अभी नहीं चल रही")}</p><p>${t(`Saturn is in the ${house(s.saturn_from_moon)} sign from your Moon (${w.sign(r.moon_sign)}).`, `शनि आपकी चंद्र राशि (${w.sign(r.moon_sign)}) से ${s.saturn_from_moon}वीं राशि में है।`)}${s.dhaiya ? " " + t("This is the shorter Dhaiya period.", "यह ढैया का समय है।") : ""}</p>` +
            table([t("Period", "अवधि"), t("From", "से"), t("To", "तक"), ""], s.periods.map((x, i) => row([i + 1, day(x.from), day(x.to), x.active ? `<span class="k-chip">${t("Now", "अभी")}</span>` : x.past ? t("Past", "बीत चुकी") : t("Ahead", "आगे")], x.active ? "k-total" : "")), t("Sade Sati", "साढ़े साती")) +
            s.periods.filter((x) => x.active).map((x) => `<h3>${t("Phases of the current period", "वर्तमान अवधि के चरण")}</h3>` + table([t("Phase", "चरण"), t("From", "से"), t("To", "तक")], x.phases.map((q) => row([names[q.phase], day(q.from), day(q.to)])), t("Phases", "चरण"))).join("") +
            note(t("Saturn sometimes turns back for a few months, so a phase can appear twice. Nearly everyone lives through Sade Sati two or three times. It marks a period, not a punishment.", "शनि कभी-कभी कुछ महीनों के लिए वक्री होता है, इसलिए कोई चरण दो बार दिख सकता है। लगभग हर व्यक्ति के जीवन में साढ़े साती दो-तीन बार आती है। यह एक समय है, दंड नहीं।")));
      });
    },
  },
  "/rashi": {
    title: () => [t("Rashi & Name Letters", "राशि और नाम अक्षर"), t("Your Moon sign and birth star, with the letters names traditionally begin with.", "आपकी चंद्र राशि और नक्षत्र, साथ में नाम के परंपरागत अक्षर।")],
    show(ctx) {
      person(ctx, t("Find my rashi", "मेरी राशि बताएँ"), (r) => `<div class="t-two">` + card(t("Birth signs", "जन्म राशियाँ"), facts([
        [t("Moon sign (Rashi)", "चंद्र राशि"), signName(r.moon_sign)], [t("Rashi lord", "राशि स्वामी"), w.planet(w.LORDS[r.moon_sign])], [t("Nakshatra", "नक्षत्र"), `${w.nakshatra(r.nakshatra)}, ${t("pada", "चरण")} ${r.pada}`],
        [t("Ascendant (Lagna)", "लग्न"), signName(r.lagna)], [t("Vedic Sun sign", "वैदिक सूर्य राशि"), signName(r.sun_sign)], [t("Western Sun sign", "पाश्चात्य सूर्य राशि"), w.sign(r.western_sun)]])) +
        card(t("Name letters", "नाम अक्षर"), `<p>${t("The highlighted letter belongs to the birth pada. The other three share the nakshatra.", "रंगीन अक्षर जन्म चरण का है। बाकी तीन उसी नक्षत्र के हैं।")}</p><div class="t-letters">${w.letters(r.nakshatra).map(([en, hi], i) => `<div class="${i + 1 === r.pada ? "on" : ""}"><b>${t(en, hi)}</b><small>${t(hi, en)}</small></div>`).join("")}</div>${note(t("Lists differ a little by region, so check with your family’s priest if it matters to you.", "क्षेत्र अनुसार सूची में थोड़ा अंतर होता है, आवश्यक हो तो अपने पुरोहित से पूछें।"))}`) + `</div>`);
    },
  },
  "/gochar": {
    title: () => [t("Today’s Transits", "आज का गोचर"), t("Where each planet is now, counted from your own chart.", "हर ग्रह अभी कहाँ है, आपकी कुंडली से गिनकर।")],
    show(ctx) {
      person(ctx, t("Show my transits", "मेरा गोचर देखें"), (r) => card(day(today(), { month: "long" }), `<p>${t(`Moon sign ${w.sign(r.moon_sign)}, ascendant ${w.sign(r.lagna)}.`, `चंद्र राशि ${w.sign(r.moon_sign)}, लग्न ${w.sign(r.lagna)}।`)}</p>` +
        table([t("Planet", "ग्रह"), t("Sign now", "वर्तमान राशि"), t("Degree", "अंश"), t("From Moon", "चंद्र से"), t("From Lagna", "लग्न से")], r.transits.map((p) => row([w.planet(p.name) + (p.retro ? ` <span class="k-retro">${t("R", "व")}</span>` : ""), signName(p.sign), Math.floor(p.degree) + "°", house(p.from_moon), house(p.from_lagna)])), t("Transits", "गोचर")) +
        note(t("R marks a retrograde planet. Gochar is traditionally read from the Moon first.", "व का अर्थ वक्री ग्रह है। गोचर परंपरा अनुसार पहले चंद्र से देखा जाता है।"))));
    },
  },
  "/festivals": {
    title: () => [t("Festivals & Vrat", "त्योहार और व्रत"), t("Dates worked out from the Sun and Moon at your town.", "आपके शहर में सूर्य और चंद्र से निकाली गई तिथियाँ।")],
    show(ctx) {
      const y = +today().slice(0, 4);
      ctx.root.innerHTML = card("", `<form class="k-form"><div class="form-grid"><label class="field">${t("Year", "वर्ष")}<select name="year">${[y, y + 1, y + 2].map((n) => `<option ${n === (today().slice(5) > "12-15" ? y + 1 : y) ? "selected" : ""}>${n}</option>`).join("")}</select></label><label class="field">${t("Show", "दिखाएँ")}<select name="kind"><option value="festival">${t("Major festivals", "मुख्य त्योहार")}</option><option value="all">${t("Everything", "सभी")}</option>${["ekadashi", "purnima", "amavasya", "pradosh", "sankashti", "shivaratri"].map((k) => `<option value="${k}">${t(...w.DAYS[k])}</option>`).join("")}</select></label>${placeFields("", spot, t("Town", "शहर"))}</div>${submitButton(t("Show dates", "तिथियाँ देखें"))}</form>`) + '<div class="t-result" aria-live="polite"></div>';
      const { f, start } = wire(ctx, async (f) => {
        const where = take(f), year = +f.elements.year.value, kind = f.elements.kind.value;
        const rows = await server("/calendar", { year, timezone: where.timezone, latitude: Number(where.latitude), longitude: Number(where.longitude) });
        keepSpot(where);
        const now = today(), shown = rows.filter((r) => r.date >= now && (kind === "all" || (kind === "festival" ? r.festival : r.name === kind)));
        const side = (r) => (["ekadashi", "pradosh"].includes(r.name) ? ` <small>${r.dark ? t("Krishna", "कृष्ण") : t("Shukla", "शुक्ल")}</small>` : "");
        return card(`${year} · ${esc(where.place)}`, (shown.length ? table([t("Date", "तारीख"), t("Day", "वार"), t("Observance", "पर्व")], shown.map((r) => row([day(r.date), w.weekday(new Date(r.date + "T12:00:00Z").getUTCDay()), t(...w.DAYS[r.name]) + side(r)])), t("Festival dates", "त्योहार")) : `<p>${t("Nothing left this year. Choose the next year.", "इस वर्ष कुछ शेष नहीं। अगला वर्ष चुनें।")}</p>`) +
          note(t("Rules differ by region and tradition, and a date can move by a day, most often for Holi, Janmashtami and Ekadashi. Check locally before fixing a fast or puja.", "नियम क्षेत्र और परंपरा अनुसार अलग होते हैं और तिथि एक दिन आगे-पीछे हो सकती है, विशेषकर होली, जन्माष्टमी और एकादशी। व्रत या पूजा तय करने से पहले स्थानीय पंचांग देखें।")));
      });
      f.elements.kind.onchange = f.elements.year.onchange = start;
      start();
    },
  },
  "/numerology": {
    title: () => [t("Numerology", "अंक ज्योतिष"), t("Fill in whichever ones you want. Nothing leaves your device.", "जो चाहें वही भरें। जानकारी आपके फ़ोन में ही रहती है।")],
    show(ctx) {
      ctx.root.innerHTML = card("", `<form class="k-form"><div class="form-grid">${field("date", t("Date of birth", "जन्म तिथि"), "date", me.date, `min="1800-01-01" max="${today()}"`)}${field("name", t("Name in English letters", "नाम (अंग्रेज़ी अक्षरों में)"), "text", "", 'maxlength="120" pattern="[A-Za-z .\'\\-]*"')}${field("mobile", t("Mobile number", "मोबाइल नंबर"), "tel", "", 'maxlength="20" pattern="[0-9 +\\-]*" autocomplete="off"')}</div>${submitButton(t("Work out my numbers", "मेरे अंक निकालें"))}</form>`) + '<div class="t-result" aria-live="polite"></div>';
      const reduce = (n) => { while (n > 9) n = [...String(n)].reduce((a, c) => a + +c, 0); return n; };
      const digits = (s) => [...s.replace(/\D/g, "")].reduce((a, c) => a + +c, 0);
      const chaldean = Object.fromEntries("AIJQY1,BKR2,CGLS3,DMT4,EHNX5,UVW6,OZ7,FP8".split(",").flatMap((g) => [...g.slice(0, -1)].map((c) => [c, +g.slice(-1)])));
      wire(ctx, async (f) => {
        const d = f.elements.date.value, n = f.elements.name.value.toUpperCase().replace(/[^A-Z]/g, ""), m = f.elements.mobile.value, out = [];
        const add = (label, total, how) => { const v = reduce(total), [p, en, hi] = w.NUMBERS[v]; out.push(card(label, `<p class="t-score"><b>${v}</b></p><p><strong>${w.planet(p)}</strong> · ${t(en, hi)}</p><p class="k-help">${how}</p>`)); };
        if (d) {
          add(t("Mulank (birth day)", "मूलांक"), +d.slice(8), t(`From the day, ${+d.slice(8)}.`, `जन्म के दिन ${+d.slice(8)} से।`));
          add(t("Bhagyank (destiny)", "भाग्यांक"), digits(d), t(`All the digits of the date add up to ${digits(d)}.`, `पूरी तिथि के अंकों का योग ${digits(d)}।`));
        }
        if (n) { const v = [...n].reduce((a, c) => a + chaldean[c], 0); add(t("Name number", "नामांक"), v, t(`Chaldean total ${v}.`, `कैल्डियन योग ${v}।`)); }
        if (digits(m)) add(t("Mobile number", "मोबाइल अंक"), digits(m), t(`The digits add up to ${digits(m)}, as typed.`, `लिखे गए अंकों का योग ${digits(m)}।`));
        if (!out.length) throw new Error(t("Enter a date, a name or a mobile number.", "तिथि, नाम या मोबाइल नंबर भरें।"));
        return `<div class="t-two">${out.join("")}</div>`;
      });
    },
  },
};

Object.assign(VIEWS, TAROT_VIEWS, CONSULT_VIEWS, DESK_VIEWS);
const UNDER_CONSULT = ["/astrologer", "/chat", "/my-chats", "/wallet", "/how-it-works", "/join"];

export function mountTool(path, { profiles, toast, rerender }) {
  document.body.classList.add("kundli-mode");
  document.documentElement.lang = w.getLang();
  const main = document.querySelector("#main"), home = path === "/";
  const [title, sub] = home ? [t("What would you like to know?", "आप क्या जानना चाहते हैं?"), t("Free Vedic tools, calculated for your own birth and town. The tools need no login.", "आपके जन्म और शहर के अनुसार निःशुल्क वैदिक गणना। टूल के लिए लॉगिन नहीं चाहिए।")] : VIEWS[path].title();
  const link = ([href, label]) => `<a href="${href}" ${href === path || (href === "/tarot" && path.startsWith("/tarot")) || (href === "/consult" && UNDER_CONSULT.includes(path)) ? 'aria-current="page"' : ""}><span>${label}</span></a>`;
  const items = LIST();
  main.innerHTML = `<div class="k-shell t-shell"><aside class="k-sidebar"><a class="k-brand" href="/"><img src="/assets/kundli-wordmark.webp" alt="Flames of Shiva"></a><nav aria-label="${t("Tools", "टूल")}">${[["/", t("All tools", "सभी टूल")], ...items].map(link).join("")}</nav></aside><div class="k-main"><header class="k-top"><a href="/" class="k-mobile-brand"><img src="/assets/kundli-wordmark.webp" alt="Flames of Shiva"></a><div class="k-segment t-lang" role="group" aria-label="Language / भाषा"><button type="button" data-lang="en" aria-pressed="${w.getLang() === "en"}" lang="en">English</button><button type="button" data-lang="hi" aria-pressed="${w.getLang() === "hi"}" lang="hi">हिंदी</button></div></header><div class="k-content"><div class="k-heading"><div><h1>${title}</h1><p>${sub}</p></div></div><div id="t-root"></div></div><p class="k-footnote"><a href="/source.html" target="_blank" rel="noopener">${t("Source code and credits", "सोर्स कोड और श्रेय")}</a></p></div><nav class="k-bottom" aria-label="${t("Quick links", "मुख्य लिंक")}">${[["/", t("All tools", "सभी टूल")], ...items.filter(([h]) => ["/birth-details", "/consult", "/tarot"].includes(h))].map(link).join("")}</nav></div>`;
  main.querySelectorAll("[data-lang]").forEach((b) => (b.onclick = () => { w.setLang(b.dataset.lang); rerender(); }));
  const root = main.querySelector("#t-root");
  if (home) root.innerHTML = `<div class="t-home">${items.map(([href, label, text], i) => `<a class="k-card ${i ? "" : "t-first"}" href="${href}"><h2>${label}</h2><p>${text}</p></a>`).join("")}</div>`;
  else {
    const shown = VIEWS[path].show({ root, profiles, toast, rerender });
    if (shown?.catch) {
      if (!root.innerHTML) root.innerHTML = `<div class="k-loading" role="status"><span></span>${t("Opening…", "खुल रहा है…")}</div>`;
      shown.catch((err) => { if (root.isConnected) root.innerHTML = `<p class="k-error" role="alert">${esc(err.message)}</p>`; });
    }
  }
}
