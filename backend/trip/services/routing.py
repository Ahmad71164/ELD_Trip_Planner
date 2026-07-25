"""
Routing + geocoding using free, no-API-key services:
    - Nominatim (OpenStreetMap) for geocoding place names -> lat/lon
    - OSRM public demo server for turn-by-turn route geometry/distance/duration

NOTE: the OSRM public demo server (router.project-osrm.org) and Nominatim
(nominatim.openstreetmap.org) are rate-limited, best-effort public services.
For production use, swap in a self-hosted OSRM instance or a paid provider
(Mapbox/HERE/Google) via the same interface below.
"""

import requests

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
OSRM_URL = "https://router.project-osrm.org/route/v1/driving"

HEADERS = {"User-Agent": "eld-trip-planner-assessment/1.0"}


def geocode(place_name: str):
    """Return (lat, lon) for a free-text place name."""
    resp = requests.get(
        NOMINATIM_URL,
        params={"q": place_name, "format": "json", "limit": 1},
        headers=HEADERS,
        timeout=10,
    )
    resp.raise_for_status()
    data = resp.json()
    if not data:
        raise ValueError(f"Could not geocode location: {place_name}")
    return float(data[0]["lat"]), float(data[0]["lon"])


def route(coords):
    """
    coords: list of (lat, lon) tuples, in travel order (2 or more points).
    Returns dict: { geometry: GeoJSON LineString coords [[lon,lat], ...],
                     distance_miles, duration_hours, legs: [ {distance_miles, duration_hours} ] }
    """
    coord_str = ";".join(f"{lon},{lat}" for lat, lon in coords)
    url = f"{OSRM_URL}/{coord_str}"
    resp = requests.get(
        url,
        params={"overview": "full", "geometries": "geojson", "steps": "false"},
        headers=HEADERS,
        timeout=20,
    )
    resp.raise_for_status()
    data = resp.json()
    if data.get("code") != "Ok" or not data.get("routes"):
        raise ValueError(f"Routing failed: {data.get('message', data.get('code'))}")

    r = data["routes"][0]
    legs = [
        {
            "distance_miles": leg["distance"] / 1609.34,
            "duration_hours": leg["duration"] / 3600.0,
        }
        for leg in r["legs"]
    ]
    return {
        "geometry": r["geometry"]["coordinates"],  # [ [lon, lat], ... ]
        "distance_miles": r["distance"] / 1609.34,
        "duration_hours": r["duration"] / 3600.0,
        "legs": legs,
    }
