# Kundli app

Account-free public version of the kundli module. It reuses `public/kundli.js` and `chart-service`; charts are kept in the visitor's browser and birth details are not stored on the server.

    pip3 install -r chart-service/requirements.txt
    python3 -m uvicorn server:app --app-dir kundli-app --port 8000

Open http://localhost:8000. Docker: `docker build -f kundli-app/Dockerfile -t kundli . && docker run -p 8080:8080 kundli` from the repository root.
Place data: GeoNames (CC BY 4.0), rebuilt with `build_places.py`.

Tools: kundli, matching, panchang, dosha and Sade Sati, rashi, transits, festivals, tarot (seven pulls) and numerology, in English and Hindi. Calculations are in `tools.py`; run `python3 -m pytest kundli-app/tests`.

## Consultations

`market.py` holds accounts, wallet, queue, per-minute billing, payouts and admin; `store.py` is the database layer. All amounts are paise and every change is a ledger row.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres. Without it, data lives in memory and is lost on restart |
| `ADMIN_CODE` | 16+ characters. Entered once on the account page to open admin |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Turn on real payments (also needs `DATABASE_URL`) |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook at `/api/m/wallet/webhook`, event `payment.captured` |

Until payments are on, the site runs in test mode with free credits. Clear test data in admin before going live. Tests: set `TEST_DATABASE_URL` to run them on Postgres.

## Joining, profiles, CRM and office

- `people.py`: joining steps, interview scores, papers, profile approvals, the astrologer's customer records, statements, help requests, staff roles, quality checks, rota, accounts and the Tally/CSV files.
- `practice.py`: practice mode at `/practice`. Each visitor gets a private in-memory copy with made-up people and can act as customer, applicant, astrologer or owner. It never touches the real database.
- `PAPERS_KEY` (a Fernet key) encrypts PAN and bank details. Papers can only be sent when both `PAPERS_KEY` and `DATABASE_URL` are set. Losing the key makes saved papers unreadable.
- Opening papers or a transcript, and every decision made in the office, is written to the audit log.
- Rashifal and muhurat rules are in `tools.py`. Wedding dates are tested against the published Delhi list for January and February 2027.
