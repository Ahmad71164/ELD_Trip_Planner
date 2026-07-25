from datetime import datetime

from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .services import routing, hos


@api_view(["POST"])
def plan_trip_view(request):
    """
    Request body:
    {
        "current_location": "Chicago, IL",
        "pickup_location": "Indianapolis, IN",
        "dropoff_location": "Nashville, TN",
        "current_cycle_used_hours": 12.5,
        "start_datetime": "2026-07-25T06:00:00",
        "driver_name": "John Doe",
        "carrier_name": "Swift Logistics LLC",
        "carrier_address": "100 Highway Rd, Richmond VA",
        "truck_number": "TRK-9082",
        "trailer_number": "TRL-4412",
        "shipping_doc": "BOL-99201"
    }

    Response:
    {
        "route": { geometry, distance_miles, duration_hours, stops:[...] },
        "logs": [ {date, segments, totals, total_miles, recap}, ... ],
        "summary": { total_miles, total_driving_hours, total_on_duty_hours, num_log_days },
        "meta": { driver_name, carrier_name, carrier_address, truck_number, trailer_number, shipping_doc }
    }
    """
    data = request.data
    required = ["current_location", "pickup_location", "dropoff_location", "current_cycle_used_hours"]
    missing = [f for f in required if f not in data or data[f] in (None, "")]
    if missing:
        return Response(
            {"error": f"Missing required field(s): {', '.join(missing)}"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        cycle_used = float(data["current_cycle_used_hours"])
    except (TypeError, ValueError):
        return Response({"error": "current_cycle_used_hours must be a number"}, status=400)

    start_dt_raw = data.get("start_datetime")
    if start_dt_raw:
        try:
            start_dt = datetime.fromisoformat(start_dt_raw)
        except ValueError:
            start_dt = datetime.utcnow()
    else:
        start_dt = datetime.utcnow()

    cur_loc = data["current_location"].strip()
    pick_loc = data["pickup_location"].strip()
    drop_loc = data["dropoff_location"].strip()

    try:
        cur = routing.geocode(cur_loc)
        pick = routing.geocode(pick_loc)
        drop = routing.geocode(drop_loc)
        full_route = routing.route([cur, pick, drop])
    except Exception as e:
        return Response({"error": f"Routing/geocoding failed: {e}"}, status=502)

    leg1, leg2 = full_route["legs"][0], full_route["legs"][1]

    segments, stops_log = hos.plan_trip(
        start_datetime=start_dt,
        current_cycle_used_hr=cycle_used,
        cur_loc=cur_loc,
        pick_loc=pick_loc,
        drop_loc=drop_loc,
        leg1_miles=leg1["distance_miles"],
        leg1_hours=leg1["duration_hours"],
        leg2_miles=leg2["distance_miles"],
        leg2_hours=leg2["duration_hours"],
    )
    logs = hos.segments_to_daily_logs(segments, initial_cycle_used=cycle_used)

    stops = [
        {"label": f"Start: {cur_loc}", "lat": cur[0], "lon": cur[1], "type": "origin"},
        {"label": f"Pickup: {pick_loc}", "lat": pick[0], "lon": pick[1], "type": "pickup"},
        {"label": f"Drop-off: {drop_loc}", "lat": drop[0], "lon": drop[1], "type": "dropoff"},
    ]

    total_driving_hours = sum(s["totals"]["D"] for s in logs)
    total_on_duty_hours = sum(s["totals"]["D"] + s["totals"]["ON"] for s in logs)

    meta = {
        "driver_name": data.get("driver_name", "John Doe").strip() or "John Doe",
        "carrier_name": data.get("carrier_name", "Apex Logistics Freight").strip() or "Apex Logistics Freight",
        "carrier_address": data.get("carrier_address", "100 Freight Way, Chicago, IL").strip() or "100 Freight Way, Chicago, IL",
        "home_terminal": data.get("home_terminal", "Chicago Terminal #4").strip() or "Chicago Terminal #4",
        "truck_number": data.get("truck_number", "TRK-7740").strip() or "TRK-7740",
        "trailer_number": data.get("trailer_number", "TRL-9921").strip() or "TRL-9921",
        "shipping_doc": data.get("shipping_doc", "BOL-884021").strip() or "BOL-884021",
    }

    return Response({
        "route": {
            "geometry": full_route["geometry"],
            "distance_miles": round(full_route["distance_miles"], 1),
            "duration_hours": round(full_route["duration_hours"], 2),
            "stops": stops,
            "stops_log": stops_log,
        },
        "logs": logs,
        "summary": {
            "total_miles": round(full_route["distance_miles"], 1),
            "total_driving_hours": round(total_driving_hours, 2),
            "total_on_duty_hours": round(total_on_duty_hours, 2),
            "num_log_days": len(logs),
            "start_time": segments[0].start.isoformat() if segments else "",
            "end_time": segments[-1].end.isoformat() if segments else "",
        },
        "meta": meta,
    })
