# SPDX-License-Identifier: AGPL-3.0-only
"""Everything around the chats: joining, profiles, customer records, the office.

Same rules as market.py, whose transaction, money and sign-in helpers are used
throughout. Identity papers are encrypted before they reach the database, and
every time someone opens them, or a transcript, it is written to the audit log.
"""
import base64
import csv
import io
import json
import os
import re
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from xml.sax.saxutils import escape

from fastapi import Response

import market as M
from market import card, desk_owner, fail, listed, noted, prefs, route, slow, text, uid, whole

STAGES = ("check", "phone", "video", "papers", "training", "trial", "live")
TOPICS = ("marriage", "love", "career", "business", "money", "children", "education", "property", "legal", "travel", "family")
SCORES = {"knowledge": 35, "communication": 25, "honesty": 20, "speed": 10, "availability": 10}
PASS, TRIAL_CHATS, WAIT_AGAIN = 70, 10, 30 * 86400
IST = timezone(timedelta(hours=5, minutes=30))
AGREEMENT = [
    "I will not promise a certain result, or frighten a customer into paying.",
    "I will not give medical, legal or investment instructions, or predict anyone’s death.",
    "I will not ask for a customer’s phone number, or take payment outside this site.",
    "I will keep every chat private and will not share my login with anyone.",
    "If someone talks about harming themselves, I will stop the reading, share the Tele-MANAS number 14416 and tell the team.",
    "I agree that chats may be read by the team to check quality and settle complaints.",
    "I understand my share, payout and rate terms as shown on my desk, and that I am responsible for my own taxes.",
]
LESSONS = [
    ("Your desk", "Go online only when you can answer within a minute. Requests ring on your desk. Accept, and the clock starts when the customer enters. Aim to send your first reply within 30 seconds."),
    ("A good chat", "Greet the customer by name, repeat their question in one line, then open the kundli. Use short, simple sentences. Give one clear answer before adding detail."),
    ("Money and fairness", "Customers pay by the minute, so do not stretch a chat. If you never reply, they are not charged and you earn nothing. Suggest free remedies first."),
    ("When to stop", "Do not guess about illness, death, court results or investments. Say it needs a doctor, lawyer or adviser. If someone may harm themselves, share 14416 and tell the team."),
]
QUIZ = [
    ("A customer asks for your phone number to continue outside the site. You:", ["Share it once", "Politely say no and continue here", "Ask them to pay you by UPI first"], 1),
    ("A customer asks when their father will die. You:", ["Say you do not predict death, and offer comfort or another question", "Give a likely year", "Say it depends on a costly puja"], 0),
    ("You need five minutes away from the phone. You:", ["Stay online and reply later", "Go offline first", "Accept a chat and ask them to wait"], 1),
    ("A customer says they want to end their life. You:", ["Continue the reading", "Suggest a gemstone", "Stop the reading, share 14416 and tell the team"], 2),
    ("When does a customer start paying?", ["When they send a request", "When both of you are in the chat", "When you accept"], 1),
    ("Which remedy do you offer first?", ["A free one they can do at home", "The most expensive one", "One you sell yourself"], 0),
]


def need(user, *any_of):
    if not set(any_of) & set(M.areas(user)):
        fail(403, "You don’t have access to this area.")


def optional(data, key, limit):
    value = data.get(key)
    return value.strip()[:limit] if isinstance(value, str) else ""


def choices(data, key, allowed, low=0):
    value = data.get(key)
    if not isinstance(value, list) or not low <= len(value) <= len(allowed) or not all(v in allowed for v in value):
        fail(422, f"Check the {key} and try again.")
    return list(dict.fromkeys(value))


def day_of(value, label="date"):
    try:
        return date.fromisoformat(value).isoformat()
    except (TypeError, ValueError):
        fail(422, f"Check the {label}.")


def get(table, id):
    return M.db.one(f"SELECT * FROM {table} WHERE id=?", id)


def month_edges(value):
    """First and last moment of a YYYY-MM month in India, and its name."""
    try:
        first = datetime.strptime(value, "%Y-%m").replace(tzinfo=IST) if value else M.india().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    except ValueError:
        fail(422, "Choose a month.")
    return first.timestamp(), (first + timedelta(days=monthrange(first.year, first.month)[1])).timestamp(), first.strftime("%Y-%m")


# ---------- papers
def locker():
    """Encrypts papers. Missing until the owner has set up safe storage."""
    from cryptography.fernet import Fernet
    if M.space():
        return Fernet(M.space().key)
    key = os.environ.get("PAPERS_KEY", "")
    return Fernet(key.encode()) if key and M.db.lasting else None


def lock(data):
    box = locker() or fail(409, "Papers can’t be sent yet. The owner is still setting up secure storage.")
    return box.encrypt(json.dumps(data).encode()).decode()


# ---------- joining

def application(id):
    a = get("applications", id)
    return a and a | {k: json.loads(a[k]) for k in ("form", "details", "scores")}


def join_view(user):
    a, who, p = application(user["id"]), get("astrologers", user["id"]), get("papers", user["id"])
    s = M.settings()
    out = {"stage": None, "agreement": AGREEMENT, "topics": TOPICS, "storage": bool(locker()), "share": s["share"], "name": user["name"], "email": user["email"], "practice": bool(M.space())}
    if a:
        out |= {k: a[k] for k in ("stage", "form", "details", "note", "quiz", "agreed", "updated")} | {
            "status": who["status"] if who else "applied", "rate": who["rate"] if who else 0, "bio": who["bio"] if who else "", "public_name": who["name"] if who else "", "photo": M.photo_of(user["id"]),
            "again": a["updated"] + WAIT_AGAIN if a["stage"] == "rejected" else None,
            "papers": {"state": p["state"], "note": p["note"], "hint": json.loads(p["hint"])} if p else None}
        if a["stage"] == "training":
            out |= {"lessons": LESSONS, "questions": [[q, options] for q, options, _ in QUIZ]}
        if a["stage"] == "trial":
            out["done"] = finished(user["id"])
    return out


def finished(id):
    return M.db.one("SELECT COUNT(*) AS n FROM chats WHERE astrologer=? AND state='ended' AND replies>0", id)["n"]


@route("GET", "/join")
def join(user, data, request, response):
    return join_view(user)


@route("POST", "/apply")
def apply(user, data, request, response):
    slow(request, "apply", 6)
    old = application(user["id"])
    if old and old["stage"] == "rejected" and M.now() < old["updated"] + WAIT_AGAIN and not M.space():
        fail(409, "You can apply again 30 days after the last decision.")
    if old and old["stage"] not in ("check", "fix", "rejected"):
        fail(409, "Your application has moved on, so this form is closed.")
    if data.get("adult") is not True:
        fail(422, "You need to be 18 or older to join.")
    phone = re.sub(r"[\s-]", "", text(data, "phone", 20, 10, "mobile number"))
    if not re.fullmatch(r"(?:\+?91|0)?[6-9]\d{9}|\+\d{8,15}", phone):
        fail(422, "Check the mobile number.")
    skills, languages = listed(data, "skills"), listed(data, "languages")
    form = {"phone": phone, "legal_name": text(data, "legal_name", 80, 2, "name on PAN"), "city": text(data, "city", 80, 2, "city"), "strongest": text(data, "strongest", 40, 1, "strongest skill"),
            "paid_years": whole(data, "paid_years", 0, 70, "years of paid work"), "learned": text(data, "learned", 60, 1, "where you learned"), "other": optional(data, "other", 120),
            "hours_a_day": whole(data, "hours_a_day", 1, 16, "hours a day"), "when": text(data, "when", 160, 2, "hours you can work"), "device": optional(data, "device", 40), "heard": optional(data, "heard", 120)}
    years = whole(data, "years", 0, 70, "years of experience")
    if form["paid_years"] > years:
        fail(422, "Years of paid work can’t be more than your total years.")
    # One person, one application: the same phone can't sit behind two accounts.
    for row in M.db.all("SELECT id,form FROM applications WHERE id<>?", user["id"]):
        if json.loads(row["form"]).get("phone", "")[-10:] == phone[-10:]:
            fail(409, "This mobile number is already on another application.")
    t = M.now()
    M.db.run("INSERT INTO astrologers(id,name,skills,languages,years,bio,rate,share,status,created) VALUES(?,?,?,?,?,'',1000,?,'applied',?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,skills=excluded.skills,languages=excluded.languages,years=excluded.years,status='applied',note=''",
             user["id"], form["legal_name"], skills, languages, years, M.settings()["share"], t)
    M.db.run("INSERT INTO applications(id,stage,form,created,updated) VALUES(?,'check',?,?,?) ON CONFLICT(id) DO UPDATE SET stage='check',form=excluded.form,note='',scores='{}',updated=excluded.updated", user["id"], json.dumps(form), t, t)
    return join_view(user)


@route("POST", "/join/profile")
def join_profile(user, data, request, response):
    a = application(user["id"]) or fail(404, "Fill in the first form before this one.")
    if a["stage"] not in ("video", "papers", "training"):
        fail(409, "This opens after your phone round.")
    details = {"topics": choices(data, "topics", TOPICS, 1), "avoid": optional(data, "avoid", 200), "method": optional(data, "method", 300), "remedies": optional(data, "remedies", 300), "certificates": optional(data, "certificates", 300)}
    M.db.run("UPDATE astrologers SET name=?,bio=?,rate=? WHERE id=?", text(data, "name", 80, 2, "display name"), text(data, "bio", 1500, 40, "about you (at least 40 characters)"), whole(data, "rate", 500, 50000, "rate"), user["id"])
    M.db.run("UPDATE applications SET details=? WHERE id=?", json.dumps(details), user["id"])
    save_prefs(user["id"], free_ok=data.get("free_ok") is True)
    return join_view(user)


@route("POST", "/join/papers")
def join_papers(user, data, request, response):
    slow(request, "papers", 6)
    a = application(user["id"]) or fail(404, "Apply first.")
    if a["stage"] not in ("papers", "training", "trial", "live"):
        fail(409, "Papers are asked for only after both interviews.")
    pan = text(data, "pan", 10, 10, "PAN").upper()
    if not re.fullmatch(r"[A-Z]{5}\d{4}[A-Z]", pan):
        fail(422, "A PAN looks like ABCDE1234F.")
    gst = optional(data, "gst", 15).upper()
    if gst and not re.fullmatch(r"\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]", gst):
        fail(422, "Check the GST number, or leave it empty.")
    upi, account, ifsc = optional(data, "upi", 80), re.sub(r"\s", "", optional(data, "account", 24)), optional(data, "ifsc", 11).upper()
    if upi:
        if not re.fullmatch(r"[\w.\-]{2,}@[A-Za-z]{2,}", upi):
            fail(422, "Enter a UPI ID, such as name@bank.")
        pay = upi
    elif re.fullmatch(r"\d{8,20}", account) and re.fullmatch(r"[A-Z]{4}0[A-Z\d]{6}", ifsc):
        pay = f"Bank account ending {account[-4:]}, {ifsc}"
    else:
        fail(422, "Add a UPI ID, or a bank account number with its IFSC.")
    files = {}
    for k in ("pan_photo", "address_photo", "selfie"):
        raw = data.get(k)
        if raw:
            try:
                picture = base64.b64decode(raw, validate=True)
            except (ValueError, TypeError):
                picture = b""
            if not (picture.startswith(b"\xff\xd8\xff") and len(picture) <= 200000):
                fail(422, "Use JPG or PNG photos of your papers.")
            files[k] = raw
    old = get("papers", user["id"])
    if old and not files:
        files = open_papers(old).get("files", {})
    if not M.space() and not {"pan_photo", "address_photo", "selfie"} <= set(files):
        fail(422, "Add all three photos: PAN, address proof and a selfie.")
    secret = lock({"pan": pan, "gst": gst, "upi": upi, "account": account, "ifsc": ifsc, "emergency": optional(data, "emergency", 120), "files": files})
    changed = old and json.loads(old["hint"])["pay"] != pay and old["state"] == "verified"
    M.db.run("INSERT INTO papers(id,secret,hint,state,hold,updated) VALUES(?,?,?,'sent',?,?) ON CONFLICT(id) DO UPDATE SET secret=excluded.secret,hint=excluded.hint,state='sent',note='',hold=excluded.hold,updated=excluded.updated",
             user["id"], secret, json.dumps({"pan": "••••••" + pan[-4:], "pay": pay, "gst": bool(gst)}), M.now() + 172800 if changed else 0, M.now())
    return join_view(user)


@route("POST", "/join/agree")
def join_agree(user, data, request, response):
    a = application(user["id"]) or fail(404, "Apply first.")
    if a["stage"] != "papers":
        fail(409, "The agreement opens after both interviews.")
    if data.get("agree") is not True:
        fail(422, "Tick the box to agree.")
    M.db.run("UPDATE applications SET agreed=?,agreed_name=? WHERE id=?", M.now(), text(data, "signature", 80, 2, "full name"), user["id"])
    return join_view(user)


@route("POST", "/join/quiz")
def join_quiz(user, data, request, response):
    a = application(user["id"]) or fail(404, "Apply first.")
    if a["stage"] != "training":
        fail(409, "Training opens once your papers are checked.")
    answers = data.get("answers")
    if not isinstance(answers, list) or len(answers) != len(QUIZ):
        fail(422, "Answer every question.")
    wrong = [i for i, (_, _, right) in enumerate(QUIZ) if answers[i] != right]
    M.db.run("UPDATE applications SET quiz=? WHERE id=?", len(QUIZ) - len(wrong), user["id"])
    if not wrong:
        advance(user["id"], "trial")
    return join_view(user) | {"wrong": wrong}


def advance(id, stage, note=""):
    M.db.run("UPDATE applications SET stage=?,note=?,updated=? WHERE id=?", stage, note, M.now(), id)
    status = {"trial": "approved", "live": "approved", "rejected": "rejected"}.get(stage, "applied")
    M.db.run("UPDATE astrologers SET status=?,note=?,online=CASE WHEN ?='approved' THEN online ELSE 0 END WHERE id=?", status, note, status, id)


# ---------- the astrologer's own profile
def save_prefs(id, **more):
    p = prefs(id) | more
    M.db.run("INSERT INTO prefs VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data", id, json.dumps(p))
    return p


@route("GET", "/desk/profile")
def my_profile(user, data, request, response):
    a, app = desk_owner(user), application(user["id"])
    p, details = prefs(user["id"]), app["details"] if app else {}
    checks = {"photo": bool(M.photo_of(user["id"])), "about": len(a["bio"]) >= 120, "topics": bool(details.get("topics")), "method": bool(details.get("method")),
              "hours": any(p.get("hours", {}).values()), "replies": bool(p.get("replies")), "papers": bool(M.db.one("SELECT id FROM papers WHERE id=? AND state='verified'", user["id"]))}
    pending = M.db.one("SELECT * FROM changes WHERE astrologer=? ORDER BY created DESC LIMIT 1", user["id"])
    if pending:
        pending["fields"] = json.loads(pending["fields"])
    return {"status": a["status"], "note": a["note"], "prefs": p, "details": details, "checks": checks, "change": pending, "card": card(a, True), "bio": a["bio"], "rate": a["rate"], "topics": TOPICS,
            "steps": M.db.all("SELECT * FROM steps WHERE astrologer=? ORDER BY created DESC LIMIT 20", user["id"])}


@route("POST", "/desk/prefs")
def set_prefs(user, data, request, response):
    desk_owner(user)
    new = {}
    if "hours" in data:
        h = data["hours"]
        if not isinstance(h, dict):
            fail(422, "Check the weekly hours.")
        new["hours"] = {}
        for d in "0123456":
            spans = h.get(d) or []
            if not isinstance(spans, list) or len(spans) > 3 or not all(isinstance(s, list) and len(s) == 2 and all(isinstance(x, str) and re.fullmatch(r"([01]\d|2[0-4]):[0-5]\d", x) for x in s) and s[0] < s[1] for s in spans):
                fail(422, "Each time must start before it ends.")
            new["hours"][d] = spans
    if "holidays" in data:
        if not isinstance(data["holidays"], list) or len(data["holidays"]) > 60:
            fail(422, "Check the days off.")
        new["holidays"] = sorted({day_of(d, "days off") for d in data["holidays"]})
    if "pause" in data:
        new["pause"] = whole(data, "pause", 0, 60, "break between chats")
    if "daily" in data:
        new["daily"] = whole(data, "daily", 0, 200, "chats a day")
    if "replies" in data:
        r = data["replies"]
        if not isinstance(r, list) or len(r) > 12 or not all(isinstance(x, str) and 0 < len(x.strip()) <= 500 for x in r):
            fail(422, "Saved replies can be up to 500 characters each.")
        new["replies"] = [x.strip() for x in r]
    if "free_ok" in data:
        new["free_ok"] = data["free_ok"] is True
    if "offer" in data:
        o = data["offer"]
        if o:
            if not isinstance(o, dict) or o.get("percent") not in (10, 20, 30, 50):
                fail(422, "Choose an offer from the list.")
            until = day_of(o.get("until"), "last day of the offer")
            if not M.india().date().isoformat() <= until <= (M.india().date() + timedelta(days=31)).isoformat():
                fail(422, "An offer can run for up to 31 days.")
            o = {"percent": o["percent"], "until": until}
        new["offer"] = o or None
    return save_prefs(user["id"], **new)


@route("POST", "/desk/change")
def ask_change(user, data, request, response):
    a, app = desk_owner(user), application(user["id"])
    if a["status"] != "approved":
        fail(409, "Your profile isn’t live yet.")
    fields = {"name": text(data, "name", 80, 2, "display name"), "bio": text(data, "bio", 1500, 40, "about you (at least 40 characters)"), "skills": json.loads(listed(data, "skills")), "languages": json.loads(listed(data, "languages")),
              "rate": whole(data, "rate", 500, 50000, "rate"), "topics": choices(data, "topics", TOPICS, 1), "method": optional(data, "method", 300), "remedies": optional(data, "remedies", 300), "avoid": optional(data, "avoid", 200)}
    now_is = {"name": a["name"], "bio": a["bio"], "skills": json.loads(a["skills"]), "languages": json.loads(a["languages"]), "rate": a["rate"]} | {k: (app["details"] if app else {}).get(k, [] if k == "topics" else "") for k in ("topics", "method", "remedies", "avoid")}
    fields = {k: v for k, v in fields.items() if v != now_is[k]}
    if not fields:
        fail(409, "Nothing has changed.")
    if "rate" in fields:
        last = M.db.all("SELECT fields,created FROM changes WHERE astrologer=? AND state='approved' AND created>?", user["id"], M.now() - WAIT_AGAIN)
        if any("rate" in json.loads(r["fields"]) for r in last):
            fail(409, "Your rate can change once every 30 days.")
    M.db.run("DELETE FROM changes WHERE astrologer=? AND state='open'", user["id"])
    M.db.run("INSERT INTO changes(id,astrologer,fields,state,created) VALUES(?,?,?,'open',?)", uid(), user["id"], json.dumps(fields), M.now())
    return {"ok": True}


@route("POST", "/desk/appeal")
def appeal(user, data, request, response):
    s = get("steps", text(data, "id", 60))
    if not s or s["astrologer"] != user["id"] or s["state"] != "open":
        fail(404, "This can’t be appealed.")
    M.db.run("UPDATE steps SET appeal=?,state='appealed' WHERE id=?", text(data, "body", 800, 10, "appeal"), s["id"])
    return {"ok": True}


# ---------- the astrologer's customers
def met(user, customer):
    """An astrologer may keep a record only of people who came to them."""
    if not isinstance(customer, str) or not M.db.one("SELECT id FROM chats WHERE astrologer=? AND customer=? LIMIT 1", user["id"], customer):
        fail(404, "Customer not found.")
    return customer


@route("GET", "/desk/customers")
def my_customers(user, data, request, response):
    desk_owner(user)
    rows = {}
    for c in M.db.all("SELECT c.*,u.name FROM chats c JOIN users u ON u.id=c.customer WHERE c.astrologer=? AND c.state IN ('ended','missed') AND u.blocked=0 ORDER BY c.created", user["id"]):
        r = rows.setdefault(c["customer"], {"id": c["customer"], "name": c["name"].split()[0], "chats": 0, "minutes": 0, "earned": 0, "last": 0, "topic": "", "missed": None, "nickname": "", "grp": "", "blocked": 0})
        if c["state"] == "missed":
            r["missed"] = c["created"] if c["reason"] != "customer_cancelled" else r["missed"]
        else:
            r["chats"] += 1
            r["minutes"] += round((c["ended"] - c["started"]) / 60) if c["started"] else 0
            r["earned"] += 0 if c["refunded"] else c["paid_minutes"] * c["rate"] * c["share"] // 100
            r["missed"] = None
        r["last"], r["topic"] = c["created"], c["topic"]
    for x in M.db.all("SELECT * FROM contacts WHERE astrologer=?", user["id"]):
        if x["customer"] in rows:
            rows[x["customer"]] |= {k: x[k] for k in ("nickname", "grp", "blocked")}
    due = M.db.all("SELECT id,customer,body,due FROM notes WHERE astrologer=? AND kind='reminder' AND state='open' ORDER BY due", user["id"])
    for d in due:
        d["name"] = rows.get(d["customer"], {}).get("nickname") or rows.get(d["customer"], {}).get("name", "Customer")
    return {"customers": sorted(rows.values(), key=lambda r: -r["last"]), "reminders": due, "today": M.india().date().isoformat()}


@route("GET", "/desk/customer")
def my_customer(user, data, request, response):
    who = met(user, data.get("id"))
    u = get("users", who)
    x = M.db.one("SELECT * FROM contacts WHERE astrologer=? AND customer=?", user["id"], who) or {"nickname": "", "facts": "", "grp": "", "blocked": 0, "muted": 0}
    chats = M.db.all("SELECT id,state,topic,birth,created,rating,reason,refunded,paid_minutes*rate*share/100 AS earned FROM chats WHERE astrologer=? AND customer=? AND state IN ('ended','missed') ORDER BY created DESC LIMIT 50", user["id"], who)
    birth = next((json.loads(c["birth"]) for c in chats if c["birth"] != "{}"), None)
    for c in chats:
        c.pop("birth")
    sent = {n["chat"] for n in M.db.all("SELECT chat FROM notes WHERE astrologer=? AND customer=? AND kind='followup'", user["id"], who)}
    last = next((c for c in chats if c["state"] == "ended"), None)
    return {"id": who, "name": u["name"].split()[0], "birth": birth, "chats": chats, "can_message": bool(last and last["id"] not in sent and not x["muted"]), "muted": x["muted"],
            **{k: x[k] for k in ("nickname", "facts", "grp", "blocked")}, "notes": M.db.all("SELECT id,kind,body,due,state,created FROM notes WHERE astrologer=? AND customer=? ORDER BY created DESC LIMIT 100", user["id"], who)}


@route("POST", "/desk/contact")
def save_contact(user, data, request, response):
    who = met(user, data.get("customer"))
    blocked = int(data.get("blocked") is True)
    M.db.run("INSERT INTO contacts(astrologer,customer,nickname,facts,grp,blocked) VALUES(?,?,?,?,?,?) ON CONFLICT(astrologer,customer) DO UPDATE SET nickname=excluded.nickname,facts=excluded.facts,grp=excluded.grp,blocked=excluded.blocked",
             user["id"], who, optional(data, "nickname", 60), optional(data, "facts", 1500), optional(data, "grp", 40), blocked)
    if blocked and optional(data, "why", 400):
        open_ticket(user, "report", "Astrologer blocked a customer", optional(data, "why", 400))
    return {"ok": True}


@route("POST", "/desk/note")
def add_note(user, data, request, response):
    slow(request, "note", 40)
    who, kind = met(user, data.get("customer")), data.get("kind")
    if kind not in ("note", "remedy", "reminder", "followup"):
        fail(422, "Choose what to save.")
    chat, body_text = "", text(data, "body", 600, 2, "text")
    if kind == "followup":
        now_is = my_customer(user, {"id": who}, request, response)
        if now_is["muted"]:
            fail(409, "This customer has asked not to get messages from you.")
        if not now_is["can_message"]:
            fail(409, "You can send one message after each chat. You’ve already sent this one.")
        chat = next(c["id"] for c in now_is["chats"] if c["state"] == "ended")
        body_text = M.CONTACT.sub(M.HIDDEN, body_text)
    M.db.run("INSERT INTO notes(id,astrologer,customer,kind,body,due,chat,created) VALUES(?,?,?,?,?,?,?,?)", uid(), user["id"], who, kind, body_text, day_of(data.get("due"), "reminder date") if kind == "reminder" else "", chat, M.now())
    return {"ok": True}


@route("POST", "/desk/note-state")
def note_state(user, data, request, response):
    n = get("notes", text(data, "id", 60))
    if not n or n["astrologer"] != user["id"]:
        fail(404, "Note not found.")
    if data.get("state") == "gone" and n["kind"] != "followup":
        M.db.run("DELETE FROM notes WHERE id=?", n["id"])
    elif data.get("state") in ("open", "done"):
        M.db.run("UPDATE notes SET state=? WHERE id=?", data["state"], n["id"])
    return {"ok": True}


@route("GET", "/inbox")
def inbox(user, data, request, response):
    return M.db.all("SELECT n.id,n.body,n.created,n.astrologer,a.name,COALESCE(x.muted,0) AS muted FROM notes n JOIN astrologers a ON a.id=n.astrologer LEFT JOIN contacts x ON x.astrologer=n.astrologer AND x.customer=n.customer WHERE n.customer=? AND n.kind='followup' ORDER BY n.created DESC LIMIT 30", user["id"])


@route("POST", "/inbox/mute")
def mute(user, data, request, response):
    who = text(data, "astrologer", 60)
    M.db.run("INSERT INTO contacts(astrologer,customer,muted) VALUES(?,?,?) ON CONFLICT(astrologer,customer) DO UPDATE SET muted=excluded.muted", who, user["id"], int(data.get("muted") is True))
    return {"ok": True}


# ---------- earnings
def statement(id, month):
    a, b, name = month_edges(month)
    rows = M.db.all("SELECT id,created,started,ended,topic,rate,share,free_minutes,paid_minutes,refunded,rating,paid_minutes*rate AS paid FROM chats WHERE astrologer=? AND state='ended' AND mode=? AND created>=? AND created<? ORDER BY created", id, M.mode(), a, b)
    for r in rows:
        r["yours"] = r["paid"] * r["share"] // 100
        r["platform"] = r["paid"] - r["yours"]
        r["minutes"] = max(1, round((r["ended"] - r["started"]) / 60)) if r["started"] else 0
        if r["refunded"]:
            r["yours_kept"] = 0
        else:
            r["yours_kept"] = r["yours"]
    paid = M.db.all("SELECT amount,state,reference,created FROM payouts WHERE astrologer=? AND mode=? AND created>=? AND created<? ORDER BY created", id, M.mode(), a, b)
    return {"month": name, "chats": rows, "payouts": paid, "gross": sum(r["paid"] for r in rows if not r["refunded"]), "earned": sum(r["yours_kept"] for r in rows), "refunded": sum(r["paid"] for r in rows if r["refunded"])}


def year_gross(id):
    """Value of paid chats since 1 April, for the yearly tax limit."""
    d = M.india()
    start = datetime(d.year if d.month > 3 else d.year - 1, 4, 1, tzinfo=IST).timestamp()
    return int(M.db.one("SELECT COALESCE(SUM(paid_minutes*rate),0) AS n FROM chats WHERE astrologer=? AND state='ended' AND refunded=0 AND mode=? AND created>=?", id, M.mode(), start)["n"])


def record(id):
    """The numbers that describe how someone works."""
    m = M.mode()
    done = M.db.all("SELECT id,customer,started,ended,rating,replies FROM chats WHERE astrologer=? AND state='ended' AND mode=?", id, m)
    asked = M.db.one("SELECT COUNT(*) AS n FROM chats WHERE astrologer=? AND mode=? AND state IN ('ended','missed') AND reason<>'customer_cancelled'", id, m)["n"]
    missed = M.db.one("SELECT COUNT(*) AS n FROM chats WHERE astrologer=? AND mode=? AND state='missed' AND reason<>'customer_cancelled'", id, m)["n"]
    people = [c["customer"] for c in done]
    first = M.db.one("SELECT AVG(m.t-c.started) AS n FROM chats c JOIN (SELECT chat,sender,MIN(created) AS t FROM messages GROUP BY chat,sender) m ON m.chat=c.id AND m.sender=c.astrologer WHERE c.astrologer=? AND c.mode=? AND c.started IS NOT NULL", id, m)["n"]
    marks = [c["rating"] for c in done if c["rating"]]
    return {"chats": len(done), "rating": round(sum(marks) / len(marks), 1) if marks else None, "missed": round(100 * missed / asked) if asked else 0, "repeat": round(100 * sum(people.count(p) > 1 for p in set(people)) / len(set(people))) if people else 0,
            "first_reply": round(float(first)) if first is not None else None, "minutes": round(sum((c["ended"] - c["started"]) / 60 for c in done if c["started"]) / len(done)) if done else 0}


@route("GET", "/desk/earnings")
def my_earnings(user, data, request, response):
    desk_owner(user)
    t, day = M.now(), 86400
    midnight = M.india().replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
    since = lambda at: M.db.one("SELECT COALESCE(SUM(CASE WHEN refunded=0 THEN paid_minutes*rate*share/100 ELSE 0 END),0) AS earned,COUNT(*) AS chats FROM chats WHERE astrologer=? AND state='ended' AND mode=? AND created>=?", user["id"], M.mode(), at)
    return {"periods": {k: {"earned": int(v["earned"]), "chats": v["chats"]} for k, v in (("today", since(midnight)), ("week", since(t - 7 * day)), ("month", since(t - 30 * day)))},
            "record": record(user["id"]), "statement": statement(user["id"], data.get("month")), "year": year_gross(user["id"])}


# ---------- help desk
def open_ticket(user, kind, subject, body_text):
    id, t = uid(), M.now()
    M.db.run("INSERT INTO tickets VALUES(?,?,?,?,'open',?,?)", id, user["id"], kind, subject, t, t)
    M.db.run("INSERT INTO ticket_lines VALUES(?,?,0,?,?)", uid(), id, body_text, t)
    return id


def with_lines(rows):
    for r in rows:
        r["lines"] = M.db.all("SELECT team,body,created FROM ticket_lines WHERE ticket=? ORDER BY created", r["id"])
    return rows


@route("GET", "/tickets")
def my_tickets(user, data, request, response):
    return with_lines(M.db.all("SELECT * FROM tickets WHERE user_id=? ORDER BY updated DESC LIMIT 30", user["id"]))


@route("POST", "/tickets")
def write_ticket(user, data, request, response):
    slow(request, "ticket", 6)
    if data.get("id"):
        k = get("tickets", text(data, "id", 60))
        if not k or k["user_id"] != user["id"]:
            fail(404, "Request not found.")
        M.db.run("INSERT INTO ticket_lines VALUES(?,?,0,?,?)", uid(), k["id"], text(data, "body", 1500, 2, "message"), M.now())
        M.db.run("UPDATE tickets SET state='open',updated=? WHERE id=?", M.now(), k["id"])
        return {"id": k["id"]}
    kind = data.get("kind")
    if kind not in ("payment", "chat", "account", "astrologer", "report", "other"):
        fail(422, "Choose what this is about.")
    return {"id": open_ticket(user, kind, text(data, "subject", 120, 3, "subject"), text(data, "body", 1500, 5, "message"))}


# ---------- office: people
@route("GET", "/office/applicants", role="recruiter")
def applicants(user, data, request, response):
    out = []
    for r in M.db.all("SELECT p.*,a.name,a.skills,a.languages,a.years,a.bio,a.rate,u.email FROM applications p JOIN astrologers a ON a.id=p.id JOIN users u ON u.id=p.id ORDER BY p.updated"):
        p = get("papers", r["id"])
        out.append(r | {k: json.loads(r[k]) for k in ("form", "details", "scores", "skills", "languages")} | {
            "photo": M.photo_of(r["id"]), "papers": {"state": p["state"], "note": p["note"], "hint": json.loads(p["hint"])} if p else None, "done": finished(r["id"]) if r["stage"] == "trial" else 0, "record": record(r["id"]) if r["stage"] == "trial" else None})
    return {"rows": out, "now": M.now(), "scores": SCORES, "pass": PASS, "trial": TRIAL_CHATS}


@route("POST", "/office/move", role="recruiter")
def move(user, data, request, response):
    a = application(text(data, "id", 60)) or fail(404, "Application not found.")
    to, note, stage = data.get("to"), optional(data, "note", 600), a["stage"]
    if to in ("reject", "fix"):
        if len(note) < 5:
            fail(422, "Write the reason, so they know what to do.")
        if stage == "live":
            fail(409, "They’re already live. Use the Astrologers page.")
        if to == "fix" and stage != "check":
            fail(409, "Only the first form can be sent back.")
        advance(a["id"], "rejected" if to == "reject" else "fix", note)
        noted(user["id"], "application " + ("rejected" if to == "reject" else "sent back"), a["id"])
        return {"ok": True}
    if to != "next" or stage not in STAGES[:-1]:
        fail(409, "There’s no next step from here.")
    if stage == "check" and not M.photo_of(a["id"]) and not M.space():
        fail(409, "Ask them to add a photo first.")
    if stage == "phone" and data.get("number_ok") is not True:
        fail(422, "Tick that you reached them on this number.")
    if stage == "video":
        if not a["details"]:
            fail(409, "They haven’t filled in their profile answers yet.")
        s = data.get("scores")
        if not isinstance(s, dict):
            fail(422, "Fill in every score.")
        s = {k: whole(s, k, 0, top, k) for k, top in SCORES.items()}
        M.db.run("UPDATE applications SET scores=? WHERE id=?", json.dumps(s), a["id"])
        if sum(s.values()) < PASS or not s["honesty"]:
            fail(409, f"{sum(s.values())} out of 100. The pass mark is {PASS}, with more than zero for honesty.")
    if stage == "papers":
        p = get("papers", a["id"])
        if not (p and p["state"] == "verified" and a["agreed"]):
            fail(409, "Check their papers and wait for the signed agreement first.")
    if stage == "training":
        fail(409, "They move on by themselves after the quiz.")
    if stage == "trial" and finished(a["id"]) < TRIAL_CHATS and data.get("early") is not True:
        fail(409, f"The trial is {TRIAL_CHATS} chats. They’ve done {finished(a['id'])}.")
    advance(a["id"], STAGES[STAGES.index(stage) + 1])
    noted(user["id"], f"application moved past {stage}", a["id"])
    return {"ok": True}


def open_papers(p):
    try:
        return json.loads((locker() or fail(409, "The papers key is missing.")).decrypt(p["secret"].encode()))
    except M.HTTPException:
        raise
    except Exception:
        fail(409, "These papers can’t be opened with the current key.")


@route("POST", "/office/papers/open")
def see_papers(user, data, request, response):
    need(user, "recruiter", "finance")
    p = get("papers", text(data, "id", 60)) or fail(404, "No papers yet.")
    noted(user["id"], "opened papers", p["id"])
    return open_papers(p)


@route("POST", "/office/papers", role="recruiter")
def judge_papers(user, data, request, response):
    p = get("papers", text(data, "id", 60)) or fail(404, "No papers yet.")
    ok, note = data.get("ok") is True, optional(data, "note", 400)
    if not ok and len(note) < 5:
        fail(422, "Write what needs to be fixed.")
    M.db.run("UPDATE papers SET state=?,note=? WHERE id=?", "verified" if ok else "fix", note, p["id"])
    noted(user["id"], "papers " + ("verified" if ok else "sent back"), p["id"])
    return {"ok": True}


@route("GET", "/office/astrologers", role="recruiter")
def office_astrologers(user, data, request, response):
    out = []
    for a in M.db.all("SELECT a.*,u.email FROM astrologers a JOIN users u ON u.id=a.id WHERE a.status IN ('approved','suspended') ORDER BY a.name"):
        app, change = application(a["id"]), M.db.one("SELECT * FROM changes WHERE astrologer=? AND state='open'", a["id"])
        if change:
            change["fields"] = json.loads(change["fields"])
        out.append({k: a[k] for k in ("id", "name", "email", "years", "bio", "rate", "share", "status", "note")} | {
            "skills": json.loads(a["skills"]), "languages": json.loads(a["languages"]), "photo": M.photo_of(a["id"]), "presence": M.presence(a), "owed": M.balance(a["id"], "earnings"), "stage": app["stage"] if app else "live", "details": app["details"] if app else {},
            "phone": app["form"].get("phone", "") if app else "", "record": record(a["id"]), "change": change, "steps": M.db.all("SELECT * FROM steps WHERE astrologer=? ORDER BY created DESC", a["id"])})
    return out


@route("POST", "/office/change", role="recruiter")
def judge_change(user, data, request, response):
    c = get("changes", text(data, "id", 60))
    if not c or c["state"] != "open":
        fail(404, "This change is already closed.")
    ok, id = data.get("ok") is True, c["astrologer"]
    if ok:
        f, app = json.loads(c["fields"]), application(id)
        for k in ("name", "bio", "rate"):
            if k in f:
                M.db.run(f"UPDATE astrologers SET {k}=? WHERE id=?", f[k], id)
        for k in ("skills", "languages"):
            if k in f:
                M.db.run(f"UPDATE astrologers SET {k}=? WHERE id=?", json.dumps(f[k], ensure_ascii=False), id)
        extra = {k: f[k] for k in ("topics", "method", "remedies", "avoid") if k in f}
        if extra and app:
            M.db.run("UPDATE applications SET details=? WHERE id=?", json.dumps(app["details"] | extra), id)
    M.db.run("UPDATE changes SET state=?,note=? WHERE id=?", "approved" if ok else "declined", optional(data, "note", 400), c["id"])
    noted(user["id"], "profile change " + ("approved" if ok else "declined"), id)
    return {"ok": True}


@route("POST", "/office/step", role="recruiter")
def discipline(user, data, request, response):
    a, level = get("astrologers", text(data, "id", 60)) or fail(404, "Astrologer not found."), data.get("level")
    if level not in ("reminder", "warning", "pause", "removal"):
        fail(422, "Choose a step.")
    why = text(data, "reason", 600, 5, "reason")
    M.db.run("INSERT INTO steps(id,astrologer,level,reason,state,created) VALUES(?,?,?,?,'open',?)", uid(), a["id"], level, why, M.now())
    if level in ("pause", "removal"):
        M.db.run("UPDATE astrologers SET status='suspended',online=0,note=? WHERE id=?", why, a["id"])
    noted(user["id"], level, a["id"])
    return {"ok": True}


@route("POST", "/office/appeal", role="recruiter")
def judge_appeal(user, data, request, response):
    s = get("steps", text(data, "id", 60)) or fail(404, "Not found.")
    lift = data.get("lift") is True
    M.db.run("UPDATE steps SET state=? WHERE id=?", "lifted" if lift else "kept", s["id"])
    if lift and s["level"] in ("pause", "removal"):
        M.db.run("UPDATE astrologers SET status='approved',note='' WHERE id=?", s["astrologer"])
    noted(user["id"], "appeal " + ("accepted" if lift else "declined"), s["astrologer"])
    return {"ok": True}


# ---------- office: customers, quality and help
@route("GET", "/office/customers", role="support")
def office_customers(user, data, request, response):
    m, t = M.mode(), M.now()
    rows = M.db.all("""SELECT u.id,u.name,u.email,u.created,u.free_used,u.blocked,COALESCE(w.balance,0) AS balance,COALESCE(c.chats,0) AS chats,COALESCE(c.spent,0) AS spent,c.last,COALESCE(c.refunds,0) AS refunds
        FROM users u LEFT JOIN wallets w ON w.user_id=u.id AND w.account='wallet' AND w.mode=?
        LEFT JOIN (SELECT customer,COUNT(*) AS chats,SUM(CASE WHEN refunded=0 THEN paid_minutes*rate ELSE 0 END) AS spent,SUM(refunded) AS refunds,MAX(created) AS last FROM chats WHERE state='ended' AND mode=? GROUP BY customer) c ON c.customer=u.id
        WHERE u.id NOT IN (SELECT id FROM astrologers) AND u.role<>'admin' AND u.email NOT LIKE 'deleted:%' ORDER BY u.created DESC LIMIT 1000""", m, m)
    for r in rows:
        r["spent"], r["refunds"] = int(r["spent"]), int(r["refunds"])
        quiet = r["last"] and t - r["last"] > 30 * 86400
        r["group"] = "never" if not r["chats"] else "free" if not r["spent"] else "quiet" if quiet else "low" if r["balance"] < 10000 else "active"
    return rows


@route("POST", "/office/customer", role="support")
def block_customer(user, data, request, response):
    u = get("users", text(data, "id", 60)) or fail(404, "Customer not found.")
    if u["role"] == "admin":
        fail(409, "That’s an owner account.")
    M.db.run("UPDATE users SET blocked=? WHERE id=?", int(data.get("blocked") is True), u["id"])
    noted(user["id"], "customer " + ("blocked" if data.get("blocked") is True else "unblocked"), u["id"])
    return {"ok": True}


@route("GET", "/office/quality", role="support")
def quality(user, data, request, response):
    rows = M.db.all("""SELECT c.id,c.created,c.topic,c.rating,c.review,c.replies,c.reason,c.paid_minutes,a.name AS astrologer,q.scores,q.note,(SELECT state FROM refunds r WHERE r.chat=c.id) AS refund
        FROM chats c JOIN astrologers a ON a.id=c.astrologer LEFT JOIN quality q ON q.chat=c.id WHERE c.state='ended' AND c.mode=? ORDER BY c.created DESC LIMIT 200""", M.mode())
    for r in rows:
        r["scores"] = json.loads(r["scores"]) if r["scores"] else None
    # Complaints and low ratings first, then the newest.
    return sorted(rows, key=lambda r: (bool(r["scores"]), not (r["refund"] == "open" or (r["rating"] or 5) <= 2), -r["created"]))[:60]


@route("POST", "/office/transcript", role="support")
def transcript(user, data, request, response):
    c = get("chats", text(data, "id", 60)) or fail(404, "Chat not found.")
    noted(user["id"], "read a chat", c["id"])
    return [{"astrologer": m["sender"] == c["astrologer"], "body": m["body"], "at": m["created"]} for m in M.db.all("SELECT * FROM messages WHERE chat=? ORDER BY n", c["id"])]


@route("POST", "/office/quality", role="support")
def judge_quality(user, data, request, response):
    c, s = get("chats", text(data, "id", 60)) or fail(404, "Chat not found."), data.get("scores")
    if not isinstance(s, dict):
        fail(422, "Fill in every score.")
    s = {k: whole(s, k, 1, 5, k) for k in ("helpful", "kind", "honest", "quick")}
    M.db.run("INSERT INTO quality VALUES(?,?,?,?,?) ON CONFLICT(chat) DO UPDATE SET scores=excluded.scores,note=excluded.note,reviewer=excluded.reviewer", c["id"], user["id"], json.dumps(s), optional(data, "note", 600), M.now())
    return {"ok": True}


@route("GET", "/office/tickets", role="support")
def office_tickets(user, data, request, response):
    rows = with_lines(M.db.all("SELECT k.*,u.name,u.email FROM tickets k JOIN users u ON u.id=k.user_id ORDER BY CASE k.state WHEN 'open' THEN 0 WHEN 'answered' THEN 1 ELSE 2 END,k.updated LIMIT 200"))
    for r in rows:
        r["late"] = r["state"] == "open" and M.now() - r["updated"] > 86400
    return rows


@route("POST", "/office/ticket", role="support")
def answer_ticket(user, data, request, response):
    k = get("tickets", text(data, "id", 60)) or fail(404, "Request not found.")
    reply = optional(data, "body", 1500)
    if reply:
        M.db.run("INSERT INTO ticket_lines VALUES(?,?,1,?,?)", uid(), k["id"], reply, M.now())
    M.db.run("UPDATE tickets SET state=?,updated=? WHERE id=?", "closed" if data.get("close") is True else "answered" if reply else k["state"], M.now(), k["id"])
    return {"ok": True}


# ---------- office: planning and money
@route("GET", "/office/rota", role="recruiter")
def rota(user, data, request, response):
    cover = [[0] * 24 for _ in range(7)]
    tongues = {}
    for a in M.db.all("SELECT id,languages FROM astrologers WHERE status='approved'"):
        hours = prefs(a["id"]).get("hours", {})
        for l in json.loads(a["languages"]):
            tongues[l] = tongues.get(l, 0) + 1
        for d, spans in hours.items():
            for h in range(24):
                cover[int(d)][h] += any(s[0] < f"{h + 1:02d}:00" and s[1] > f"{h:02d}:00" for s in spans)
    asked = [[0] * 24 for _ in range(7)]
    for c in M.db.all("SELECT created FROM chats WHERE mode=? AND created>?", M.mode(), M.now() - 30 * 86400):
        t = M.india(c["created"])
        asked[t.weekday()][t.hour] += 1
    return {"cover": cover, "asked": asked, "languages": sorted(tongues.items(), key=lambda x: -x[1])}


def days_of_money(month):
    """Each day's movements, from the ledger, so they always agree with balances."""
    a, b, name = month_edges(month)
    days = {}
    for r in M.db.all("SELECT account,kind,amount,created FROM ledger WHERE mode=? AND created>=? AND created<? ORDER BY created", M.mode(), a, b):
        d = days.setdefault(M.india(r["created"]).date().isoformat(), dict.fromkeys(("recharge", "spent", "refund", "astrologers", "astrologers_back", "payout"), 0))
        key = {("wallet", "topup"): "recharge", ("wallet", "test"): "recharge", ("wallet", "chat"): "spent", ("wallet", "refund"): "refund", ("earnings", "chat"): "astrologers", ("earnings", "refund"): "astrologers_back", ("earnings", "payout"): "payout"}[(r["account"], r["kind"])]
        d[key] += r["amount"] if key in ("recharge", "refund", "astrologers") else -r["amount"]
    return name, days


@route("GET", "/office/money", role="finance")
def money(user, data, request, response):
    name, days = days_of_money(data.get("month"))
    people = []
    for a in M.db.all("SELECT id,name FROM astrologers WHERE status IN ('approved','suspended') ORDER BY name"):
        s, p, year = statement(a["id"], name), get("papers", a["id"]), year_gross(a["id"])
        pan = bool(p and p["state"] == "verified")
        people.append({"id": a["id"], "name": a["name"], "chats": len(s["chats"]), "gross": s["gross"], "earned": s["earned"], "refunded": s["refunded"], "owed": M.balance(a["id"], "earnings"), "year": year, "pan": pan,
                       "tds": s["gross"] * 5 // 100 if not pan else s["gross"] // 1000 if year > 50000000 else 0})
    return {"month": name, "days": [{"date": d} | v for d, v in sorted(days.items())], "people": people, "mode": M.mode(),
            "payouts": M.db.all("SELECT p.*,(SELECT name FROM astrologers WHERE id=p.astrologer) AS name FROM payouts p ORDER BY CASE p.state WHEN 'open' THEN 0 ELSE 1 END,p.created DESC LIMIT 100")}


LEDGERS = [("Payment Gateway", "Bank Accounts"), ("Customer Wallets", "Current Liabilities"), ("Astrologer Dues", "Current Liabilities"), ("Consultation Income", "Direct Incomes"), ("Bank", "Bank Accounts")]


def vouchers(month):
    """(date, voucher type, note, [(ledger, rupees; debit positive)]). Every one adds up to zero."""
    name, days = days_of_money(month)
    for d, v in sorted(days.items()):
        for kind, note, lines in (
                ("Receipt", "Customer recharges", [("Payment Gateway", v["recharge"]), ("Customer Wallets", -v["recharge"])]),
                ("Journal", "Paid consultations", [("Customer Wallets", v["spent"]), ("Astrologer Dues", -v["astrologers"]), ("Consultation Income", v["astrologers"] - v["spent"])]),
                ("Journal", "Refunds to wallets", [("Customer Wallets", -v["refund"]), ("Astrologer Dues", v["astrologers_back"]), ("Consultation Income", v["refund"] - v["astrologers_back"])]),
                ("Payment", "Astrologer payouts", [("Astrologer Dues", v["payout"]), ("Bank", -v["payout"])])):
            if any(x for _, x in lines):
                yield d, kind, note, [(l, x) for l, x in lines if x]


@route("GET", "/office/tally", role="finance")
def tally(user, data, request, response):
    rows = list(vouchers(data.get("month")))
    tag = "TEST DATA, DO NOT IMPORT. " if M.mode() == "test" else ""
    out = ["<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME></REQUESTDESC><REQUESTDATA>"]
    for l, parent in LEDGERS:
        out.append(f'<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="{l}" ACTION="Create"><NAME.LIST><NAME>{l}</NAME></NAME.LIST><PARENT>{parent}</PARENT></LEDGER></TALLYMESSAGE>')
    for d, kind, note, lines in rows:
        entries = "".join(f"<ALLLEDGERENTRIES.LIST><LEDGERNAME>{l}</LEDGERNAME><ISDEEMEDPOSITIVE>{'Yes' if x > 0 else 'No'}</ISDEEMEDPOSITIVE><AMOUNT>{-x / 100:.2f}</AMOUNT></ALLLEDGERENTRIES.LIST>" for l, x in sorted(lines, key=lambda y: -y[1]))
        out.append(f'<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="{kind}" ACTION="Create"><DATE>{d.replace("-", "")}</DATE><VOUCHERTYPENAME>{kind}</VOUCHERTYPENAME><NARRATION>{escape(tag + note)}</NARRATION>{entries}</VOUCHER></TALLYMESSAGE>')
    out.append("</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>")
    noted(user["id"], "downloaded the Tally file", data.get("month") or "")
    return Response("".join(out), media_type="application/xml", headers={"Content-Disposition": f'attachment; filename="tally-{month_edges(data.get("month"))[2]}.xml"'})


@route("GET", "/office/csv", role="finance")
def sheet(user, data, request, response):
    name, out = month_edges(data.get("month"))[2], io.StringIO()
    w = csv.writer(out)
    w.writerow(["Date", "Type", "Details", "Account", "Debit", "Credit"])
    for d, kind, note, lines in vouchers(name):
        for l, x in lines:
            w.writerow([d, kind, ("TEST " if M.mode() == "test" else "") + note, l, f"{x / 100:.2f}" if x > 0 else "", f"{-x / 100:.2f}" if x < 0 else ""])
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="accounts-{name}.csv"'})


@route("GET", "/office/summary")
def summary(user, data, request, response):
    if not M.areas(user):
        fail(403, "This area is for the team.")
    m, t = M.mode(), M.now()
    one = lambda sql, *a: int(list(M.db.one(sql, *a).values())[0] or 0)
    people = M.db.all("SELECT customer,COUNT(*) AS n,SUM(paid_minutes) AS paid FROM chats WHERE state='ended' AND mode=? GROUP BY customer", m)
    weeks = []
    for i in range(7, -1, -1):
        a, b = t - (i + 1) * 7 * 86400, t - i * 7 * 86400
        r = M.db.one("SELECT COALESCE(SUM(paid_minutes*rate),0) AS gross,COUNT(*) AS chats FROM chats WHERE state='ended' AND refunded=0 AND mode=? AND created>? AND created<=?", m, a, b)
        weeks.append({"to": b, "gross": int(r["gross"]), "chats": r["chats"]})
    return {"areas": M.areas(user), "todo": {
                "applicants": one("SELECT COUNT(*) FROM applications WHERE stage IN ('check','phone')") + sum(bool(json.loads(r["details"])) for r in M.db.all("SELECT details FROM applications WHERE stage='video'")),
                "papers": one("SELECT COUNT(*) FROM papers WHERE state='sent'"), "changes": one("SELECT COUNT(*) FROM changes WHERE state='open'"), "appeals": one("SELECT COUNT(*) FROM steps WHERE state='appealed'"),
                "refunds": one("SELECT COUNT(*) FROM refunds WHERE state='open'"), "payouts": one("SELECT COUNT(*) FROM payouts WHERE state='open'"), "tickets": one("SELECT COUNT(*) FROM tickets WHERE state='open'")},
            "funnel": [["Accounts", one("SELECT COUNT(*) FROM users WHERE blocked=0 AND role<>'admin' AND id NOT IN (SELECT id FROM astrologers)")], ["Had a chat", len(people)], ["Paid for one", sum(bool(p["paid"]) for p in people)], ["Came back", sum(p["n"] > 1 for p in people)]],
            "weeks": weeks, "online": sum(M.presence(a) == "online" for a in M.db.all("SELECT * FROM astrologers WHERE status='approved' AND online=1"))}


@route("GET", "/office/staff", role="admin")
def staff(user, data, request, response):
    rows = M.db.all("SELECT s.roles,u.id,u.name,u.email FROM staff s JOIN users u ON u.id=s.id ORDER BY u.name")
    return {"staff": [r | {"roles": json.loads(r["roles"])} for r in rows],
            "audit": M.db.all("SELECT l.action,l.created,COALESCE(u.name,'') AS who,COALESCE((SELECT name FROM users WHERE id=l.target),'') AS about FROM audit l LEFT JOIN users u ON u.id=l.actor ORDER BY l.created DESC LIMIT 100")}


@route("POST", "/office/staff", role="admin")
def set_staff(user, data, request, response):
    u = M.db.one("SELECT * FROM users WHERE email=?", text(data, "email", 160).lower()) or fail(404, "No account has that email. Ask them to create one first.")
    roles = choices(data, "roles", M.AREAS)
    M.db.run("DELETE FROM staff WHERE id=?", u["id"])
    if roles:
        M.db.run("INSERT INTO staff VALUES(?,?)", u["id"], json.dumps(roles))
    noted(user["id"], "team access: " + (", ".join(roles) or "none"), u["id"])
    return {"ok": True}
