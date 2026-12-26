# SPDX-License-Identifier: AGPL-3.0-only
"""Practice mode: a private copy of the marketplace filled with made-up people.

Each visitor who starts it gets their own in-memory database, so they can act as
customer, applicant, astrologer and owner without seeing or touching real data.
Nothing here can use real money. Everything disappears after a few idle hours.
"""
import json
import random
import secrets
import time
from collections import OrderedDict

import market as M
import people as P
import store as storage

COOKIE, IDLE, MOST = "fos_try", 3 * 3600, 40
ROLES = ("customer", "applicant", "astrologer", "admin")
spaces = OrderedDict()
PLACE = {"place": "Pune, Maharashtra, India", "timezone": "Asia/Kolkata", "latitude": 18.51957, "longitude": 73.85535}
GURUS = [
    ("Acharya Dev", ["Vedic", "KP"], ["Hindi", "English"], 14, 2500, ["marriage", "love", "family"], "live"),
    ("Meera Joshi", ["Tarot", "Numerology"], ["Hindi", "Marathi", "English"], 7, 1800, ["love", "career", "money"], "live"),
    ("Pandit Raghav", ["Vedic", "Vastu"], ["Hindi", "Sanskrit"], 22, 4000, ["property", "business", "legal"], "live"),
    ("Sunita Rao", ["Vedic", "Prashna"], ["Kannada", "English"], 9, 2000, ["career", "education", "travel"], "live"),
    ("Kavya Nair", ["Tarot"], ["Malayalam", "English"], 3, 1200, ["love", "career"], "trial"),
]
WAITING = [("Imran Khan", ["Numerology"], 5, "check"), ("Lata Kulkarni", ["Vedic"], 11, "phone"), ("Rohan Das", ["Lal Kitab", "Vedic"], 8, "video"), ("Geeta Pillai", ["Palmistry"], 16, "papers")]
CLIENTS = ["Asha", "Vikram", "Neha", "Rahul", "Pooja", "Karan", "Divya", "Sameer", "Anita", "Manish", "Ritu", "Arjun"]
ASKS = [("When will I get married?", "marriage"), ("Should I change my job this year?", "career"), ("Is this a good time to start a shop?", "business"), ("Will my exam go well?", "education"), ("We argue a lot. What can we do?", "love"), ("Should we buy this flat?", "property")]
TALK = [("c", "Namaste, I wanted to ask about this."), ("a", "Namaste. I have your chart open. Give me a moment."), ("a", "Your 10th lord is well placed, so steady effort helps you more than a sudden change."), ("c", "That makes sense. Is there anything I should do?"), ("a", "Light a diya on Saturday evening. It is free and simple. Talk to me again in a month.")]
ANSWERS = ["Namaste! This is a sample astrologer, so these are ready-made replies. Ask me anything to see how the chat works.", "I have opened the sample kundli. The Moon is steady, which is good for patience in this matter.",
           "In a real chat the astrologer would now read your dasha. Notice the timer and the charge going up at the top.", "A simple free remedy: spend five quiet minutes each morning before you check your phone.", "You can end the chat whenever you like, then rate it and see the bill."]
QUESTIONS = ["Namaste, thank you for accepting. This is a sample customer.", "I was born in Pune. Can you see my chart?", "What does it say about the next few months?", "Thank you. Is there a simple remedy?", "That helps a lot."]


class Space:
    def __init__(self):
        from cryptography.fernet import Fernet
        self.store, self.key = storage.Store(path=":memory:"), Fernet.generate_key()
        self.people, self.role, self.used, self.next = {}, "customer", time.monotonic(), 0

    # The other side of every chat is played by the server.
    def play(self, id):
        c, t = M.db.one("SELECT * FROM chats WHERE id=?", id), M.now()
        if not c or c["state"] not in M.OPEN:
            return
        M.db.run("UPDATE chats SET seen_customer=?,seen_astrologer=? WHERE id=?", t, t, id)
        mine = c["astrologer"] == self.people["astrologer"]
        if c["state"] == "waiting" and not mine and t - c["created"] > 4:
            M.db.run("UPDATE chats SET state='accepted',accepted=? WHERE id=?", t, id)
        if c["state"] == "accepted" and c["customer"] != self.people["customer"]:
            M.db.run("UPDATE chats SET state='active',started=? WHERE id=?", t, id)
        if c["state"] != "active":
            return
        both = mine and c["customer"] == self.people["customer"]
        bot, lines = (c["customer"], QUESTIONS) if mine else (c["astrologer"], ANSWERS)
        said = M.db.all("SELECT sender,created FROM messages WHERE chat=? ORDER BY n", id)
        sent = sum(m["sender"] == bot for m in said)
        due = not said and t - c["started"] > 1 or said and said[-1]["sender"] != bot and t - said[-1]["created"] > 2
        if both or not due or sent >= len(lines):
            return
        M.db.run("INSERT INTO messages VALUES(?,?,?,?,?)", id, len(said) + 1, bot, lines[sent], t)
        if not mine:
            M.db.run("UPDATE chats SET replies=replies+1 WHERE id=?", id)

    def visit(self, a):
        """While the practice astrologer is online, a sample customer turns up."""
        t = M.now()
        if a["id"] != self.people["astrologer"] or M.db.one("SELECT id FROM chats WHERE astrologer=? AND state IN ('waiting','accepted','active')", a["id"]):
            for c in M.db.all("SELECT id FROM chats WHERE astrologer=? AND state='waiting'", a["id"]):
                M.db.run("UPDATE chats SET seen_customer=? WHERE id=?", t, c["id"])
            return
        if a["online"] and t > self.next:
            self.next = t + 30
            who = random.choice([v for k, v in self.people.items() if k.startswith("client")])
            if M.balance(who) < a["rate"] * 20:
                M.post(who, "wallet", "test", "test", a["rate"] * 20, M.uid())
            ask(who, a, "waiting", t, random.choice(ASKS)[0], free=0)


def user(name, role="customer", at=None):
    id = M.uid()
    M.db.run("INSERT INTO users(id,email,name,password,role,created) VALUES(?,?,?,?,?,?)", id, f"{name.lower().replace(' ', '.')}.{id[:4]}@sample.invalid", name, M.BLANK, role, at or M.now())
    return id


def ask(customer, a, state, at, topic, free=0):
    id = M.uid()
    birth = {"date": f"19{random.randint(75, 99)}-0{random.randint(1, 9)}-{random.randint(10, 28)}", "time": f"{random.randint(10, 23)}:{random.randint(10, 59)}"} | PLACE
    M.db.run("INSERT INTO chats(id,customer,astrologer,mode,state,topic,birth,rate,share,free_minutes,created,seen_customer) VALUES(?,?,?,'test',?,?,?,?,?,?,?,?)", id, customer, a["id"], state, topic, json.dumps(birth), a["rate"], a["share"], free, at, at)
    return id


def past(customer, a, at, paid, rating=None, review="", free=0):
    """A finished chat with its messages and money, as if it had really happened."""
    topic = random.choice(ASKS)[0]
    id, start = ask(customer, a, "ended", at, topic, free), at + 40
    end = start + 60 * (paid + free) - 20
    for n, (who, line) in enumerate(TALK, 1):
        M.db.run("INSERT INTO messages VALUES(?,?,?,?,?)", id, n, customer if who == "c" else a["id"], line, start + 12 * n)
    if paid:
        M.post(customer, "wallet", "test", "test", paid * a["rate"] + 3000, "seed" + id, at - 60)
        M.post(customer, "wallet", "test", "chat", -paid * a["rate"], id, end)
        M.post(a["id"], "earnings", "test", "chat", paid * a["rate"] * a["share"] // 100, id, end)
    M.db.run("UPDATE chats SET paid_minutes=?,accepted=?,started=?,ended=?,reason='customer_ended',replies=3,rating=?,review=?,seen_astrologer=? WHERE id=?", paid, at + 30, start, end, rating, review, end, id)
    M.db.run("UPDATE users SET free_used=1 WHERE id=?", customer)
    return id


def guru(name, skills, tongues, years, rate, topics, stage, at):
    id = user(name, at=at)
    form = {"phone": "+91 00000 0" + str(random.randint(1000, 9999)), "legal_name": name, "city": "Pune", "strongest": skills[0], "paid_years": max(1, years - 2), "learned": "Guru or teacher", "other": "", "hours_a_day": 4, "when": "Evenings", "device": "Android", "heard": "A friend"}
    details = {"topics": topics, "avoid": "Health and court results", "method": "Lahiri ayanamsa, north Indian chart, Vimshottari dasha.", "remedies": "Mantra, diya, charity.", "certificates": ""}
    known = stage in ("video", "papers", "trial", "live")
    bio = f"This is a sample profile. {name} has practised {skills[0]} for {years} years and likes clear, simple answers. Ask one question at a time and you will get a direct reply, with a free remedy where one helps."
    M.db.run("INSERT INTO astrologers(id,name,skills,languages,years,bio,rate,share,status,created) VALUES(?,?,?,?,?,?,?,50,?,?)", id, name, json.dumps(skills), json.dumps(tongues), years, bio if known else "", rate, "approved" if stage in ("trial", "live") else "applied", at)
    M.db.run("INSERT INTO applications(id,stage,form,details,agreed,agreed_name,created,updated) VALUES(?,?,?,?,?,?,?,?)", id, stage, json.dumps(form), json.dumps(details if known else {}), at if stage in ("papers", "trial", "live") else None, name, at, at)
    if stage in ("papers", "trial", "live"):
        M.db.run("INSERT INTO papers(id,secret,hint,state,updated) VALUES(?,?,?,?,?)", id, P.lock({"pan": "ABCDE1234F", "gst": "", "upi": name.split()[-1].lower() + "@samplebank", "account": "", "ifsc": "", "emergency": "", "files": {}}),
                 json.dumps({"pan": "••••••234F", "pay": name.split()[-1].lower() + "@samplebank", "gst": False}), "sent" if stage == "papers" else "verified", at)
    start, off = random.choice((9, 11, 15, 17, 18)), random.randint(0, 6)
    evening = {str(d): [] if d == off else [[f"{start:02d}:00", f"{start + 5:02d}:00"]] for d in range(7)}
    M.db.run("INSERT INTO prefs VALUES(?,?)", id, json.dumps({"hours": evening, "replies": ["Namaste, I am opening your kundli now.", "Is your birth time exact, or a guess?"], "free_ok": True}))
    return M.db.one("SELECT * FROM astrologers WHERE id=?", id)


def seed(space):
    t, day = M.now(), 86400
    who = space.people
    who["admin"], who["customer"], who["applicant"] = user("Owner", "admin"), user("You"), user("New Astrologer")
    M.post(who["customer"], "wallet", "test", "test", 50000, "welcome")
    clients = [user(n, at=t - random.randint(5, 80) * day) for n in CLIENTS]
    for i, c in enumerate(clients):
        who[f"client{i}"] = c
    gurus = [guru(*g, t - 90 * day) for g in GURUS]
    for i, (name, skills, years, stage) in enumerate(WAITING):
        guru(name, skills, ["Hindi", "English"], years, 1500, ["career", "love"], stage, t - (4 - i) * day)
    me = gurus[0]
    who["astrologer"] = me["id"]
    M.db.run("UPDATE astrologers SET online=1,seen=? WHERE id<>?", t + 6 * 3600, me["id"])  # sample astrologers stay online
    chats = []
    for a in gurus:
        for _ in range(12 if a is me else 4 if a["name"] == "Kavya Nair" else 7):
            chats.append(past(random.choice(clients[:9]), a, t - random.randint(1, 44) * day - random.randint(0, 5) * 3600, random.randint(2, 14), random.choice([5, 5, 5, 4, 4, None]), random.choice(["", "Clear and kind.", "Answered straight away."])))
    past(clients[10], gurus[1], t - 9 * day, 0, None, free=3)  # used the free chat only
    bad = past(clients[1], gurus[2], t - day, 6, 1, "Took very long to reply.")
    M.db.run("INSERT INTO refunds VALUES(?,?,?,?,'open',?)", M.uid(), bad, clients[1], "Replies were very slow and I lost six minutes.", t - day / 2)
    M.db.run("INSERT INTO messages VALUES(?,?,?,?,?)", bad, 6, clients[1], "Hello? Are you there?", t - day + 200)
    missed = ask(clients[4], me, "missed", t - 7200, "Will my transfer go through?")
    M.db.run("UPDATE chats SET reason='customer_left',ended=? WHERE id=?", t - 6900, missed)
    regular = past(clients[0], me, t - 3 * day, 8, 5, "Third time here. Very patient.")
    M.db.run("INSERT INTO contacts(astrologer,customer,nickname,facts,grp) VALUES(?,?,'Asha, teacher','Looking for a school job in Pune. Prefers Hindi.','Regular') ON CONFLICT(astrologer,customer) DO NOTHING", me["id"], clients[0])
    today = M.india().date()
    for kind, line, due in (("note", "Interview on the 12th. Nervous about the demo class.", ""), ("remedy", "Diya on Saturday evenings for five weeks.", ""), ("reminder", "Ask how the interview went.", today.isoformat())):
        M.db.run("INSERT INTO notes(id,astrologer,customer,kind,body,due,chat,created) VALUES(?,?,?,?,?,?,?,?)", M.uid(), me["id"], clients[0], kind, line, due, "", t - 2 * day)
    M.db.run("INSERT INTO changes(id,astrologer,fields,state,created) VALUES(?,?,?,'open',?)", M.uid(), gurus[3]["id"], json.dumps({"rate": 2400, "languages": ["Kannada", "English", "Hindi"]}), t - day)
    M.db.run("INSERT INTO steps(id,astrologer,level,reason,appeal,state,created) VALUES(?,?,'warning','Slow replies in two chats this week.','My internet was down that day. It is fixed now.','appealed',?)", M.uid(), gurus[2]["id"], t - 2 * day)
    paid = M.uid()
    owed = M.balance(gurus[1]["id"], "earnings")
    M.post(gurus[1]["id"], "earnings", "test", "payout", -owed, paid, t - 3600)
    M.db.run("INSERT INTO payouts VALUES(?,?,'test',?,?,'open','',?)", paid, gurus[1]["id"], owed, "joshi@samplebank", t - 3600)
    ticket = M.uid()
    M.db.run("INSERT INTO tickets VALUES(?,?,'payment','Recharge not showing','open',?,?)", ticket, clients[2], t - 30 * 3600, t - 30 * 3600)
    M.db.run("INSERT INTO ticket_lines VALUES(?,?,0,?,?)", M.uid(), ticket, "I added ₹200 but my balance is the same.", t - 30 * 3600)
    M.db.run("INSERT INTO notes(id,astrologer,customer,kind,body,chat,created) VALUES(?,?,?,'followup','Namaste! How did things go after we spoke?',?,?)", M.uid(), gurus[1]["id"], who["customer"], past(who["customer"], gurus[1], t - 6 * day, 4, 5, "Very helpful."), t - 4 * day)
    M.db.run("UPDATE users SET free_used=0 WHERE id=?", who["customer"])


def find(token):
    s = spaces.get(token)
    if s and time.monotonic() - s.used > IDLE:
        del spaces[token]
        return None
    if s:
        s.used = time.monotonic()
        spaces.move_to_end(token)
    return s


def start():
    for k in [k for k, s in spaces.items() if time.monotonic() - s.used > IDLE]:
        del spaces[k]
    while len(spaces) >= MOST:
        spaces.popitem(last=False)
    s, token = Space(), secrets.token_urlsafe(24)
    mark = M.db.space.set(s)
    try:
        with s.store.tx():
            seed(s)
    finally:
        M.db.space.reset(mark)
    spaces[token] = s
    return token


@M.route("POST", "/practice", open_to_all=True)
def practice(user, data, request, response):
    role = data.get("role")
    if role == "leave":
        spaces.pop(request.cookies.get(COOKIE, ""), None)
        response.delete_cookie(COOKIE, path="/")
        return {"ok": True}
    if role not in ROLES:
        M.fail(422, "Choose who to be.")
    here = M.space()
    if not here:
        M.slow(request, "practice", 5)
        token = start()
        here = spaces[token]
        local = request.headers.get("host", "").startswith(("localhost", "127.", "test"))
        response.set_cookie(COOKIE, token, max_age=IDLE, httponly=True, secure=not local, samesite="lax", path="/")
    here.role = role
    return {"ok": True}
