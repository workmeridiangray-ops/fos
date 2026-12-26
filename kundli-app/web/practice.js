// SPDX-License-Identifier: AGPL-3.0-only
// Practice mode: try every side of the site with made-up people.
/* global document */
import { t } from "/words.js";
import { icon } from "/shell.js";
import { api, card, me } from "/consult.js";

const ROLES = () => [["customer", t("Customer", "ग्राहक"), "/consult"], ["applicant", t("Applicant", "आवेदक"), "/join"], ["astrologer", t("Astrologer", "ज्योतिषी"), "/desk"], ["admin", t("Owner", "मालिक"), "/admin"]];
export async function be(role, href) {
  await api("/practice", { role });
  const a = document.createElement("a");
  a.href = href; document.body.append(a); a.click(); a.remove();
}
export function practiceBar(box, role) {
  box.hidden = false;
  box.innerHTML = `<span>${t("Practice", "अभ्यास")}</span>${ROLES().map(([k, l]) => `<button type="button" data-r="${k}" aria-pressed="${k === role}">${l}</button>`).join("")}<a href="/practice">${t("Checklist", "सूची")}</a><button type="button" class="x" data-r="leave">${t("Leave", "बाहर निकलें")}</button>`;
  box.querySelectorAll("[data-r]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { await be(b.dataset.r, b.dataset.r === "leave" ? "/" : ROLES().find(([k]) => k === b.dataset.r)[2]); } catch { b.disabled = false; } }));
}
const STEPS = () => [
  ["customer", t("As a customer", "ग्राहक के रूप में"), [
    ["/consult", t("Type a problem and see who is suggested", "समस्या लिखें और सुझाव देखें")], ["/consult", t("Open Meera Joshi, fill the form and chat. Watch the timer and the charge", "मीरा जोशी से चैट करें, समय और शुल्क देखें")],
    ["/wallet", t("Add test money and check your wallet", "परीक्षण राशि जोड़ें और वॉलेट देखें")], ["/my-chats", t("Read the message she sent after your chat", "चैट के बाद आया संदेश पढ़ें")], ["/help", t("Ask for help", "सहायता माँगें")]]],
  ["applicant", t("As a new astrologer", "नए ज्योतिषी के रूप में"), [
    ["/join", t("Send the application. Then switch to Owner and move it forward, and come back for each step", "आवेदन भेजें, फिर मालिक बनकर आगे बढ़ाएँ और हर कदम पर लौटें")]]],
  ["astrologer", t("As an astrologer", "ज्योतिषी के रूप में"), [
    ["/desk", t("Go online. A sample customer asks within a few seconds. Accept and reply", "ऑनलाइन हों, कुछ सेकंड में नमूना ग्राहक आएगा। स्वीकारें और उत्तर दें")], ["/desk?tab=customers", t("Open Asha, add a note and a reminder", "आशा को खोलें, नोट और याद जोड़ें")],
    ["/desk?tab=earnings", t("See the statement for each chat", "हर चैट का विवरण देखें")], ["/desk?tab=profile", t("Set your hours and an offer, and ask for a rate change", "समय और ऑफ़र रखें, दर बदलने का अनुरोध करें")]]],
  ["admin", t("As the owner", "मालिक के रूप में"), [
    ["/admin", t("See what’s waiting", "प्रतीक्षा में क्या है देखें")], ["/admin?tab=applicants", t("Move Rohan Das through his video round and check Geeta Pillai’s papers", "रोहन दास का वीडियो राउंड और गीता पिल्लई के दस्तावेज़ जाँचें")],
    ["/admin?tab=astrologers", t("Approve a profile change and answer an appeal", "प्रोफ़ाइल बदलाव स्वीकृत करें और अपील का उत्तर दें")], ["/admin?tab=quality", t("Read a complaint and refund it", "शिकायत पढ़ें और राशि लौटाएँ")],
    ["/admin?tab=money", t("Pay an astrologer and download the Tally file", "ज्योतिषी को भुगतान करें और Tally फ़ाइल लें")], ["/admin?tab=rota", t("Find the hours with nobody online", "खाली घंटे देखें")]]],
];
export const PRACTICE_VIEWS = {
  "/practice": {
    title: () => [t("Try <span>everything</span>", "सब कुछ <span>आज़माएँ</span>"), t("A private copy of the site with made-up people. No real money, and nobody else can see it.", "काल्पनिक लोगों वाली निजी प्रति। असली पैसा नहीं, और कोई और नहीं देख सकता।")],
    async show({ root, toast }) {
      const m = await me();
      root.innerHTML = (m.practice ? "" : card("", `<div class="c-center"><p>${t("Pick any step below to start. A bar at the top lets you switch between customer, astrologer and owner at any time. Your copy is cleared after 3 hours without use, or when the server restarts.", "शुरू करने के लिए कोई कदम चुनें। ऊपर की पट्टी से कभी भी ग्राहक, ज्योतिषी या मालिक बन सकते हैं।")}</p></div>`)) +
        STEPS().map(([role, h, list]) => card(h, `<ul class="p-try">${list.map(([href, l]) => `<li><button type="button" data-r="${role}" data-h="${href}"><span>${l}</span>${icon("arrow", 18)}</button></li>`).join("")}</ul>`)).join("");
      root.querySelectorAll("[data-h]").forEach((b) => (b.onclick = async () => { b.disabled = true; try { await be(b.dataset.r, b.dataset.h); } catch (err) { toast(err.message); b.disabled = false; } }));
    },
  },
};
