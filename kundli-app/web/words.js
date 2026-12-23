// SPDX-License-Identifier: AGPL-3.0-only
// English and Hindi names, in the index order used by the server.
let lang = "en";
try { lang = localStorage.getItem("fos-lang") === "hi" ? "hi" : "en"; } catch { /* storage blocked */ }
export const getLang = () => lang;
export function setLang(v) {
  lang = v;
  try { localStorage.setItem("fos-lang", v); } catch { /* storage blocked */ }
}
export const t = (en, hi) => (lang === "hi" ? hi : en);
const list = (en, hi) => { const a = en.split(","), b = hi.split(","); return (i) => t(a[i], b[i]); };
export const sign = list("Aries,Taurus,Gemini,Cancer,Leo,Virgo,Libra,Scorpio,Sagittarius,Capricorn,Aquarius,Pisces", "मेष,वृषभ,मिथुन,कर्क,सिंह,कन्या,तुला,वृश्चिक,धनु,मकर,कुंभ,मीन");
export const rashi = list("Mesha,Vrishabha,Mithuna,Karka,Simha,Kanya,Tula,Vrishchika,Dhanu,Makara,Kumbha,Meena", "मेष,वृषभ,मिथुन,कर्क,सिंह,कन्या,तुला,वृश्चिक,धनु,मकर,कुंभ,मीन");
export const nakshatra = list("Ashwini,Bharani,Krittika,Rohini,Mrigashira,Ardra,Punarvasu,Pushya,Ashlesha,Magha,Purva Phalguni,Uttara Phalguni,Hasta,Chitra,Swati,Vishakha,Anuradha,Jyeshtha,Mula,Purva Ashadha,Uttara Ashadha,Shravana,Dhanishta,Shatabhisha,Purva Bhadrapada,Uttara Bhadrapada,Revati", "अश्विनी,भरणी,कृत्तिका,रोहिणी,मृगशिरा,आर्द्रा,पुनर्वसु,पुष्य,आश्लेषा,मघा,पूर्वा फाल्गुनी,उत्तरा फाल्गुनी,हस्त,चित्रा,स्वाति,विशाखा,अनुराधा,ज्येष्ठा,मूल,पूर्वाषाढ़ा,उत्तराषाढ़ा,श्रवण,धनिष्ठा,शतभिषा,पूर्वा भाद्रपद,उत्तरा भाद्रपद,रेवती");
const tithis = list("Pratipada,Dwitiya,Tritiya,Chaturthi,Panchami,Shashthi,Saptami,Ashtami,Navami,Dashami,Ekadashi,Dwadashi,Trayodashi,Chaturdashi", "प्रतिपदा,द्वितीया,तृतीया,चतुर्थी,पंचमी,षष्ठी,सप्तमी,अष्टमी,नवमी,दशमी,एकादशी,द्वादशी,त्रयोदशी,चतुर्दशी");
export const paksha = (i) => (i < 15 ? t("Shukla", "शुक्ल") : t("Krishna", "कृष्ण"));
export const tithi = (i) => (i === 14 ? t("Purnima", "पूर्णिमा") : i === 29 ? t("Amavasya", "अमावस्या") : `${paksha(i)} ${tithis(i % 15)}`);
export const yoga = list("Vishkambha,Priti,Ayushman,Saubhagya,Shobhana,Atiganda,Sukarma,Dhriti,Shula,Ganda,Vriddhi,Dhruva,Vyaghata,Harshana,Vajra,Siddhi,Vyatipata,Variyan,Parigha,Shiva,Siddha,Sadhya,Shubha,Shukla,Brahma,Indra,Vaidhriti", "विष्कुंभ,प्रीति,आयुष्मान,सौभाग्य,शोभन,अतिगंड,सुकर्मा,धृति,शूल,गंड,वृद्धि,ध्रुव,व्याघात,हर्षण,वज्र,सिद्धि,व्यतीपात,वरीयान,परिघ,शिव,सिद्ध,साध्य,शुभ,शुक्ल,ब्रह्म,इंद्र,वैधृति");
const moving = list("Bava,Balava,Kaulava,Taitila,Gara,Vanija,Vishti (Bhadra)", "बव,बालव,कौलव,तैतिल,गर,वणिज,विष्टि (भद्रा)");
const fixed = list("Shakuni,Chatushpada,Naga", "शकुनि,चतुष्पद,नाग");
export const karana = (i) => (i === 0 ? t("Kimstughna", "किंस्तुघ्न") : i > 56 ? fixed(i - 57) : moving((i - 1) % 7));
export const month = list("Chaitra,Vaishakha,Jyeshtha,Ashadha,Shravana,Bhadrapada,Ashwina,Kartika,Margashirsha,Pausha,Magha,Phalguna", "चैत्र,वैशाख,ज्येष्ठ,आषाढ़,श्रावण,भाद्रपद,आश्विन,कार्तिक,मार्गशीर्ष,पौष,माघ,फाल्गुन");
export const weekday = list("Sunday,Monday,Tuesday,Wednesday,Thursday,Friday,Saturday", "रविवार,सोमवार,मंगलवार,बुधवार,गुरुवार,शुक्रवार,शनिवार");
const planets = { Sun: "सूर्य", Moon: "चंद्र", Mars: "मंगल", Mercury: "बुध", Jupiter: "गुरु", Venus: "शुक्र", Saturn: "शनि", Rahu: "राहु", Ketu: "केतु" };
export const planet = (n) => t(n, planets[n]);
export const LORDS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const LETTERS = "Chu Che Cho La|Li Lu Le Lo|A I U E|O Va Vi Vu|Ve Vo Ka Ki|Ku Gha Nga Chha|Ke Ko Ha Hi|Hu He Ho Da|Di Du De Do|Ma Mi Mu Me|Mo Ta Ti Tu|Te To Pa Pi|Pu Sha Na Tha|Pe Po Ra Ri|Ru Re Ro Ta|Ti Tu Te To|Na Ni Nu Ne|No Ya Yi Yu|Ye Yo Bha Bhi|Bhu Dha Pha Dha|Bhe Bho Ja Ji|Khi Khu Khe Kho|Ga Gi Gu Ge|Go Sa Si Su|Se So Da Di|Du Tha Jha Na|De Do Cha Chi".split("|").map((r) => r.split(" "));
const LETTERS_HI = "चू चे चो ला|ली लू ले लो|अ ई उ ए|ओ वा वी वू|वे वो का की|कू घ ङ छ|के को हा ही|हू हे हो डा|डी डू डे डो|मा मी मू मे|मो टा टी टू|टे टो पा पी|पू ष ण ठ|पे पो रा री|रू रे रो ता|ती तू ते तो|ना नी नू ने|नो या यी यू|ये यो भा भी|भू धा फा ढा|भे भो जा जी|खी खू खे खो|गा गी गू गे|गो सा सी सू|से सो दा दी|दू थ झ ञ|दे दो चा ची".split("|").map((r) => r.split(" "));
export const letters = (n) => LETTERS[n].map((l, i) => [l, LETTERS_HI[n][i]]);
export const CHOGHADIYA = {
  amrit: [1, "Amrit", "अमृत", "Best", "सर्वोत्तम"], shubh: [1, "Shubh", "शुभ", "Good", "शुभ"], labh: [1, "Labh", "लाभ", "Gain", "लाभदायक"],
  char: [1, "Char", "चर", "Travel, neutral", "यात्रा, सामान्य"], rog: [0, "Rog", "रोग", "Avoid", "टालें"], kaal: [0, "Kaal", "काल", "Avoid", "टालें"], udveg: [0, "Udveg", "उद्वेग", "Avoid", "टालें"],
};
export const DAYS = {
  ekadashi: ["Ekadashi", "एकादशी"], purnima: ["Purnima", "पूर्णिमा"], amavasya: ["Amavasya", "अमावस्या"], pradosh: ["Pradosh Vrat", "प्रदोष व्रत"],
  sankashti: ["Sankashti Chaturthi", "संकष्टी चतुर्थी"], shivaratri: ["Masik Shivaratri", "मासिक शिवरात्रि"], gudi_padwa: ["Gudi Padwa, Ugadi, Chaitra Navratri begins", "गुड़ी पड़वा, उगादि, चैत्र नवरात्रि प्रारंभ"],
  ram_navami: ["Ram Navami", "राम नवमी"], hanuman_jayanti: ["Hanuman Jayanti", "हनुमान जयंती"], akshaya_tritiya: ["Akshaya Tritiya", "अक्षय तृतीया"], guru_purnima: ["Guru Purnima", "गुरु पूर्णिमा"],
  nag_panchami: ["Nag Panchami", "नाग पंचमी"], raksha_bandhan: ["Raksha Bandhan", "रक्षा बंधन"], janmashtami: ["Janmashtami", "जन्माष्टमी"], ganesh_chaturthi: ["Ganesh Chaturthi", "गणेश चतुर्थी"],
  navratri: ["Sharad Navratri begins", "शारदीय नवरात्रि प्रारंभ"], dussehra: ["Dussehra", "दशहरा"], karwa_chauth: ["Karwa Chauth", "करवा चौथ"], dhanteras: ["Dhanteras", "धनतेरस"], diwali: ["Diwali", "दिवाली"],
  bhai_dooj: ["Bhai Dooj", "भाई दूज"], basant_panchami: ["Basant Panchami", "बसंत पंचमी"], maha_shivaratri: ["Maha Shivaratri", "महाशिवरात्रि"], holika_dahan: ["Holika Dahan", "होलिका दहन"], holi: ["Holi", "होली"], makar_sankranti: ["Makar Sankranti", "मकर संक्रांति"],
};
export const KOOTAS = {
  varna: ["Varna", "वर्ण", "Outlook and duty", "कर्म और स्वभाव"], vashya: ["Vashya", "वश्य", "Mutual pull", "आपसी आकर्षण"], tara: ["Tara", "तारा", "Wellbeing", "कुशलता"], yoni: ["Yoni", "योनि", "Intimacy", "निकटता"],
  maitri: ["Graha Maitri", "ग्रह मैत्री", "Friendship of Moon lords", "राशि स्वामियों की मित्रता"], gana: ["Gana", "गण", "Temperament", "प्रकृति"], bhakoot: ["Bhakoot", "भकूट", "Family and prosperity", "परिवार और समृद्धि"], nadi: ["Nadi", "नाड़ी", "Constitution and children", "स्वास्थ्य और संतान"],
};
export const NUMBERS = {
  1: ["Sun", "Leadership, independence, drive", "नेतृत्व, स्वतंत्रता, ऊर्जा"], 2: ["Moon", "Sensitivity, partnership, imagination", "संवेदनशीलता, साझेदारी, कल्पना"], 3: ["Jupiter", "Learning, optimism, guidance", "ज्ञान, आशावाद, मार्गदर्शन"],
  4: ["Rahu", "Unusual thinking, hard work, systems", "अलग सोच, परिश्रम, व्यवस्था"], 5: ["Mercury", "Communication, trade, quickness", "संवाद, व्यापार, चपलता"], 6: ["Venus", "Beauty, care, relationships", "सौंदर्य, देखभाल, संबंध"],
  7: ["Ketu", "Reflection, research, spirituality", "चिंतन, शोध, अध्यात्म"], 8: ["Saturn", "Patience, discipline, endurance", "धैर्य, अनुशासन, सहनशीलता"], 9: ["Mars", "Courage, action, generosity", "साहस, कर्म, उदारता"],
};
