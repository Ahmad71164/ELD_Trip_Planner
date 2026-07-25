"""
Hours-of-Service / ELD log simulation engine.

Implements the FMCSA property-carrying driver rules under the assumptions
given in the assessment brief:
    - 70-hour / 8-day on-duty limit (no 60/7 option)
    - 11-hour driving limit per duty day
    - 14-hour on-duty "driving window" per duty day
    - 30-minute break required after 8 cumulative hours of driving
    - 10 consecutive hours off duty resets the daily 11/14-hour clocks
    - 34 consecutive hours off duty resets the 70-hour/8-day clock
    - No adverse driving conditions exception is applied
    - Fueling stop (30 min, on-duty not driving) at least once every
      1,000 miles
    - 1 hour on-duty (not driving) at pickup, and 1 hour on-duty
      (not driving) at drop-off

The simulator is event-based: it advances through each leg of the trip
and produces 24-hour log pages where every day sums to exactly 24.0 hours.
"""

from dataclasses import dataclass, field
from datetime import datetime, timedelta

# Duty status codes match the four rows of the FMCSA daily log grid.
OFF_DUTY = "OFF"
SLEEPER = "SB"
DRIVING = "D"
ON_DUTY = "ON"

DAILY_DRIVE_LIMIT_HR = 11
DAILY_WINDOW_LIMIT_HR = 14
BREAK_REQUIRED_AFTER_DRIVE_HR = 8
BREAK_DURATION_HR = 0.5
RESET_OFF_DUTY_HR = 10
CYCLE_LIMIT_HR = 70
CYCLE_RESET_HR = 34
FUEL_INTERVAL_MILES = 1000
FUEL_STOP_HR = 0.5
PICKUP_DROPOFF_HR = 1.0
AVG_SPEED_MPH = 55.0


@dataclass
class Segment:
    start: datetime
    end: datetime
    status: str
    remark: str = ""
    location: str = ""
    miles: float = 0.0

    @property
    def hours(self) -> float:
        return (self.end - self.start).total_seconds() / 3600.0

    def to_dict(self):
        return {
            "start": self.start.isoformat(),
            "end": self.end.isoformat(),
            "status": self.status,
            "remark": self.remark,
            "location": self.location,
            "miles": round(self.miles, 1),
            "hours": round(self.hours, 2),
        }


@dataclass
class SimState:
    clock: datetime
    drive_today_hr: float = 0.0
    onduty_window_start: datetime = None
    drive_since_break_hr: float = 0.0
    cycle_used_hr: float = 0.0
    miles_since_fuel: float = 0.0
    segments: list = field(default_factory=list)
    stops_log: list = field(default_factory=list)

    def add(self, status, hours, remark="", location="", miles=0.0, stop_type=None):
        if hours <= 0:
            return
        start = self.clock
        end = start + timedelta(hours=hours)
        seg = Segment(start, end, status, remark, location, miles)
        self.segments.append(seg)
        self.clock = end

        if stop_type:
            self.stops_log.append({
                "type": stop_type,
                "label": remark,
                "location": location,
                "time": start.isoformat(),
                "duration_hours": round(hours, 2),
            })

        if status == DRIVING:
            self.drive_today_hr += hours
            self.drive_since_break_hr += hours
            self.cycle_used_hr += hours
            self.miles_since_fuel += miles
        elif status == ON_DUTY:
            self.cycle_used_hr += hours

        if status in (OFF_DUTY, SLEEPER):
            if hours >= RESET_OFF_DUTY_HR:
                self.drive_today_hr = 0.0
                self.drive_since_break_hr = 0.0
                self.onduty_window_start = None
            if hours >= CYCLE_RESET_HR:
                self.cycle_used_hr = 0.0

    def start_new_window_if_needed(self):
        if self.onduty_window_start is None:
            self.onduty_window_start = self.clock

    def window_elapsed_hr(self):
        if self.onduty_window_start is None:
            return 0.0
        return (self.clock - self.onduty_window_start).total_seconds() / 3600.0


def _drive_leg(
    state: SimState,
    distance_miles: float,
    avg_speed: float,
    origin_name: str,
    dest_name: str,
):
    """Consume a driving leg of `distance_miles`, inserting breaks / daily
    resets / fuel stops / cycle resets as required."""
    miles_left = distance_miles

    while miles_left > 1e-6:
        state.start_new_window_if_needed()

        hours_to_11 = DAILY_DRIVE_LIMIT_HR - state.drive_today_hr
        hours_to_14 = DAILY_WINDOW_LIMIT_HR - state.window_elapsed_hr()
        hours_to_break = BREAK_REQUIRED_AFTER_DRIVE_HR - state.drive_since_break_hr
        hours_to_cycle = CYCLE_LIMIT_HR - state.cycle_used_hr
        miles_to_fuel = FUEL_INTERVAL_MILES - state.miles_since_fuel
        hours_to_fuel = miles_to_fuel / avg_speed if miles_to_fuel > 0 else 0
        hours_left_for_leg = miles_left / avg_speed

        if hours_to_11 <= 1e-6 or hours_to_14 <= 1e-6:
            _insert_daily_reset(state, f"En route {origin_name} -> {dest_name}")
            continue
        if hours_to_cycle <= 1e-6:
            _insert_cycle_reset(state, f"En route {origin_name} -> {dest_name}")
            continue

        drive_chunk_hr = min(
            hours_left_for_leg,
            hours_to_11,
            hours_to_14,
            hours_to_break if hours_to_break > 0 else hours_left_for_leg,
            hours_to_fuel if hours_to_fuel > 0 else hours_left_for_leg,
        )
        drive_chunk_hr = max(drive_chunk_hr, 0)
        chunk_miles = drive_chunk_hr * avg_speed

        loc_desc = f"I-Highway ({origin_name} to {dest_name})"
        state.add(
            DRIVING,
            drive_chunk_hr,
            f"Driving en route to {dest_name}",
            location=loc_desc,
            miles=chunk_miles,
        )
        miles_left -= chunk_miles

        if miles_left <= 1e-6:
            break

        # Check triggered condition
        if state.drive_since_break_hr >= BREAK_REQUIRED_AFTER_DRIVE_HR - 1e-6:
            state.add(
                ON_DUTY,
                BREAK_DURATION_HR,
                "30-min mandatory rest break",
                location=f"Rest Area, En route to {dest_name}",
                stop_type="break",
            )
            state.drive_since_break_hr = 0.0
        elif state.miles_since_fuel >= FUEL_INTERVAL_MILES - 1e-6:
            state.add(
                ON_DUTY,
                FUEL_STOP_HR,
                "Fueling & vehicle check",
                location=f"Fuel Plaza, En route to {dest_name}",
                stop_type="fuel",
            )
            state.miles_since_fuel = 0.0
        elif (
            state.drive_today_hr >= DAILY_DRIVE_LIMIT_HR - 1e-6
            or state.window_elapsed_hr() >= DAILY_WINDOW_LIMIT_HR - 1e-6
        ):
            _insert_daily_reset(state, f"En route {origin_name} -> {dest_name}")
        elif state.cycle_used_hr >= CYCLE_LIMIT_HR - 1e-6:
            _insert_cycle_reset(state, f"En route {origin_name} -> {dest_name}")
        else:
            state.add(ON_DUTY, 0.1, "Short operational pause", location=loc_desc)


def _insert_daily_reset(state: SimState, location_info: str):
    state.add(
        SLEEPER,
        RESET_OFF_DUTY_HR,
        "10-hr required off-duty rest break",
        location=f"Truck Stop / Sleeper Berth ({location_info})",
        stop_type="rest",
    )


def _insert_cycle_reset(state: SimState, location_info: str):
    state.add(
        OFF_DUTY,
        CYCLE_RESET_HR,
        "34-hr restart (resets 70-hr / 8-day cycle clock)",
        location=f"Truck Plaza ({location_info})",
        stop_type="restart",
    )


def plan_trip(
    start_datetime: datetime,
    current_cycle_used_hr: float,
    cur_loc: str,
    pick_loc: str,
    drop_loc: str,
    leg1_miles: float,
    leg1_hours: float,
    leg2_miles: float,
    leg2_hours: float,
):
    """Simulate a trip advance through leg 1 (current->pickup) and leg 2 (pickup->dropoff)."""
    state = SimState(clock=start_datetime, cycle_used_hr=current_cycle_used_hr)

    # Initial Pre-trip inspection
    state.start_new_window_if_needed()
    state.add(
        ON_DUTY,
        0.25,
        "Pre-trip inspection",
        location=cur_loc,
        stop_type="origin",
    )

    # Leg 1: Current -> Pickup
    speed1 = leg1_miles / leg1_hours if leg1_hours > 0 else AVG_SPEED_MPH
    _drive_leg(state, leg1_miles, speed1, cur_loc, pick_loc)

    # Arrival at pickup
    state.add(
        ON_DUTY,
        PICKUP_DROPOFF_HR,
        "Loading freight at pickup location",
        location=pick_loc,
        stop_type="pickup",
    )

    # Leg 2: Pickup -> Dropoff
    speed2 = leg2_miles / leg2_hours if leg2_hours > 0 else AVG_SPEED_MPH
    _drive_leg(state, leg2_miles, speed2, pick_loc, drop_loc)

    # Arrival at dropoff
    state.add(
        ON_DUTY,
        PICKUP_DROPOFF_HR,
        "Unloading freight at drop-off location",
        location=drop_loc,
        stop_type="dropoff",
    )

    # Final Off-Duty
    state.add(
        OFF_DUTY,
        RESET_OFF_DUTY_HR,
        "Trip complete - Post-trip & Off Duty",
        location=drop_loc,
        stop_type="complete",
    )

    return state.segments, state.stops_log


def segments_to_daily_logs(segments, initial_cycle_used=0.0):
    """
    Slice flat segment list into calendar day pages (00:00 to 24:00).
    Fills pre-trip and post-trip hours on border days with OFF_DUTY so each
    day totals exactly 24.0 hours.
    Computes 70-hr/8-day cycle recaps per day.
    """
    if not segments:
        return []

    overall_start_date = segments[0].start.date()
    overall_end_date = segments[-1].end.date()

    # Split segments by day boundary.
    # Miles are only attributed to driving segments; when a driving segment
    # crosses midnight we prorate the miles by duration fraction.
    logs_by_day = {}
    for seg in segments:
        cursor = seg.start
        seg_total_secs = (seg.end - seg.start).total_seconds()
        while cursor < seg.end:
            day_date = cursor.date()
            midnight_next = datetime.combine(day_date + timedelta(days=1), datetime.min.time())
            piece_end = min(seg.end, midnight_next)
            piece_secs = (piece_end - cursor).total_seconds()
            # Prorate miles to avoid double-counting across midnight splits
            if seg.status == DRIVING and seg_total_secs > 0:
                piece_miles = seg.miles * (piece_secs / seg_total_secs)
            else:
                piece_miles = 0.0
            piece = Segment(cursor, piece_end, seg.status, seg.remark, seg.location, piece_miles)
            logs_by_day.setdefault(day_date, []).append(piece)
            cursor = piece_end

    # Build complete calendar days between overall_start_date and overall_end_date
    current_date = overall_start_date
    all_dates = []
    while current_date <= overall_end_date:
        all_dates.append(current_date)
        current_date += timedelta(days=1)

    result = []
    running_cycle = initial_cycle_used

    for d in all_dates:
        day_str = d.isoformat()
        day_segs = logs_by_day.get(d, [])
        day_start = datetime.combine(d, datetime.min.time())
        day_end = datetime.combine(d + timedelta(days=1), datetime.min.time())

        # Fill gap at start of day
        padded_segs = []
        if not day_segs:
            padded_segs.append(Segment(day_start, day_end, OFF_DUTY, "Off duty all day", "Off Duty"))
        else:
            if day_segs[0].start > day_start:
                padded_segs.append(Segment(day_start, day_segs[0].start, OFF_DUTY, "Off Duty prior to shift", "Off Duty"))
            for i, s in enumerate(day_segs):
                padded_segs.append(s)
                # Check gap between s.end and next s.start
                if i < len(day_segs) - 1 and day_segs[i + 1].start > s.end:
                    padded_segs.append(Segment(s.end, day_segs[i + 1].start, OFF_DUTY, "Off Duty interval", "Off Duty"))
            if day_segs[-1].end < day_end:
                padded_segs.append(Segment(day_segs[-1].end, day_end, OFF_DUTY, "Off Duty after shift", "Off Duty"))

        # Calculate totals — cap to exactly 24h via floating-point correction
        totals = {OFF_DUTY: 0.0, SLEEPER: 0.0, DRIVING: 0.0, ON_DUTY: 0.0}
        total_miles = 0.0
        for s in padded_segs:
            totals[s.status] += s.hours
            if s.status == DRIVING:
                total_miles += s.miles

        # Floating-point guard: if rounding yields 23.99… or 24.01… adjust OFF_DUTY by the delta
        day_sum = sum(totals.values())
        delta = 24.0 - day_sum
        if abs(delta) < 0.02:  # only correct tiny fp drift (< 1.2 min)
            totals[OFF_DUTY] = max(0.0, totals[OFF_DUTY] + delta)

        today_onduty = totals[DRIVING] + totals[ON_DUTY]
        cycle_prior = running_cycle

        # A 34-hr restart resets the 70-hr cycle clock.
        # Restarts can be OFF_DUTY *or* SLEEPER >= 34 hours.
        restart_today = any(
            s.hours >= 34.0 and s.status in (OFF_DUTY, SLEEPER)
            for s in padded_segs
        )
        if restart_today:
            running_cycle = today_onduty
        else:
            running_cycle += today_onduty

        cycle_available_tomorrow = max(0.0, CYCLE_LIMIT_HR - running_cycle)

        result.append({
            "date": day_str,
            "segments": [s.to_dict() for s in padded_segs],
            "totals": {k: round(v, 2) for k, v in totals.items()},
            "total_miles": round(total_miles, 1),
            "recap": {
                "cycle_limit": CYCLE_LIMIT_HR,
                "cycle_prior": round(cycle_prior, 2),
                "today_onduty": round(today_onduty, 2),
                "total_cycle_used": round(running_cycle, 2),
                "available_tomorrow": round(cycle_available_tomorrow, 2),
            },
        })

    return result
