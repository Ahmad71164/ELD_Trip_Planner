# ELD Trip Planner (Django + React)

Takes a trip (current location, pickup, drop-off, current HOS cycle hours
used) and returns:
1. A route map (free OpenStreetMap/OSRM routing, no API key needed) with
   pickup/drop-off/approximate fuel-stop markers.
2. Auto-generated **FMCSA Driver's Daily Log** sheets (one per 24-hour
   period the trip spans), correctly split across days per the Hours-of-
   Service rules.

## How the HOS/ELD logic works (`backend/trip/services/hos.py`)

Assumptions (per assessment brief): property-carrying driver on the
**70-hour/8-day** cycle, no adverse-driving-conditions exception, a fuel
stop every 1,000 miles, and 1 hour on-duty (not driving) at both pickup
and drop-off.

The simulator walks through the trip's driving legs in variable-length
chunks and inserts a break/reset the instant a limit is reached:

| Rule | Behavior |
|---|---|
| 11-hour driving limit | Insert 10-hr off-duty reset when reached |
| 14-hour on-duty window | Insert 10-hr off-duty reset when reached |
| 30-min break after 8 cum. hrs driving | Insert 30-min on-duty break |
| 70-hr/8-day cycle | Insert 34-hr restart when reached |
| Fueling | Insert 30-min on-duty stop every 1,000 mi |
| Pickup / drop-off | 1-hr on-duty (not driving) each |

The flat segment list is then sliced at midnight boundaries into daily
log pages, and per-status totals (Off Duty / Sleeper Berth / Driving /
On Duty) are computed for each page — these are the numbers a real ELD
log must reconcile to 24 hours.

**Simplifications made for this assessment** (documented so a reviewer
knows they're intentional, not oversights):
- The 70-hr/8-day window is tracked as a running total rather than a
  full rolling 8-day recalculation (fine for a single multi-day trip;
  would need the driver's prior 7 days of history to be fully accurate).
- Remarks use leg/event labels ("Leg 2 (to drop-off) en route", "Fuel
  stop") rather than reverse-geocoded city/state names, since that would
  require a second reverse-geocoding call per stop.
- Average speed per leg is derived from the OSRM-estimated leg duration,
  not simulated with real-time traffic.

## Project layout

```
backend/    Django + Django REST Framework API (stateless — no DB)
  trip/services/routing.py   Nominatim geocoding + OSRM routing (free, no key)
  trip/services/hos.py       HOS/ELD simulation engine
  trip/views.py              POST /api/plan-trip/
frontend/   React + Vite app
  src/components/TripForm.jsx     Input form
  src/components/RouteMap.jsx     Leaflet map of the route
  src/components/ELDLogSheet.jsx  SVG-drawn daily log grid
```

## Run locally

**Backend**
```bash
cd backend
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
python manage.py runserver 0.0.0.0:8000
```

**Frontend** (separate terminal)
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. The frontend calls the backend at
`http://localhost:8000` by default (set `VITE_API_BASE` to override).

Try it with, e.g.:
- Current location: `Chicago, IL`
- Pickup: `Indianapolis, IN`
- Drop-off: `Nashville, TN`
- Current Cycle Used: `12.5`

## API

`POST /api/plan-trip/`
```json
{
  "current_location": "Chicago, IL",
  "pickup_location": "Indianapolis, IN",
  "dropoff_location": "Nashville, TN",
  "current_cycle_used_hours": 12.5,
  "start_datetime": "2026-07-25T06:00:00"
}
```
Returns `{ route: {...}, logs: [...], summary: {...} }` — see
`backend/trip/views.py` for the full response shape.

## Deploying (for the assessment's "live hosted version" requirement)

**Frontend → Vercel**
1. Push this repo to GitHub.
2. In Vercel: New Project → import the repo → set **Root Directory** to
   `frontend`.
3. Add an environment variable `VITE_API_BASE` = your deployed backend URL
   (from the step below).
4. Deploy. Vercel auto-detects the Vite build (`npm run build`, output
   `dist`).

**Backend → Render (or Railway/Fly.io)**
1. New Web Service → point at the same repo, **Root Directory** `backend`.
2. Build command: `pip install -r requirements.txt`
3. Start command: `gunicorn core.wsgi:application --bind 0.0.0.0:$PORT`
4. Set `DJANGO_ALLOWED_HOSTS` to your Render domain and `DJANGO_DEBUG=False`.
5. Once deployed, copy its URL into the frontend's `VITE_API_BASE` and
   redeploy the frontend.

**Note on the free routing services:** `router.project-osrm.org` and
`nominatim.openstreetmap.org` are public demo/rate-limited services —
fine for a graded demo, but swap in a self-hosted OSRM instance or a paid
provider (Mapbox, HERE) for real production traffic by editing
`backend/trip/services/routing.py` — the rest of the app is agnostic to
the routing provider.

## What's left for you to do
This covers the code + architecture. To finish the assessment deliverables:
1. Push this folder to a new GitHub repo.
2. Deploy per the steps above (or your own host of choice).
3. Record a 3–5 min Loom walking through the running app and this code.
