# SPDX-License-Identifier: AGPL-3.0-only
"""One small SQL layer over Postgres (DATABASE_URL) or SQLite."""
import os
import sqlite3
import threading
from contextlib import contextmanager
from contextvars import ContextVar

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL,free_used BIGINT NOT NULL DEFAULT 0,blocked BIGINT NOT NULL DEFAULT 0,created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS logins(token TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS astrologers(id TEXT PRIMARY KEY,name TEXT NOT NULL,skills TEXT NOT NULL,languages TEXT NOT NULL,years BIGINT NOT NULL,bio TEXT NOT NULL,rate BIGINT NOT NULL,share BIGINT NOT NULL,status TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',online BIGINT NOT NULL DEFAULT 0,seen DOUBLE PRECISION NOT NULL DEFAULT 0,created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS wallets(user_id TEXT NOT NULL,account TEXT NOT NULL,mode TEXT NOT NULL,balance BIGINT NOT NULL,PRIMARY KEY(user_id,account,mode));
CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,account TEXT NOT NULL,mode TEXT NOT NULL,kind TEXT NOT NULL,amount BIGINT NOT NULL,ref TEXT NOT NULL,created DOUBLE PRECISION NOT NULL,UNIQUE(user_id,account,mode,kind,ref));
CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,customer TEXT NOT NULL,astrologer TEXT NOT NULL,mode TEXT NOT NULL,state TEXT NOT NULL,topic TEXT NOT NULL,birth TEXT NOT NULL,rate BIGINT NOT NULL,share BIGINT NOT NULL,free_minutes BIGINT NOT NULL,paid_minutes BIGINT NOT NULL DEFAULT 0,created DOUBLE PRECISION NOT NULL,accepted DOUBLE PRECISION,started DOUBLE PRECISION,ended DOUBLE PRECISION,reason TEXT NOT NULL DEFAULT '',seen_customer DOUBLE PRECISION NOT NULL,seen_astrologer DOUBLE PRECISION NOT NULL DEFAULT 0,replies BIGINT NOT NULL DEFAULT 0,rating BIGINT,review TEXT NOT NULL DEFAULT '',refunded BIGINT NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS chats_customer ON chats(customer,created);
CREATE INDEX IF NOT EXISTS chats_astrologer ON chats(astrologer,state,created);
CREATE TABLE IF NOT EXISTS messages(chat TEXT NOT NULL,n BIGINT NOT NULL,sender TEXT NOT NULL,body TEXT NOT NULL,created DOUBLE PRECISION NOT NULL,PRIMARY KEY(chat,n));
CREATE TABLE IF NOT EXISTS topups(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,amount BIGINT NOT NULL,state TEXT NOT NULL,payment TEXT NOT NULL DEFAULT '',created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS refunds(id TEXT PRIMARY KEY,chat TEXT UNIQUE NOT NULL,customer TEXT NOT NULL,reason TEXT NOT NULL,state TEXT NOT NULL,created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS payouts(id TEXT PRIMARY KEY,astrologer TEXT NOT NULL,mode TEXT NOT NULL,amount BIGINT NOT NULL,send_to TEXT NOT NULL,state TEXT NOT NULL,reference TEXT NOT NULL DEFAULT '',created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,data TEXT NOT NULL,version BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY,value BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS applications(id TEXT PRIMARY KEY,stage TEXT NOT NULL,form TEXT NOT NULL,details TEXT NOT NULL DEFAULT '{}',scores TEXT NOT NULL DEFAULT '{}',note TEXT NOT NULL DEFAULT '',quiz BIGINT NOT NULL DEFAULT 0,agreed DOUBLE PRECISION,agreed_name TEXT NOT NULL DEFAULT '',created DOUBLE PRECISION NOT NULL,updated DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS papers(id TEXT PRIMARY KEY,secret TEXT NOT NULL,hint TEXT NOT NULL,state TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',hold DOUBLE PRECISION NOT NULL DEFAULT 0,updated DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS prefs(id TEXT PRIMARY KEY,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS changes(id TEXT PRIMARY KEY,astrologer TEXT NOT NULL,fields TEXT NOT NULL,state TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS contacts(astrologer TEXT NOT NULL,customer TEXT NOT NULL,nickname TEXT NOT NULL DEFAULT '',facts TEXT NOT NULL DEFAULT '',grp TEXT NOT NULL DEFAULT '',blocked BIGINT NOT NULL DEFAULT 0,muted BIGINT NOT NULL DEFAULT 0,PRIMARY KEY(astrologer,customer));
CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,astrologer TEXT NOT NULL,customer TEXT NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,due TEXT NOT NULL DEFAULT '',state TEXT NOT NULL DEFAULT 'open',chat TEXT NOT NULL DEFAULT '',created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS tickets(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,kind TEXT NOT NULL,subject TEXT NOT NULL,state TEXT NOT NULL,created DOUBLE PRECISION NOT NULL,updated DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS ticket_lines(id TEXT PRIMARY KEY,ticket TEXT NOT NULL,team BIGINT NOT NULL,body TEXT NOT NULL,created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS steps(id TEXT PRIMARY KEY,astrologer TEXT NOT NULL,level TEXT NOT NULL,reason TEXT NOT NULL,appeal TEXT NOT NULL DEFAULT '',state TEXT NOT NULL,created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS quality(chat TEXT PRIMARY KEY,reviewer TEXT NOT NULL,scores TEXT NOT NULL,note TEXT NOT NULL,created DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS staff(id TEXT PRIMARY KEY,roles TEXT NOT NULL)
"""


class Store:
    def __init__(self, url=None, path=None):
        self.url, self.path = url, path
        self.lock, self.link = threading.RLock(), None

    @property
    def lasting(self):
        return bool(self.url)

    def _open(self):
        if self.url:
            import psycopg
            from psycopg.rows import dict_row
            link = psycopg.connect(self.url, row_factory=dict_row, connect_timeout=10)
        else:
            link = sqlite3.connect(self.path or ":memory:", check_same_thread=False)
            link.row_factory = sqlite3.Row
        self.link = link
        for statement in SCHEMA.strip().split(";\n"):
            link.execute(statement)
        link.commit()

    @contextmanager
    def tx(self):
        """Serialised transaction: all money and queue changes run one at a time."""
        with self.lock:
            if self.link is not None and self.url:
                try:
                    self.link.execute("SELECT 1")
                except Exception:
                    self.link = None
            if self.link is None:
                self._open()
            try:
                if self.url:  # also holds during a deploy, when two servers overlap
                    self.link.execute("SELECT pg_advisory_xact_lock(7203)")
                yield self
                self.link.commit()
            except BaseException:
                try:
                    self.link.rollback()
                except Exception:
                    self.link = None
                raise

    def run(self, sql, *args):
        return self.link.execute(sql.replace("?", "%s") if self.url else sql, args)

    def all(self, sql, *args):
        return [dict(r) for r in self.run(sql, *args).fetchall()]

    def one(self, sql, *args):
        rows = self.all(sql, *args)
        return rows[0] if rows else None


class Door:
    """The real database, unless this request belongs to a practice space."""
    def __init__(self, main):
        self.main = main
        self.space = ContextVar("space", default=None)

    def __getattr__(self, name):
        space = self.space.get()
        return getattr(space.store if space else self.main, name)


def from_env():
    url = os.environ.get("DATABASE_URL", "").strip()
    return Store(url=url) if url else Store(path=os.environ.get("MARKET_DB", ":memory:"))
