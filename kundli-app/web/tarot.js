// SPDX-License-Identifier: AGPL-3.0-only
/* global crypto, matchMedia */
import { escape as esc } from "/kundli-model.js";
import { today } from "/fields.js";
import { t } from "/words.js";
import { DECK, SUITS, face, back } from "/tarot-deck.js";

const PULLS = {
  "/tarot-daily": { name: ["Card of the Day", "आज का कार्ड"], about: ["One card to think about today.", "आज सोचने के लिए एक कार्ड।"], spots: [["Today", "आज"]], daily: true },
  "/tarot-yes-no": { name: ["Yes or No", "हाँ या नहीं"], about: ["Ask one clear question, pull one card.", "एक स्पष्ट प्रश्न पूछें, एक कार्ड निकालें।"], spots: [["Your answer", "आपका उत्तर"]], ask: true, yes: true },
  "/tarot-three-card": { name: ["Past, Present, Future", "भूत, वर्तमान, भविष्य"], about: ["Three cards for how things are moving.", "स्थिति की दिशा के लिए तीन कार्ड।"], spots: [["Past", "भूत"], ["Present", "वर्तमान"], ["Where it’s heading", "आगे की दिशा"]], ask: true },
  "/tarot-love": { name: ["Love & Relationship", "प्रेम और संबंध"], about: ["Four cards on you, them and the bond.", "आप, वे और संबंध पर चार कार्ड।"], spots: [["You", "आप"], ["The other person", "दूसरा व्यक्ति"], ["The bond between you", "आपका संबंध"], ["What helps", "क्या मदद करेगा"]], ask: true },
  "/tarot-career": { name: ["Career & Money", "करियर और धन"], about: ["Four cards on where work stands and what’s next.", "काम की स्थिति और अगले कदम पर चार कार्ड।"], spots: [["Where you stand", "आपकी स्थिति"], ["Your strength", "आपकी ताकत"], ["What’s in the way", "रुकावट"], ["Next step", "अगला कदम"]], ask: true },
  "/tarot-decision": { name: ["Making a Decision", "निर्णय लेना"], about: ["Four cards to compare two paths.", "दो रास्तों की तुलना के लिए चार कार्ड।"], spots: [["The heart of it", "मूल बात"], ["If you choose the first path", "पहला रास्ता चुनें तो"], ["If you choose the second path", "दूसरा रास्ता चुनें तो"], ["What you may be missing", "जो शायद छूट रहा है"]], ask: true },
  "/tarot-celtic-cross": { name: ["Celtic Cross", "सेल्टिक क्रॉस"], about: ["The classic ten-card reading for a bigger question.", "बड़े प्रश्न के लिए दस कार्ड का पारंपरिक तरीका।"], spots: [["The heart of the matter", "मूल विषय"], ["What crosses it", "चुनौती"], ["What lies beneath", "जड़"], ["What is passing", "जो बीत रहा है"], ["What’s on your mind", "मन में क्या है"], ["What comes next", "आगे क्या है"], ["You in this", "आपकी भूमिका"], ["People around you", "आसपास के लोग"], ["Hopes and fears", "आशा और भय"], ["Where it leads", "परिणाम की दिशा"]], ask: true },
};
const pick = (n) => { const limit = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= limit); return a[0] % n; };
function shuffled(reversals) {
  const ids = DECK.map((c) => c.id);
  for (let i = ids.length - 1; i > 0; i--) { const j = pick(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.map((id) => [id, reversals && pick(2) === 1]);
}
const NOTE = () => t("Tarot is for reflection. It can’t know the future, so don’t rest a health, legal or money decision on a card.", "टैरो आत्मचिंतन के लिए है। यह भविष्य नहीं जानता, इसलिए स्वास्थ्य, कानून या धन का निर्णय कार्ड पर न छोड़ें।");
const cardView = ([id, down], label, i) => {
  const c = DECK[id];
  return `<li class="tr-item"><div class="tr-card ${down ? "down" : ""}" style="--i:${i}"><div class="tr-turn"><div class="tr-side tr-back">${back()}</div><div class="tr-side tr-face">${face(c)}</div></div></div><div><span class="tr-spot">${label}</span><h3>${c.name()}${down ? ` <small>${t("reversed", "उल्टा")}</small>` : ""}</h3><p>${down ? c.down() : c.up()}</p></div></li>`;
};
function verdict([id, down]) {
  const lean = DECK[id].lean;
  if (lean === "m" || (down && lean === "y")) return [t("Not clear yet", "अभी स्पष्ट नहीं"), t("The card doesn’t lean either way. Wait, or ask something narrower.", "कार्ड किसी ओर नहीं झुकता। प्रतीक्षा करें या प्रश्न छोटा करें।")];
  return lean === "y" ? [t("Leaning yes", "हाँ की ओर"), t("The card is favourable.", "कार्ड अनुकूल है।")] : down ? [t("Leaning no, but easing", "नहीं की ओर, पर स्थिति सुधर रही है"), t("The difficulty is loosening.", "कठिनाई कम हो रही है।")] : [t("Leaning no", "नहीं की ओर"), t("The card suggests holding back for now.", "कार्ड अभी रुकने का संकेत देता है।")];
}
function pattern(cards) {
  if (cards.length < 3) return "";
  const lines = [], majors = cards.filter(([id]) => id < 22).length, downs = cards.filter((c) => c[1]).length;
  if (majors * 2 >= cards.length) lines.push(t(`${majors} of ${cards.length} are Major Arcana, so this touches a larger theme in your life.`, `${cards.length} में से ${majors} मेजर आर्काना हैं, यानी विषय जीवन के बड़े पहलू से जुड़ा है।`));
  for (const [k, [en, hi, about, aboutHi]] of Object.entries(SUITS)) {
    const n = cards.filter(([id]) => DECK[id].suit === k).length;
    if (n >= 2 && n * 5 >= cards.length * 2) lines.push(t(`${n} are ${en}, which points to ${about}.`, `${n} कार्ड ${hi} के हैं, जो ${aboutHi} की ओर संकेत करते हैं।`));
  }
  if (downs * 2 > cards.length) lines.push(t("Most cards are reversed. The energy is turned inward or delayed, so go slowly.", "अधिकतर कार्ड उल्टे हैं। ऊर्जा भीतर की ओर या धीमी है, इसलिए धीरे चलें।"));
  return lines.length ? `<section class="k-card"><h2>${t("The cards together", "सभी कार्ड साथ में")}</h2>${lines.map((l) => `<p>${l}</p>`).join("")}</section>` : "";
}

function table(path, pull) {
  return ({ root }) => {
    const n = pull.spots.length;
    let saved = null, question = "", reversals = true, deck, chosen;
    if (pull.daily) try { saved = JSON.parse(localStorage.getItem("fos-daily-card")); } catch { /* storage blocked */ }
    const reading = (cards, fresh) => {
      const [answer, why] = pull.yes ? verdict(cards[0]) : [];
      root.innerHTML = `<div class="t-result tr-reading ${fresh ? "fresh" : ""}">${question ? `<p class="tr-question">${esc(question)}</p>` : ""}${answer ? `<section class="k-card"><p class="t-answer">${answer}</p><p>${why}</p></section>` : ""}<section class="k-card"><ol class="tr-list ${n === 1 ? "one" : ""}">${cards.map((c, i) => cardView(c, t(...pull.spots[i]), i)).join("")}</ol></section>${pattern(cards)}<div class="k-actions">${pull.daily ? `<p class="k-help">${t("This is your card until midnight. A new one is waiting tomorrow.", "आधी रात तक यही आपका कार्ड है। कल नया मिलेगा।")}</p>` : `<button type="button" class="k-button k-primary" data-again>${t("Pull again", "फिर निकालें")}</button>`}<a class="k-button" href="/tarot">${t("Other pulls", "अन्य तरीके")}</a></div><p class="k-help t-note">${NOTE()}</p></div>`;
      const again = root.querySelector("[data-again]");
      if (again) again.onclick = start;
      root.scrollIntoView({ block: "start" });
      if (fresh) root.querySelector(".tr-list").focus?.();
    };
    const finish = () => {
      const cards = chosen.map((i) => deck[i]);
      if (pull.daily) try { localStorage.setItem("fos-daily-card", JSON.stringify({ date: today(), card: cards[0] })); } catch { /* storage blocked */ }
      setTimeout(() => root.isConnected && reading(cards, true), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 550);
    };
    const start = () => {
      deck = shuffled(reversals); chosen = [];
      root.innerHTML = `<section class="k-card tr-table">${pull.ask ? `<label class="field">${t("Your question (optional, stays on your device)", "आपका प्रश्न (ऐच्छिक, आपके फ़ोन में ही रहेगा)")}<input data-q maxlength="200" value="${esc(question)}" placeholder="${pull.yes ? t("Should I…?", "क्या मुझे…?") : t("What do I need to see about…?", "मुझे किस बारे में जानना चाहिए…?")}"></label>` : ""}<div class="tr-bar"><p class="tr-next" role="status"></p><label class="checkbox"><input type="checkbox" data-rev ${reversals ? "checked" : ""}> ${t("Include reversed cards", "उल्टे कार्ड भी रखें")}</label></div><div class="tr-deck">${deck.map((_, i) => `<button type="button" data-c="${i}" aria-label="${t("Face-down card", "बंद कार्ड")} ${i + 1}">${back()}</button>`).join("")}</div><div class="k-actions"><button type="button" class="k-button" data-auto>${n > 1 ? t("Choose for me", "मेरे लिए चुनें") : t("Pick one for me", "मेरे लिए एक चुनें")}</button><button type="button" class="k-button" data-shuffle>${t("Shuffle again", "फिर फेंटें")}</button></div></section>`;
      const next = root.querySelector(".tr-next");
      const say = () => { next.textContent = chosen.length < n ? (n > 1 ? `${chosen.length + 1} / ${n} · ` : "") + t(`Pick a card for: ${pull.spots[chosen.length][0]}`, `कार्ड चुनें: ${pull.spots[chosen.length][1]}`) : t("Turning your cards…", "कार्ड खुल रहे हैं…"); };
      const choose = (i) => {
        if (chosen.length >= n || chosen.includes(i)) return;
        chosen.push(i);
        const b = root.querySelector(`[data-c="${i}"]`);
        b.classList.add("on"); b.setAttribute("aria-pressed", "true"); say();
        if (chosen.length === n) finish();
      };
      root.querySelector(".tr-deck").onclick = (ev) => { const b = ev.target.closest("[data-c]"); if (b) choose(+b.dataset.c); };
      root.querySelector("[data-auto]").onclick = () => { while (chosen.length < n) choose(pick(78)); };
      root.querySelector("[data-shuffle]").onclick = () => { if (chosen.length < n) start(); };
      root.querySelector("[data-rev]").onchange = (ev) => { reversals = ev.target.checked; if (chosen.length < n) start(); };
      const q = root.querySelector("[data-q]");
      if (q) q.oninput = () => { question = q.value.trim(); };
      say();
    };
    if (saved?.date === today() && DECK[saved.card?.[0]]) reading([saved.card], false);
    else start();
  };
}

export const TAROT_VIEWS = {
  "/tarot": {
    title: () => [t("Tarot", "टैरो"), t("Choose the kind of pull that fits your question.", "अपने प्रश्न के अनुसार तरीका चुनें।")],
    show: ({ root }) => { root.innerHTML = `<div class="t-home tr-home">${Object.entries(PULLS).map(([href, p]) => `<a class="k-card" href="${href}"><span class="tr-fan" aria-hidden="true">${Array.from({ length: Math.min(p.spots.length, 5) }, back).join("")}</span><h2>${t(...p.name)}</h2><p>${t(...p.about)}</p></a>`).join("")}</div><p class="k-help t-note">${NOTE()}</p>`; },
  },
  ...Object.fromEntries(Object.entries(PULLS).map(([path, p]) => [path, { title: () => [t(...p.name), t(...p.about)], show: table(path, p) }])),
};
