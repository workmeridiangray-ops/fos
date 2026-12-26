// SPDX-License-Identifier: AGPL-3.0-only
// Joining as an astrologer: one page that always shows the next thing to do.
/* global document */
import { escape as esc } from "/kundli-model.js";
import { field } from "/fields.js";
import { t } from "/words.js";
import { icon } from "/shell.js";
import { api, card, me, rupees, signIn, submitting, testNote, when, TOPIC } from "/consult.js";
import { photoBox } from "/photo.js";

const SKILLS = ["Vedic", "KP", "Lal Kitab", "Nadi", "Prashna", "Tarot", "Numerology", "Vastu", "Palmistry", "Face reading"];
const TONGUES = ["Hindi", "English", "Marathi", "Gujarati", "Bengali", "Tamil", "Telugu", "Kannada", "Malayalam", "Punjabi", "Odia", "Sanskrit"];
const STEPS = () => [["check", t("Apply", "आवेदन")], ["phone", t("Phone round", "फ़ोन पर बात")], ["video", t("Video round", "वीडियो साक्षात्कार")], ["papers", t("Papers", "दस्तावेज़")], ["training", t("Training", "प्रशिक्षण")], ["trial", t("Trial", "परीक्षण")], ["live", t("Live", "लाइव")]];
export const boxes = (name, options, chosen = [], label = (x) => x) => `<div class="p-checks">${options.map((o) => `<label><input type="checkbox" name="${name}" value="${esc(o)}" ${chosen.includes(o) ? "checked" : ""}><span>${esc(label(o))}</span></label>`).join("")}</div>`;
export const ticked = (f, name) => [...f.querySelectorAll(`[name="${name}"]:checked`)].map((x) => x.value);
const area = (name, label, value = "", extra = "", rows = 3) => `<label class="field full">${label}<textarea name="${name}" rows="${rows}" ${extra}>${esc(value || "")}</textarea></label>`;
const pick = (name, label, options, value) => `<label class="field">${label}<select name="${name}" required><option value="">${t("Choose", "चुनें")}</option>${options.map((o) => `<option ${o === value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
const save = (label) => `<button class="k-button k-primary" type="submit">${label}</button>`;
const tick = (name, label) => `<label class="checkbox full"><input type="checkbox" name="${name}" required> <span>${label}</span></label>`;

function stepper(stage) {
  const list = STEPS(), at = list.findIndex(([k]) => k === stage);
  return `<ol class="p-steps" aria-label="${t("Your progress", "आपकी प्रगति")}">${list.map(([, l], i) => `<li class="${i < at || stage === "live" ? "done" : i === at ? "now" : ""}" ${i === at ? 'aria-current="step"' : ""}><i>${i < at || stage === "live" ? icon("check", 14) : i + 1}</i><span>${l}</span></li>`).join("")}</ol>`;
}

function applyForm(j) {
  const f = j.form || {}, d = j.practice ? { legal_name: "New Astrologer", phone: "9000000000", city: "Pune", years: 6, paid_years: 3, hours_a_day: 3, when: "Evenings, 6 to 9" } : {};
  const v = (k) => f[k] ?? d[k] ?? "";
  return card(t("Your application", "आपका आवेदन"), `<p class="k-help">${t("About 5 minutes. No papers are needed now.", "लगभग 5 मिनट। अभी कोई दस्तावेज़ नहीं चाहिए।")}</p><form class="k-form" data-f="apply"><div class="form-grid">
    ${field("legal_name", t("Full name, as on your PAN", "पूरा नाम, जैसा PAN पर है"), "text", v("legal_name") || j.name, 'required maxlength="80" autocomplete="name"')}
    ${field("phone", t("Mobile number", "मोबाइल नंबर"), "tel", v("phone"), 'required maxlength="20" autocomplete="tel"')}
    ${field("city", t("City and state", "शहर और राज्य"), "text", v("city"), 'required maxlength="80"')}
    ${pick("strongest", t("Your strongest skill", "आपकी मुख्य विद्या"), SKILLS, v("strongest") || (j.practice ? "Vedic" : ""))}
    <fieldset class="full p-set"><legend>${t("What do you practise?", "आप क्या करते हैं?")}</legend>${boxes("skills", SKILLS, j.practice && !j.form ? ["Vedic"] : [])}</fieldset>
    <fieldset class="full p-set"><legend>${t("Languages you can chat in", "चैट की भाषाएँ")}</legend>${boxes("languages", TONGUES, j.practice && !j.form ? ["Hindi", "English"] : [])}</fieldset>
    ${field("years", t("Years of practice", "अनुभव के वर्ष"), "number", v("years"), 'required min="0" max="70"')}
    ${field("paid_years", t("Of those, years of paid work", "उनमें सशुल्क काम के वर्ष"), "number", v("paid_years"), 'required min="0" max="70"')}
    ${pick("learned", t("Where did you learn?", "कहाँ सीखा?"), ["Family", "Guru or teacher", "Institute", "University", "Self-study"], v("learned") || (j.practice ? "Guru or teacher" : ""))}
    ${field("other", t("Other platforms you work on (it’s fine if you do)", "अन्य प्लेटफ़ॉर्म जहाँ काम करते हैं"), "text", v("other"), 'maxlength="120"')}
    ${field("hours_a_day", t("Hours you can give each day", "प्रतिदिन कितने घंटे?"), "number", v("hours_a_day"), 'required min="1" max="16"')}
    ${field("when", t("Which hours?", "कौन से घंटे?"), "text", v("when"), `required maxlength="160" placeholder="${t("Evenings, 6 to 10", "शाम 6 से 10")}"`)}
    ${field("device", t("Phone and internet", "फ़ोन और इंटरनेट"), "text", v("device"), `maxlength="40" placeholder="${t("Android, home Wi-Fi", "एंड्रॉइड, घर का वाई-फ़ाई")}"`)}
    ${field("heard", t("Who told you about us?", "हमारे बारे में किसने बताया?"), "text", v("heard"), 'maxlength="120"')}
    ${tick("adult", t("I am 18 or older.", "मेरी आयु 18 वर्ष या अधिक है।"))}</div>${save(t("Send application", "आवेदन भेजें"))}</form>`);
}

export const profileFields = (p, topics, more = {}) => `${field("name", t("Name customers see", "ग्राहकों को दिखने वाला नाम"), "text", p.name, 'required maxlength="80"')}
    ${field("rate", t("Rate, ₹ per minute", "दर, ₹ प्रति मिनट"), "number", p.rate ? p.rate / 100 : "", 'required min="5" max="500"')}
    <fieldset class="full p-set"><legend>${t("What do you help with most?", "आप किन विषयों में मदद करते हैं?")}</legend>${boxes("topics", topics, more.topics, (x) => t(...TOPIC[x]))}</fieldset>
    ${area("bio", t("About you, in 3 to 5 lines", "आपके बारे में, 3 से 5 पंक्तियाँ"), p.bio, 'required minlength="40" maxlength="1500"', 5)}
    ${area("method", t("Your method: chart style, dasha system, ayanamsa", "आपकी पद्धति: कुंडली शैली, दशा, अयनांश"), more.method, 'maxlength="300"', 2)}
    ${area("remedies", t("Remedies you usually suggest", "आप प्रायः कौन से उपाय बताते हैं"), more.remedies, 'maxlength="300"', 2)}
    ${field("avoid", t("Subjects you don’t take", "विषय जो आप नहीं लेते"), "text", more.avoid, 'maxlength="200"')}`;
export const readProfile = (f) => ({ name: f.elements.name.value, rate: Math.round(Number(f.elements.rate.value) * 100), topics: ticked(f, "topics"), bio: f.elements.bio.value, method: f.elements.method.value, remedies: f.elements.remedies.value, avoid: f.elements.avoid.value });

// Shrinks a photo of a document but keeps the writing readable.
async function documentPhoto(file) {
  const img = await globalThis.createImageBitmap(file), c = document.createElement("canvas");
  for (const [side, q] of [[1400, .8], [1200, .7], [1000, .6], [800, .5]]) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL("image/jpeg", q).split(",")[1];
    if (data.length < 260000) return data;
  }
  throw new Error(t("That photo is too large. Take it again a little closer.", "फ़ोटो बहुत बड़ी है। फिर से लें।"));
}

export function papersCard(j) {
  const p = j.papers, state = p && { sent: t("Sent. We’re checking them.", "भेज दिए। जाँच हो रही है।"), verified: t("Checked and accepted.", "जाँच पूरी, स्वीकृत।"), fix: t("Something needs fixing: ", "सुधार चाहिए: ") + esc(p.note) }[p.state];
  if (!j.storage) return card(t("PAN and payment details", "PAN और भुगतान विवरण"), `<p>${t("This opens once the owner finishes setting up secure storage. You’ll be told.", "सुरक्षित भंडारण तैयार होने पर यह खुलेगा। आपको बताया जाएगा।")}</p>`);
  const shot = (name, label) => `<label class="field">${label}<input type="file" name="${name}" accept="image/*" ${j.practice || p ? "" : "required"}></label>`;
  const form = `<form class="k-form" data-f="papers">${j.practice ? `<p class="k-alert">${t("Practice mode: use the sample details below. Don’t enter real papers here.", "अभ्यास मोड: नीचे के नमूना विवरण रखें। असली दस्तावेज़ न भरें।")}</p>` : `<p class="k-help">${t("These are encrypted. Only the people who check papers or send payouts can open them, and each time is recorded.", "ये एन्क्रिप्ट होते हैं। केवल जाँच या भुगतान करने वाले ही खोल सकते हैं, और हर बार दर्ज होता है।")}</p>`}<div class="form-grid">
    ${field("pan", "PAN", "text", j.practice ? "ABCDE1234F" : "", 'required maxlength="10" autocomplete="off" autocapitalize="characters"')}${field("gst", t("GST number, if you have one", "GST नंबर, यदि हो"), "text", "", 'maxlength="15" autocomplete="off"')}
    ${field("upi", t("UPI ID in your name", "आपके नाम की UPI ID"), "text", j.practice ? "newastro@samplebank" : "", 'maxlength="80" autocomplete="off" placeholder="name@bank"')}${field("account", t("Or bank account number", "या बैंक खाता संख्या"), "text", "", 'maxlength="24" autocomplete="off" inputmode="numeric"')}${field("ifsc", "IFSC", "text", "", 'maxlength="11" autocomplete="off"')}
    ${field("emergency", t("Emergency contact: name and number", "आपातकालीन संपर्क: नाम और नंबर"), "text", "", 'maxlength="120" autocomplete="off"')}
    ${shot("pan_photo", t("Photo of PAN card", "PAN कार्ड की फ़ोटो"))}${shot("address_photo", t("Address proof. If Aadhaar, use a masked copy (first 8 digits hidden)", "पते का प्रमाण। आधार हो तो मास्क की हुई प्रति दें (पहले 8 अंक छिपे)"))}${shot("selfie", t("A selfie, to match your ID", "पहचान मिलाने के लिए सेल्फ़ी"))}</div>${save(t("Send papers", "दस्तावेज़ भेजें"))}</form>`;
  return card(t("PAN and payment details", "PAN और भुगतान विवरण"), (p ? `<p><b>${state}</b></p><p class="k-help">PAN ${esc(p.hint.pan)} · ${esc(p.hint.pay)}</p>` : "") + (!p || p.state === "fix" ? form : `<details><summary>${t("Send new details", "नया विवरण भेजें")}</summary><p class="k-help">${t("They’re checked again, and payouts wait 48 hours after a change.", "फिर जाँच होगी और बदलाव के बाद भुगतान 48 घंटे रुकेगा।")}</p>${form}</details>`));
}

export function wirePapers(root, toast, done) {
  const f = root.querySelector('[data-f="papers"]');
  if (!f) return;
  submitting(f, async () => {
    const v = (k) => f.elements[k].value, send = { pan: v("pan"), gst: v("gst"), upi: v("upi"), account: v("account"), ifsc: v("ifsc"), emergency: v("emergency") };
    for (const k of ["pan_photo", "address_photo", "selfie"]) if (f.elements[k].files[0]) send[k] = await documentPhoto(f.elements[k].files[0]);
    await api("/join/papers", send);
    toast(t("Papers sent.", "दस्तावेज़ भेज दिए।"));
    await done();
  }, toast);
}

const intro = (j) => card(t("How joining works", "जुड़ने की प्रक्रिया"), `<ol class="c-rules"><li>${t("Send this short form. We check it and call you.", "यह छोटा फ़ॉर्म भेजें। हम जाँचकर फ़ोन करेंगे।")}</li><li>${t("Pass a phone round and a video round, where you read a chart.", "फ़ोन और वीडियो साक्षात्कार, जिसमें कुंडली पढ़नी होगी।")}</li><li>${t("Send your papers, sign the agreement and finish a short training.", "दस्तावेज़ दें, अनुबंध स्वीकारें और छोटा प्रशिक्षण पूरा करें।")}</li><li>${t(`Go live. You get ${j.share}% of what customers pay for each minute.`, `लाइव हों। हर मिनट के भुगतान का ${j.share}% आपका।`)}</li></ol><p class="k-help">${t("Joining is free. We never ask you to pay.", "जुड़ना निःशुल्क है। हम कभी पैसे नहीं माँगते।")}</p>`);

function body(j) {
  const s = j.stage, waiting = (h, p) => card(h, `<p>${p}</p>`);
  if (!s) return intro(j) + applyForm(j);
  const photo = card(t("Your photo", "आपकी फ़ोटो"), `<p class="k-help">${t("A clear face photo, alone, against a plain wall.", "साफ़ चेहरा, अकेले, सादी दीवार के सामने।")}</p><div data-photo></div>`);
  if (s === "fix") return `<p class="k-alert"><b>${t("Please fix this:", "कृपया यह सुधारें:")}</b> ${esc(j.note)}</p>` + photo + applyForm(j);
  if (s === "rejected") return waiting(t("Not this time", "इस बार नहीं"), `${esc(j.note)}<br>${t(`You can apply again after ${when(j.again)}.`, `आप ${when(j.again)} के बाद फिर आवेदन कर सकते हैं।`)}`) + (j.practice ? applyForm(j) : "");
  if (s === "check") return waiting(t("We have your application", "आपका आवेदन मिल गया"), t("Next, someone from our team looks through it. Add your photo now so we can move faster.", "अब हमारी टीम इसे देखेगी। जल्दी के लिए अभी फ़ोटो जोड़ें।")) + photo;
  if (s === "phone") return waiting(t("We’ll call you", "हम आपको फ़ोन करेंगे"), t(`Expect a 10-minute call on ${esc(j.form.phone)}. We’ll talk about your practice and how you speak with customers.`, `${esc(j.form.phone)} पर 10 मिनट की बात होगी, आपके काम और ग्राहकों से बातचीत के बारे में।`)) + photo;
  if (s === "video") return waiting(t("Next: your video round", "अगला: वीडियो साक्षात्कार"), t("About 25 minutes. You’ll read a chart, suggest a remedy and answer a practice chat. Fill in your profile below before the call.", "लगभग 25 मिनट। एक कुंडली पढ़नी है, उपाय बताना है और अभ्यास चैट करनी है। उससे पहले नीचे प्रोफ़ाइल भरें।")) +
    card(t("Your profile", "आपकी प्रोफ़ाइल"), `${j.details.topics ? `<p><b>${t("Saved. You can still change it.", "सहेजा गया। अभी भी बदल सकते हैं।")}</b></p>` : ""}<form class="k-form" data-f="profile"><div class="form-grid">${profileFields({ name: j.public_name || j.form.legal_name, rate: j.rate, bio: j.bio || (j.practice ? "I have practised for six years and like to give short, clear answers with one simple remedy." : "") }, j.topics, j.details.topics ? j.details : j.practice ? { topics: ["career"] } : {})}
      <label class="checkbox full"><input type="checkbox" name="free_ok" checked> <span>${t("I’ll take first-time customers on their free minutes. These minutes are unpaid.", "मैं पहली बार आए ग्राहकों की निःशुल्क चैट लूँगा/लूँगी। इन मिनटों का भुगतान नहीं होता।")}</span></label></div>${save(t("Save profile", "प्रोफ़ाइल सहेजें"))}</form>`) + photo;
  if (s === "papers") return waiting(t("You passed both rounds", "आप दोनों साक्षात्कार में सफल रहे"), t("Two things are left before training: your papers and the agreement.", "प्रशिक्षण से पहले दो काम बाकी हैं: दस्तावेज़ और अनुबंध।")) + papersCard(j) +
    card(t("Agreement", "अनुबंध"), j.agreed ? `<p><b>${t(`Signed on ${when(j.agreed)}.`, `${when(j.agreed)} को स्वीकार किया।`)}</b></p>` : `<ul class="c-rules">${j.agreement.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><form class="k-form" data-f="agree"><div class="form-grid">${field("signature", t("Type your full name to sign", "हस्ताक्षर के लिए पूरा नाम लिखें"), "text", "", 'required maxlength="80"')}${tick("agree", t("I have read this and agree to all of it.", "मैंने पढ़ लिया है और सब स्वीकार है।"))}</div>${save(t("Sign", "स्वीकार करें"))}</form>`);
  if (s === "training") return card(t("Training", "प्रशिक्षण"), j.lessons.map(([h, p]) => `<details class="p-lesson" open><summary>${esc(h)}</summary><p>${esc(p)}</p></details>`).join("")) +
    card(t("Quick check", "छोटी परीक्षा"), `<p class="k-help">${t("Get all six right to go live. Try as often as you like.", "लाइव होने के लिए छहों सही हों। जितनी बार चाहें प्रयास करें।")}</p><form class="k-form" data-f="quiz">${j.questions.map(([q, o], i) => `<fieldset class="p-set" data-q="${i}"><legend>${i + 1}. ${esc(q)}</legend>${o.map((x, n) => `<label class="p-radio"><input type="radio" name="q${i}" value="${n}" required><span>${esc(x)}</span></label>`).join("")}</fieldset>`).join("")}${save(t("Check my answers", "उत्तर जाँचें"))}</form>`);
  return waiting(s === "trial" ? t("You’re live on trial", "आप परीक्षण पर लाइव हैं") : t("You’re live", "आप लाइव हैं"), s === "trial" ? t(`Your first 10 chats are checked by our team. Done so far: ${j.done}.`, `पहली 10 चैट हमारी टीम जाँचेगी। अब तक: ${j.done}।`) : t("Your joining is complete.", "आपका जुड़ना पूरा हुआ।")) + `<div class="k-actions"><a class="k-button k-primary" href="/desk">${t("Open your desk", "डेस्क खोलें")}</a></div>`;
}

export const JOIN_VIEWS = {
  "/join": {
    title: () => [t("Sign up <span>as Astrologer</span>", "ज्योतिषी <span>बनें</span>"), t("Set your rate, choose your hours, get paid for each minute.", "अपनी दर रखें, समय चुनें, हर मिनट की कमाई पाएँ।")],
    async show({ root, toast, rerender }) {
      const m = await me();
      if (!m.user) { root.innerHTML = testNote(m) + intro({ share: m.share }) + signIn(t("Create an account to apply", "आवेदन के लिए खाता बनाएँ")); return; }
      const j = await api("/join");
      root.innerHTML = testNote(m) + (j.stage && !["fix", "rejected"].includes(j.stage) ? stepper(j.stage) : "") + body(j);
      const box = root.querySelector("[data-photo]"), form = (k) => root.querySelector(`[data-f="${k}"]`), top = async () => { await rerender(); globalThis.scrollTo(0, 0); };
      if (box) photoBox(box, { name: j.name, photo: j.photo }, toast);
      const a = form("apply"), p = form("profile"), g = form("agree"), q = form("quiz");
      if (a) submitting(a, async () => {
        const v = (k) => a.elements[k].value;
        await api("/apply", { ...Object.fromEntries(["legal_name", "phone", "city", "strongest", "learned", "other", "when", "device", "heard"].map((k) => [k, v(k)])), skills: ticked(a, "skills"), languages: ticked(a, "languages"), years: +v("years"), paid_years: +v("paid_years"), hours_a_day: +v("hours_a_day"), adult: a.elements.adult.checked });
        await top();
      }, toast);
      if (p) submitting(p, async () => { await api("/join/profile", { ...readProfile(p), free_ok: p.elements.free_ok.checked }); toast(t("Profile saved.", "प्रोफ़ाइल सहेजी गई।")); await rerender(); }, toast);
      if (g) submitting(g, async () => { await api("/join/agree", { signature: g.elements.signature.value, agree: g.elements.agree.checked }); await rerender(); }, toast);
      if (q) submitting(q, async () => {
        const r = await api("/join/quiz", { answers: j.questions.map((_, i) => +q.elements["q" + i].value) });
        if (!r.wrong.length) { await top(); return; }
        q.querySelectorAll("[data-q]").forEach((x) => x.classList.toggle("wrong", r.wrong.includes(+x.dataset.q)));
        toast(t(`${r.wrong.length} to look at again. They’re marked.`, `${r.wrong.length} फिर देखें। उन पर निशान है।`));
      }, toast);
      wirePapers(root, toast, rerender);
    },
  },
};
