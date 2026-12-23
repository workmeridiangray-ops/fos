// SPDX-License-Identifier: AGPL-3.0-only
// 78 cards: meanings and original line art. Text order: name|upright|reversed, English then Hindi.
import { t } from "/words.js";

const MAJOR = `The Fool|A fresh start is open. Take the first step without needing the whole map.|Look before you leap. Slow down and check what you’ve skipped.|मूर्ख|नई शुरुआत सामने है। पूरा रास्ता जाने बिना भी पहला कदम उठाएँ।|छलांग से पहले देखें। जो छूट गया है उसे जाँच लें।
The Magician|You already have the tools. Focus them on one thing.|Talent is scattered, or someone isn’t being straight. Check the facts.|जादूगर|साधन आपके पास हैं। उन्हें एक लक्ष्य पर लगाएँ।|क्षमता बिखरी है या कोई पूरी बात नहीं बता रहा। तथ्य जाँचें।
The High Priestess|Trust the quiet knowing. Not everything needs saying yet.|You’re drowning out your own instinct. Make room for silence.|महापुजारिन|भीतर की आवाज़ पर भरोसा रखें। अभी सब कहना ज़रूरी नहीं।|आप अपनी अंतरात्मा को अनसुना कर रहे हैं। थोड़ा मौन रखें।
The Empress|Growth, comfort and care. What you nurture will flourish.|You’re giving more than you receive. Tend to yourself too.|साम्राज्ञी|विकास, सुख और स्नेह। जिसे सींचेंगे वह फलेगा।|आप पाने से अधिक दे रहे हैं। अपना भी ध्यान रखें।
The Emperor|Structure helps now. Set the rule and keep it.|Control has gone too far, or is missing. Find the middle.|सम्राट|अभी अनुशासन काम आएगा। नियम बनाएँ और निभाएँ।|नियंत्रण बहुत अधिक है या बिल्कुल नहीं। संतुलन खोजें।
The Hierophant|Learn from a teacher or a tried method.|The usual way may not fit you. Question it kindly.|धर्मगुरु|किसी गुरु या आज़माए तरीके से सीखें।|प्रचलित रास्ता शायद आपके लिए न हो। विनम्रता से प्रश्न करें।
The Lovers|A choice made from the heart, and a bond that is honest.|Values are out of step. Talk about what each of you wants.|प्रेमी|दिल से किया चुनाव और सच्चा संबंध।|मूल्य मेल नहीं खा रहे। दोनों क्या चाहते हैं, इस पर बात करें।
The Chariot|Move forward with will. You can steer opposing pulls.|Pushing isn’t working. Choose the direction first.|रथ|संकल्प से आगे बढ़ें। विपरीत खिंचाव भी सँभल जाएगा।|ज़ोर लगाने से बात नहीं बन रही। पहले दिशा चुनें।
Strength|Patience is your power. Gentleness wins here.|Self-doubt is loud. You’ve handled harder things.|शक्ति|धैर्य ही आपकी ताकत है। यहाँ कोमलता जीतेगी।|आत्म-संदेह बढ़ा है। आप इससे कठिन समय सँभाल चुके हैं।
The Hermit|Step back and reflect. The answer comes in quiet.|Too much time alone. Let someone in.|साधु|थोड़ा रुककर सोचें। उत्तर शांति में मिलेगा।|अकेलापन अधिक हो गया है। किसी को पास आने दें।
Wheel of Fortune|Things are turning. Meet the change and use it.|A delay or repeat pattern. See what you can do differently.|भाग्य चक्र|समय बदल रहा है। बदलाव को अपनाएँ और उसका लाभ लें।|देरी या दोहराव है। देखें, इस बार क्या अलग कर सकते हैं।
Justice|Fairness and clear thinking. Own your part.|Something is unbalanced. Look at it honestly.|न्याय|निष्पक्षता और स्पष्ट सोच। अपनी ज़िम्मेदारी मानें।|कुछ असंतुलित है। उसे ईमानदारी से देखें।
The Hanged Man|Pause. A new angle changes everything.|You’ve waited long enough. Stop stalling.|लटका हुआ मनुष्य|ठहरें। नया नज़रिया सब बदल देगा।|काफ़ी प्रतीक्षा हो चुकी। अब टालना छोड़ें।
Death|One chapter is closing so another can begin. This is change, not physical death.|You’re holding on to something finished. Loosen your grip.|परिवर्तन (मृत्यु)|एक अध्याय समाप्त होकर नया शुरू हो रहा है। यह बदलाव है, शारीरिक मृत्यु नहीं।|जो पूरा हो चुका उसे पकड़े हैं। धीरे-धीरे छोड़ें।
Temperance|Blend, balance, go steadily.|Life is tilted to one side. Bring back moderation.|संयम|मेल, संतुलन और धीमी गति रखें।|जीवन एक ओर झुक गया है। संयम लौटाएँ।
The Devil|A habit or tie has more hold than it should. Name it.|The chain is loosening. Keep going.|बंधन (शैतान)|कोई आदत या बंधन हावी है। उसे पहचानें।|बंधन ढीला हो रहा है। आगे बढ़ते रहें।
The Tower|A sudden shake-up clears what wasn’t solid. Rebuild on truth.|You sense a change coming. Act early and gently.|मीनार|अचानक बदलाव कमज़ोर नींव हटाता है। सच पर फिर बनाएँ।|बदलाव का आभास है। समय रहते शांति से कदम उठाएँ।
The Star|Hope returns. Healing is under way.|Faith feels thin. Take one small, kind step.|तारा|आशा लौट रही है। सब धीरे-धीरे ठीक हो रहा है।|विश्वास कम लग रहा है। एक छोटा, नेक कदम उठाएँ।
The Moon|Things aren’t clear yet. Don’t decide from fear.|The fog lifts. What confused you starts to make sense.|चंद्रमा|अभी स्थिति साफ़ नहीं। डर में निर्णय न लें।|धुंध छँट रही है। उलझन समझ में आने लगी है।
The Sun|Warmth, success and plain good news.|Joy is there, only clouded. Look for what’s going right.|सूर्य|ऊर्जा, सफलता और अच्छी खबर।|खुशी है, बस बादलों में। जो ठीक चल रहा है उसे देखें।
Judgement|A wake-up call. Forgive, learn and rise.|You’re judging yourself too hard. Let the lesson be enough.|जागृति|जागने का समय। क्षमा करें, सीखें और आगे बढ़ें।|आप स्वयं पर कठोर हैं। सीख लेना ही काफ़ी है।
The World|Completion. Enjoy what you’ve finished.|Nearly there. One loose end needs closing.|संसार|कार्य पूर्ण हुआ। उपलब्धि का आनंद लें।|मंज़िल पास है। एक अधूरी बात पूरी करें।`;

const MINOR = {
  wands: `A spark of energy. Start it.|The idea is stuck. Rest, then try another way in.|ऊर्जा की चिंगारी। शुरू करें।|विचार अटका है। विश्राम कर दूसरा रास्ता आज़माएँ।
Plan ahead. The wider world is open to you.|Fear of leaving what’s familiar. Make a small plan.|आगे की योजना बनाएँ। दुनिया आपके लिए खुली है।|परिचित छोड़ने का डर है। छोटी योजना बनाएँ।
Your efforts are on their way back to you.|Delays. Check the plan, not your worth.|आपके प्रयास फल लाने वाले हैं।|देरी है। योजना जाँचें, अपनी योग्यता नहीं।
Celebration, home and good company.|Tension at home. A small kindness helps.|उत्सव, घर और अच्छा साथ।|घर में तनाव। छोटी-सी नरमी मदद करेगी।
Everyone is arguing at once. Pick what matters.|The quarrel is cooling. Let it.|सब एक साथ बहस में हैं। ज़रूरी बात चुनें।|झगड़ा शांत हो रहा है। होने दें।
Recognition for work well done.|Praise is slow. Know your own worth.|अच्छे काम की पहचान मिलेगी।|प्रशंसा देर से आएगी। अपना मूल्य पहचानें।
Stand your ground. You have the better position.|You’re tired of defending. Choose your battles.|डटे रहें। आपकी स्थिति मज़बूत है।|बचाव से थक गए हैं। लड़ाई सोचकर चुनें।
News and fast movement. Be ready.|Rushing causes mistakes. Take a breath.|समाचार और तेज़ गति। तैयार रहें।|जल्दबाज़ी से गलती होगी। साँस लें।
Nearly done. Hold on a little longer.|Your guard is always up. Rest is allowed.|काम लगभग पूरा है। थोड़ा और टिकें।|आप हमेशा सतर्क हैं। विश्राम भी ज़रूरी है।
You’re carrying too much. Hand something over.|You’re putting the load down. Good.|बोझ बहुत है। कुछ किसी को सौंपें।|आप बोझ उतार रहे हैं। यह अच्छा है।
A curious new interest or message.|Many ideas, little follow-through. Finish one.|नई रुचि या संदेश।|विचार बहुत, काम कम। एक पूरा करें।
Bold action and adventure.|Restless and hasty. Aim first.|साहस और रोमांच।|बेचैनी और जल्दबाज़ी। पहले लक्ष्य साधें।
Confidence and warmth that draw people in.|Comparing yourself dims your light. Stop.|आत्मविश्वास और अपनापन लोगों को खींचता है।|तुलना से आपकी चमक घटती है। इसे रोकें।
Lead with vision and let others help.|Too forceful. Listen before you direct.|दूरदृष्टि से नेतृत्व करें, दूसरों को साथ लें।|बहुत कठोर हैं। आदेश से पहले सुनें।`,
  cups: `New feeling: love, friendship or kindness.|Feelings held in. Care for yourself first.|नई भावना: प्रेम, मित्रता या करुणा।|भावनाएँ दबी हैं। पहले अपना ध्यान रखें।
A meeting of equals and mutual care.|Out of balance. Say what you need.|बराबरी का मेल और आपसी स्नेह।|संतुलन बिगड़ा है। अपनी ज़रूरत बताएँ।
Friends and shared joy.|Too much socialising, or feeling left out.|मित्र और साझा खुशी।|मेलजोल अधिक है या अकेलापन लग रहा है।
You’re missing an offer while looking elsewhere.|Interest is returning. Say yes to something.|ध्यान कहीं और है और प्रस्ताव छूट रहा है।|रुचि लौट रही है। किसी बात को हाँ कहें।
Grief over what’s lost. Some of it still stands.|You’re beginning to accept and heal.|खोए का दुख है, पर कुछ अब भी बचा है।|स्वीकार और उपचार शुरू हो रहा है।
Sweet memories, or someone from the past.|Stuck in the past. The present needs you.|मधुर यादें या पुराना परिचित।|अतीत में अटके हैं। वर्तमान को आपकी ज़रूरत है।
Many options, some only dreams. Get specific.|The fog clears and you can choose.|कई विकल्प, कुछ केवल सपने। स्पष्ट हों।|भ्रम हट रहा है, अब चुन सकते हैं।
Walking away from what no longer feeds you.|Unsure whether to stay or go. Be honest about why.|जो अब संतोष न दे उससे दूर जाना।|रुकें या जाएँ, दुविधा है। कारण ईमानदारी से देखें।
Contentment. A wish may come good.|Pleasure without fullness. Ask what’s missing.|संतोष। कोई इच्छा पूरी हो सकती है।|सुख है पर तृप्ति नहीं। सोचें क्या कमी है।
Harmony in family and love.|The picture isn’t perfect. Real talk helps.|परिवार और प्रेम में सामंजस्य।|सब आदर्श नहीं है। खुली बात मदद करेगी।
A tender message or creative idea.|Moods run high. Wait before you react.|कोमल संदेश या रचनात्मक विचार।|भावनाएँ तेज़ हैं। प्रतिक्रिया से पहले रुकें।
A romantic or heartfelt offer.|Lovely words. Check they’re matched by actions.|प्रेमपूर्ण या हार्दिक प्रस्ताव।|शब्द सुंदर हैं। देखें, कर्म भी वैसे हैं या नहीं।
Deep empathy. Trust your feelings.|You’re absorbing everyone’s emotions. Set a limit.|गहरी सहानुभूति। अपनी भावना पर भरोसा करें।|सबका भार ले रहे हैं। सीमा तय करें।
Calm in emotional weather.|Feelings are controlled or hidden. Let them speak.|भावनाओं के बीच शांति।|भावनाएँ दबाई जा रही हैं। उन्हें व्यक्त करें।`,
  swords: `Clarity. The truth cuts through.|Muddled thinking. Wait for the facts.|स्पष्टता। सच सामने आता है।|सोच उलझी है। तथ्यों की प्रतीक्षा करें।
You’re avoiding a choice. Take the blindfold off.|The deadlock breaks. Decide.|आप निर्णय टाल रहे हैं। आँखें खोलें।|गतिरोध टूट रहा है। निर्णय लें।
Heartache that needs to be felt.|The hurt is easing. Forgive at your pace.|दिल का दुख, जिसे महसूस करना ज़रूरी है।|पीड़ा घट रही है। अपनी गति से क्षमा करें।
Rest. Recovery is productive.|Restless or worn out. Truly stop.|विश्राम करें। स्वस्थ होना भी काम है।|बेचैनी या थकान है। सच में रुकें।
A win that costs too much. Let it go.|Ready to make peace.|महँगी जीत। जाने दें।|सुलह का समय है।
Moving to calmer water.|Leaving is hard, and baggage slows you.|शांत किनारे की ओर बढ़ना।|छोड़ना कठिन है, पुराना बोझ रोक रहा है।
Someone is hiding something. Be careful and fair.|The truth comes out. Come clean.|कोई कुछ छिपा रहा है। सावधान और निष्पक्ष रहें।|सच सामने आ रहा है। खुलकर कहें।
You feel trapped, yet the way out exists.|You see the exit. Take it.|फँसा महसूस होता है, पर रास्ता है।|रास्ता दिख रहा है। चल पड़ें।
Worry at night. Share it with someone you trust.|The worst of the worry is passing.|रात की चिंता। किसी भरोसेमंद से साझा करें।|चिंता का कठिन दौर बीत रहा है।
An ending that has hit bottom. It can only lift.|You’re recovering. Go gently.|एक अंत जो तल तक पहुँच चुका। अब उठान है।|आप सँभल रहे हैं। धीरे चलें।
Curious and watchful. Ask questions.|Gossip or hasty words. Check first.|जिज्ञासा और सतर्कता। प्रश्न पूछें।|अफ़वाह या जल्द बोले शब्द। पहले जाँचें।
Fast, direct and driven.|Charging in will hurt someone. Slow down.|तेज़, सीधा और दृढ़।|हड़बड़ी किसी को चोट देगी। धीमे हों।
Honest, clear and independent.|Sharp words from an old hurt. Soften.|ईमानदार, स्पष्ट और स्वतंत्र।|पुराने दर्द से कटु शब्द। नरम पड़ें।
Reason, fairness and good judgement.|Cold logic or misuse of power. Add heart.|तर्क, निष्पक्षता और विवेक।|रूखा तर्क या शक्ति का दुरुपयोग। हृदय भी जोड़ें।`,
  pentacles: `A solid opportunity in work or money.|A chance slips or needs more care.|काम या धन का ठोस अवसर।|अवसर छूट सकता है। अधिक ध्यान दें।
Juggling well. Stay flexible.|Too many balls in the air. Drop one.|कई काम सँभल रहे हैं। लचीले रहें।|काम बहुत हैं। एक छोड़ें।
Teamwork and skill bring results.|The team isn’t aligned. Agree on roles.|मिलकर और कौशल से काम बनेगा।|टीम में तालमेल नहीं। भूमिकाएँ तय करें।
Holding tight to feel safe.|Learning to loosen up, or spending too freely.|सुरक्षा के लिए कसकर पकड़ना।|पकड़ ढीली हो रही है या खर्च अधिक है।
A lean spell. Help is nearer than you think.|Things begin to recover.|तंगी का समय। मदद सोच से अधिक पास है।|स्थिति सुधरने लगी है।
Giving and receiving fairly.|Strings attached. Read the terms.|लेन-देन में न्याय।|मदद के साथ शर्तें हैं। ध्यान से देखें।
Patience. What you planted is growing.|Little return so far. Review where effort goes.|धैर्य रखें। बोया हुआ बढ़ रहा है।|फल कम है। मेहनत की दिशा जाँचें।
Practice makes you skilled.|Bored or cutting corners. Remember why you began.|अभ्यास से निपुणता आती है।|ऊब या लापरवाही। शुरुआत का कारण याद करें।
Comfort you earned yourself.|Overworking for appearances. Ease off.|अपनी मेहनत का सुख।|दिखावे के लिए अधिक काम। थोड़ा कम करें।
Lasting security and family roots.|Family or money friction. Talk early.|स्थायी सुरक्षा और परिवार की जड़ें।|परिवार या धन में मनमुटाव। जल्दी बात करें।
Study, a new skill or a first job.|Distracted. Set one small goal.|पढ़ाई, नया कौशल या पहली नौकरी।|ध्यान भटका है। एक छोटा लक्ष्य रखें।
Steady, reliable work.|Stuck in routine. Change one thing.|स्थिर और भरोसेमंद काम।|दिनचर्या में अटके हैं। एक चीज़ बदलें।
Practical care and a warm home.|Work and home compete. Look after yourself.|व्यावहारिक देखभाल और सुखी घर।|काम और घर में खींचतान। अपना ध्यान रखें।
Success built patiently.|Money matters too much right now. Widen the view.|धैर्य से बनी सफलता।|अभी धन पर ज़ोर अधिक है। नज़रिया बढ़ाएँ।`,
};
export const SUITS = {
  wands: ["Wands", "दंड", "energy and action", "ऊर्जा और कर्म"], cups: ["Cups", "प्याले", "feelings and relationships", "भावनाएँ और संबंध"],
  swords: ["Swords", "तलवार", "thoughts and decisions", "विचार और निर्णय"], pentacles: ["Pentacles", "सिक्के", "work, money and the body", "काम, धन और शरीर"],
};
const RANKS = "Ace,Two,Three,Four,Five,Six,Seven,Eight,Nine,Ten,Page,Knight,Queen,King".split(",");
const RANKS_HI = "इक्का,दो,तीन,चार,पाँच,छह,सात,आठ,नौ,दस,सेवक,योद्धा,रानी,राजा".split(",");
const ROMAN = "0,I,II,III,IV,V,VI,VII,VIII,IX,X,XI,XII,XIII,XIV,XV,XVI,XVII,XVIII,XIX,XX,XXI".split(",");

// Leaning when upright, for yes/no pulls: y, n or m (unclear). Reversed softens or flips it.
const LEAN = "yymyyyyyymymmmmnnymyyy" + "yyyynyymmnyyyy" + "yyymnymnyyyyyy" + "ynnmnynnnnmymm" + "ymymnyyyyyyyyy";

export const DECK = [
  ...MAJOR.split("\n").map((l, i) => { const [en, up, down, hi, upHi, downHi] = l.split("|"); return { id: i, major: i, numeral: ROMAN[i], name: () => t(en, hi), up: () => t(up, upHi), down: () => t(down, downHi) }; }),
  ...Object.entries(MINOR).flatMap(([suit, text], s) => text.split("\n").map((l, r) => {
    const [up, down, upHi, downHi] = l.split("|");
    return { id: 22 + s * 14 + r, suit, rank: r, numeral: r < 10 ? (r ? String(r + 1) : "A") : "", name: () => t(`${RANKS[r]} of ${SUITS[suit][0]}`, `${SUITS[suit][1]} ${r === 0 || r > 9 ? "का " : "के "}${RANKS_HI[r]}`.replace("का रानी", "की रानी")), up: () => t(up, upHi), down: () => t(down, downHi) };
  })),
].map((c) => ({ ...c, lean: LEAN[c.id] }));

// Line art on a 100 x 100 field, drawn for this deck.
const star = (x, y, r, n = 8, k = .38) => `<path d="M${Array.from({ length: n * 2 }, (_, i) => { const a = (Math.PI * i) / n - Math.PI / 2, q = i % 2 ? r * k : r; return `${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`; }).join("L")}Z"/>`;
const rays = (x, y, a, b, n, off = 0) => `<path d="${Array.from({ length: n }, (_, i) => { const q = (2 * Math.PI * i) / n + off; return `M${(x + a * Math.cos(q)).toFixed(1)} ${(y + a * Math.sin(q)).toFixed(1)}L${(x + b * Math.cos(q)).toFixed(1)} ${(y + b * Math.sin(q)).toFixed(1)}`; }).join("")}"/>`;
const ring = (x, y, r, c = "") => `<circle cx="${x}" cy="${y}" r="${r}" class="${c}"/>`;
const line = (d, c = "") => `<path d="${d}" class="${c}"/>`;
const endless = (y) => line(`M50 ${y}C42 ${y - 11} 28 ${y - 11} 28 ${y}S42 ${y + 11} 50 ${y}S72 ${y - 11} 72 ${y}S58 ${y + 11} 50 ${y}`);
const HEART = "M50 78C22 58 26 34 40 34C46 34 50 39 50 43C50 39 54 34 60 34C74 34 78 58 50 78Z";
const ART = [
  () => ring(72, 24, 10, "f") + rays(72, 24, 14, 19, 8) + line("M8 78H52L60 92M20 78V60M20 60L38 40M20 66L34 78") + line("M38 40C30 32 34 24 42 26C50 28 50 38 38 40Z", "h"),
  () => endless(22) + line("M50 38V90M42 46H58M44 90H56") + ring(50, 38, 4, "f") + line("M22 62C22 74 34 74 34 62ZM28 71V80M22 80H34M66 80L80 58M68 70L78 74") ,
  () => line("M20 24V84M30 24V84M16 24H34M16 84H34M70 24V84M80 24V84M66 24H84M66 84H84") + line("M56 36A17 17 0 1 0 56 68A21 21 0 0 1 56 36Z", "f"),
  () => line(HEART.replaceAll("78", "76"), "h") + ring(50, 50, 8) + line("M50 58V70M44 64H56") + line("M18 88C14 66 18 46 26 30M82 88C86 66 82 46 74 30M20 48L12 42M19 60L10 56M80 48L88 42M81 60L90 56") + star(50, 20, 8, 6),
  () => line("M26 40L20 20L36 30L50 14L64 30L80 20L74 40Z", "f") + line("M26 48H74V84H26ZM38 48V84M62 48V84M26 66H74"),
  () => line("M50 14V88M38 28H62M32 42H68M26 56H74") + ring(50, 14, 4, "f") + line("M22 74L34 88M34 74L22 88M66 74L78 88M78 74L66 88"),
  () => ring(37, 56, 22) + ring(63, 56, 22) + line("M50 66C41 59 42 50 47 50C49 50 50 52 50 53C50 52 51 50 53 50C58 50 59 59 50 66Z", "h") + rays(50, 18, 5, 12, 8) + ring(50, 18, 4, "f"),
  () => line("M22 36H78L72 62H28ZM30 36V20H70V36M22 20H78") + ring(32, 76, 12) + ring(68, 76, 12) + rays(32, 76, 0, 12, 6) + rays(68, 76, 0, 12, 6) + star(50, 49, 9, 8),
  () => endless(20) + line("M50 88C24 80 28 56 40 48C40 56 46 56 46 50C46 42 48 38 54 34C54 44 72 52 70 68C68 80 60 86 50 88Z", "h") + line("M50 82C40 78 42 68 50 62C58 68 60 78 50 82Z", "f"),
  () => line("M50 10V20M38 28L50 20L62 28ZM36 28H64V72H36ZM32 72H68V80H32ZM36 28L40 72M64 28L60 72") + line("M50 62C42 58 44 50 50 42C56 50 58 58 50 62Z", "h") + rays(50, 52, 24, 32, 12, .13),
  () => ring(50, 50, 38) + ring(50, 50, 28) + ring(50, 50, 7, "f") + rays(50, 50, 7, 38, 8) + star(50, 17, 4, 4) + star(83, 50, 4, 4) + star(50, 83, 4, 4) + star(17, 50, 4, 4),
  () => line("M50 14V86M34 86H66M20 28H80M20 28L10 56M20 28L30 56M80 28L70 56M80 28L90 56") + line("M8 56H32C32 68 8 68 8 56ZM68 56H92C92 68 68 68 68 56Z", "f") + ring(50, 14, 4, "h"),
  () => line("M14 14H86M22 14V88M78 14V88M50 14V34M50 34L38 58H62ZM50 34L64 46M42 58L50 72L58 58") + ring(50, 80, 8, "f") + rays(50, 80, 11, 16, 9),
  () => line("M30 88L66 16M66 16C44 8 22 18 14 40C28 26 44 24 62 26Z", "") + line("M66 88V62M66 74C56 74 54 66 54 62C62 62 66 66 66 74ZM66 68C76 68 78 60 78 56C70 56 66 60 66 68Z", "f") + line("M46 88H88"),
  () => line("M14 20H42C42 40 34 42 28 42S14 40 14 20ZM28 42V52M20 52H36M58 58H86C86 78 78 80 72 80S58 78 58 58ZM72 80V90M62 90H82") + line("M42 26C62 26 70 38 70 56M40 32C54 32 62 42 62 56", "h") + star(76, 22, 8, 6),
  () => ring(34, 60, 14) + ring(66, 60, 14) + line("M46 60H54M48 55H52M48 65H52") + line("M50 44C38 38 42 26 50 12C58 26 62 38 50 44Z", "h") + line("M20 74L14 90M80 74L86 90"),
  () => line("M36 88V40H64V88M32 40V30H40V36H46V30H54V36H60V30H68V40ZM46 60V50A4 4 0 0 1 54 50V60ZM28 88H72") + line("M78 8L58 30H68L52 54L82 24H70L86 8Z", "h") + line("M20 52L26 58M18 66L25 68M80 58L74 62"),
  () => star(50, 40, 28, 8) + star(18, 22, 6, 4) + star(82, 22, 6, 4) + star(18, 60, 5, 4) + star(82, 60, 5, 4) + line("M10 80C22 74 30 86 42 80S62 74 72 80S86 86 92 80M18 90C30 84 38 94 50 90S72 84 84 90"),
  () => line("M58 12A22 22 0 1 0 58 52A26 26 0 0 1 58 12Z", "f") + line("M8 84L28 62L44 84M56 84L74 60L92 84M50 92C46 82 54 78 50 68") + line("M76 24V32M84 36V44M72 44V50"),
  () => ring(50, 50, 18, "f") + rays(50, 50, 23, 40, 8) + rays(50, 50, 23, 32, 8, Math.PI / 8) + ring(50, 50, 10),
  () => line("M16 66L22 75L62 50L55 39ZM55 39L70 14C84 22 90 38 88 54L62 50Z", "f") + line("M38 60V84L45 78L52 84V54Z", "h") + line("M80 12L85 6M90 24L97 20M95 38H100M14 92H86"),
  () => line("M50 8C22 14 14 40 18 58C22 80 38 92 50 92S78 80 82 58C86 40 78 14 50 8Z") + line("M50 18C32 24 26 42 28 56C30 72 40 82 50 82S70 72 72 56C74 42 68 24 50 18Z") + ring(50, 50, 13, "f") + line("M37 50H63M50 37C42 44 42 56 50 63C58 56 58 44 50 37") + line("M42 6H58M42 94H58", "h"),
];
const PIP = {
  wands: line("M0 -13V13M0 -7C5 -8 6 -12 5 -13C1 -13 0 -10 0 -7M0 1C-5 0 -6 -4 -5 -5C-1 -5 0 -2 0 1") ,
  cups: line("M-9 -10H9C9 1 5 4 0 4S-9 1 -9 -10Z", "f") + line("M0 4V10M-6 11H6"),
  swords: line("M0 -14L3 -9V6H-3V-9Z", "f") + line("M-7 6H7M0 6V13"),
  pentacles: ring(0, 0, 10) + star(0, 0, 7, 5, .42),
};
const LAYOUT = [[[50, 50]], [[50, 28], [50, 72]], [[50, 22], [50, 50], [50, 78]], [[30, 28], [70, 28], [30, 72], [70, 72]], [[30, 25], [70, 25], [50, 50], [30, 75], [70, 75]], [[30, 22], [70, 22], [30, 50], [70, 50], [30, 78], [70, 78]],
  [[30, 20], [70, 20], [50, 35], [30, 50], [70, 50], [30, 80], [70, 80]], [[30, 16], [70, 16], [30, 39], [70, 39], [30, 62], [70, 62], [30, 85], [70, 85]], [[22, 22], [50, 22], [78, 22], [22, 50], [50, 50], [78, 50], [22, 78], [50, 78], [78, 78]], [[30, 13], [70, 13], [50, 26], [30, 39], [70, 39], [30, 62], [70, 62], [50, 75], [30, 88], [70, 88]]];
const COURT = [
  line("M36 30C36 14 64 14 64 30ZM32 30H68") + line("M62 20C72 14 76 6 74 2C66 6 62 12 62 20Z", "h"),
  line("M34 8H66V22C66 32 56 36 50 40C44 36 34 32 34 22Z", "f") + line("M50 8V38M34 20H66"),
  line("M32 34L28 12L41 22L50 8L59 22L72 12L68 34Z", "f") + ring(50, 27, 3, "h"),
  line("M28 34L22 10L36 20L42 6L50 18L58 6L64 20L78 10L72 34ZM28 34H72V40H28Z", "f") + ring(50, 28, 3, "h"),
];
function art(c) {
  if (c.suit === undefined) return ART[c.major]();
  if (c.rank > 9) return COURT[c.rank - 10] + `<g transform="translate(50 68) scale(1.9)">${PIP[c.suit]}</g>`;
  const s = c.rank === 0 ? 3 : c.rank < 4 ? 1.25 : c.rank < 6 ? 1 : .85;
  return LAYOUT[c.rank].map(([x, y]) => `<g transform="translate(${x} ${(50 + (y - 50) * 1.16).toFixed(1)}) scale(${s})">${PIP[c.suit]}</g>`).join("") + (c.rank === 0 ? rays(50, 50, 42, 48, 16) : "");
}
export const face = (c) => `<svg class="tc-svg" viewBox="0 0 140 230" aria-hidden="true"><rect x="1" y="1" width="138" height="228" rx="10" class="tc-paper"/><rect x="8" y="8" width="124" height="214" rx="5" class="tc-rule"/><text x="70" y="31" class="tc-num">${c.numeral}</text><g class="tc-art tc-${c.suit || "major"}" transform="translate(12 57) scale(1.16)">${art(c)}</g><text x="70" y="208" class="tc-name" ${t(c.name().length > 15, false) ? 'textLength="112" lengthAdjust="spacingAndGlyphs"' : ""}>${c.name()}</text></svg>`;
export const back = () => `<svg class="tc-svg" viewBox="0 0 140 230" aria-hidden="true"><rect x="1" y="1" width="138" height="228" rx="10" class="tc-dark"/><rect x="9" y="9" width="122" height="212" rx="5" class="tc-rule"/><g class="tc-art tc-back" transform="translate(20 65)">${ring(50, 50, 40)}${rays(50, 50, 26, 40, 16)}<path d="M50 74C32 66 36 50 44 44C44 50 48 50 48 46C48 38 50 34 54 30C54 40 66 46 64 58C62 68 57 73 50 74Z" class="h"/></g></svg>`;
