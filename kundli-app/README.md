# Kundli app

Account-free public version of the kundli module. It reuses `public/kundli.js` and `chart-service`; charts are kept in the visitor's browser and birth details are not stored on the server.

    pip3 install -r chart-service/requirements.txt
    python3 -m uvicorn server:app --app-dir kundli-app --port 8000

Open http://localhost:8000. Docker: `docker build -f kundli-app/Dockerfile -t kundli . && docker run -p 8080:8080 kundli` from the repository root.
Place data: GeoNames (CC BY 4.0), rebuilt with `build_places.py`.
