import { useRef } from "react";

const ROWS = [
  { key: "OFF", label: "1. OFF DUTY", fullLabel: "1. OFF DUTY" },
  { key: "SB", label: "2. SLEEPER BERTH", fullLabel: "2. SLEEPER BERTH" },
  { key: "D", label: "3. DRIVING", fullLabel: "3. DRIVING" },
  { key: "ON", label: "4. ON DUTY", fullLabel: "4. ON DUTY (NOT DRIVING)" },
];

const LEFT_MARGIN = 180;
const RIGHT_MARGIN = 90;
const TOP_MARGIN = 50;
const ROW_HEIGHT = 45;
const HOURS = 24;
const GRID_WIDTH = 840;
const HOUR_WIDTH = GRID_WIDTH / HOURS;

// Round ISO timestamp to the nearest minute, returning total minutes since midnight (0–1440).
const toMinutes = (isoStr) => {
  const d = new Date(isoStr);
  const totalMinutes = d.getHours() * 60 + d.getMinutes() + Math.round(d.getSeconds() / 60);
  return Math.min(totalMinutes, 24 * 60); // cap at midnight
};

// Convert minute-of-day to SVG x coordinate.
const xForMinute = (m) => LEFT_MARGIN + (m / (24 * 60)) * GRID_WIDTH;

// Hour-aligned x for grid ticks.
const xForHour = (h) => LEFT_MARGIN + h * HOUR_WIDTH;

const yForRow = (rowIdx) => TOP_MARGIN + rowIdx * ROW_HEIGHT + ROW_HEIGHT / 2;

const formatTimeLabel = (isoStr) => {
  const d = new Date(isoStr);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
};

const STATUS_LABEL = {
  OFF: "Off Duty",
  SB: "Sleeper Berth",
  D: "Driving",
  ON: "On Duty (Not Driving)",
};

const STATUS_COLOR = {
  OFF: "#64748b",
  SB: "#8b5cf6",
  D: "#2563eb",
  ON: "#d97706",
};

export default function ELDLogSheet({ log, dayIndex, meta = {}, tripLabel = "" }) {
  const sheetRef = useRef(null);
  const rowIndex = (status) => ROWS.findIndex((r) => r.key === status);

  // ─────────────────────────────────────────────────────────────────────────────
  // Build a clean, deduplicated step-line.
  //
  // Algorithm:
  //  1. Collect all segments in time order (already sorted from the backend).
  //  2. Round every boundary to the nearest whole minute so that floating-point
  //     drift can never produce two slightly different x-values for the same event.
  //  3. Skip zero-duration spans.
  //  4. Merge adjacent spans that share the same status AND touch at the same
  //     minute boundary, so no double-back or redundant vertical lines appear.
  //  5. Draw:
  //       • One colored <path> per merged span  (horizontal line in that row).
  //       • One vertical <line> per boundary between consecutive spans (exactly
  //         one per status change — no duplicates).
  //       • One <circle> dot per genuine status-change timestamp plus start/end.
  // ─────────────────────────────────────────────────────────────────────────────

  // Step 1+2: convert segments to minute-precision spans
  const rawSpans = log.segments.map((seg) => {
    const ri = rowIndex(seg.status);
    return {
      status: seg.status,
      startM: toMinutes(seg.start),
      endM:   toMinutes(seg.end),
      rowY:   yForRow(ri >= 0 ? ri : 0),   // guard against unknown status
      color:  STATUS_COLOR[seg.status] || "#64748b",
    };
  });

  // Step 3+4: drop zero-duration and merge same-status neighbours
  const merged = [];
  for (const sp of rawSpans) {
    if (sp.startM >= sp.endM) continue; // skip zero-duration
    const last = merged[merged.length - 1];
    if (last && last.status === sp.status && last.endM === sp.startM) {
      // Extend previous span — avoids a redundant transition line
      last.endM = sp.endM;
    } else {
      merged.push({ ...sp });
    }
  }

  // Step 5a: one colored horizontal path per merged span
  const colorPaths = merged.map((sp) => ({
    d:      `M ${xForMinute(sp.startM).toFixed(2)},${sp.rowY.toFixed(2)} L ${xForMinute(sp.endM).toFixed(2)},${sp.rowY.toFixed(2)}`,
    color:  sp.color,
  }));

  // Step 5b: exactly one vertical transition line per status-change boundary
  const transitionLines = [];
  for (let i = 0; i < merged.length - 1; i++) {
    const cur = merged[i];
    const nxt = merged[i + 1];
    const tx  = xForMinute(cur.endM); // boundary x (cur.endM === nxt.startM after merging)
    transitionLines.push({
      x:  tx.toFixed(2),
      y1: Math.min(cur.rowY, nxt.rowY).toFixed(2),
      y2: Math.max(cur.rowY, nxt.rowY).toFixed(2),
    });
  }

  // Step 5c: dots only at the first point and at every genuine status-change boundary
  const dotPoints = [];
  merged.forEach((sp, i) => {
    const prevDifferent = i === 0 || merged[i - 1].status !== sp.status;
    if (prevDifferent) {
      dotPoints.push({ x: xForMinute(sp.startM), y: sp.rowY, color: sp.color });
    }
    if (i === merged.length - 1) {
      dotPoints.push({ x: xForMinute(sp.endM), y: sp.rowY, color: sp.color });
    }
  });

  // Remarks table data
  const statusChanges = [];
  log.segments.forEach((seg) => {
    if (seg.remark || seg.location) {
      statusChanges.push({
        time:     formatTimeLabel(seg.start),
        status:   STATUS_LABEL[seg.status] || seg.status,
        location: seg.location || "En route",
        remark:   seg.remark || "",
        hours:    seg.hours.toFixed(2),
        miles:    seg.miles > 0 ? `${seg.miles} mi` : "-",
      });
    }
  });

  const svgHeight  = TOP_MARGIN + ROWS.length * ROW_HEIGHT + 35;
  const svgWidth   = LEFT_MARGIN + GRID_WIDTH + RIGHT_MARGIN;
  const total24h   = ROWS.reduce((sum, r) => sum + (log.totals[r.key] || 0), 0);

  const handlePrint = () => window.print();

  return (
    <div className="eld-log-card">
      {/* Header bar */}
      <div className="eld-log-header-bar">
        <div className="eld-log-title-wrap">
          <span className="eld-day-badge">Day {dayIndex + 1}</span>
          <h3 className="eld-log-date">{log.date}</h3>
          <span className="eld-trip-subtitle">{tripLabel}</span>
        </div>
        <button onClick={handlePrint} className="eld-print-btn" title="Print this log sheet">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z" />
          </svg>
          Print
        </button>
      </div>

      {/* Form header metadata */}
      <div className="eld-form-header">
        <div className="form-header-title">
          <h2>DRIVER'S DAILY LOG</h2>
          <p>24-Hour Record · Property Carrying Driver · 70 Hr / 8 Day Schedule (49 CFR 395.8)</p>
        </div>

        <div className="form-meta-grid">
          <div className="meta-field">
            <span className="meta-label">Date</span>
            <span className="meta-value">{log.date}</span>
          </div>
          <div className="meta-field">
            <span className="meta-label">Total Miles Today</span>
            <span className="meta-value highlight">{log.total_miles} mi</span>
          </div>
          <div className="meta-field">
            <span className="meta-label">Truck / Tractor No.</span>
            <span className="meta-value">{meta.truck_number || "TRK-7740"}</span>
          </div>
          <div className="meta-field">
            <span className="meta-label">Trailer No.</span>
            <span className="meta-value">{meta.trailer_number || "TRL-9921"}</span>
          </div>

          <div className="meta-field span-2">
            <span className="meta-label">Carrier Name</span>
            <span className="meta-value">{meta.carrier_name || "Apex Logistics Freight LLC"}</span>
          </div>
          <div className="meta-field span-2">
            <span className="meta-label">Main Office Address</span>
            <span className="meta-value">{meta.carrier_address || "100 Freight Way, Chicago, IL"}</span>
          </div>

          <div className="meta-field">
            <span className="meta-label">Driver Name</span>
            <span className="meta-value">{meta.driver_name || "John Doe"}</span>
          </div>
          <div className="meta-field">
            <span className="meta-label">Shipping Doc / Commodity</span>
            <span className="meta-value">{meta.shipping_doc || "BOL-884021"}</span>
          </div>
          <div className="meta-field span-2">
            <span className="meta-label">Home Terminal Address</span>
            <span className="meta-value">{meta.home_terminal || "Chicago Terminal #4"}</span>
          </div>
        </div>
      </div>

      {/* SVG 24-Hour Grid Graph */}
      <div className="eld-svg-container">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="eld-grid-svg">
          <defs>
            <linearGradient id={`gridGrad-${dayIndex}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
          </defs>

          {/* Background fill */}
          <rect x={LEFT_MARGIN} y={TOP_MARGIN} width={GRID_WIDTH} height={ROWS.length * ROW_HEIGHT} fill={`url(#gridGrad-${dayIndex})`} />

          {/* Hour labels on top */}
          {Array.from({ length: HOURS + 1 }).map((_, h) => {
            const x     = xForHour(h);
            const label = h === 0 ? "Mid" : h === 12 ? "Noon" : h === 24 ? "Mid" : h > 12 ? `${h - 12}` : `${h}`;
            return (
              <g key={`hl-${h}`}>
                <text x={x} y={TOP_MARGIN - 12} className="svg-hour-text" textAnchor="middle">{label}</text>
                <line x1={x} y1={TOP_MARGIN - 6} x2={x} y2={TOP_MARGIN} stroke="#475569" strokeWidth={1.5} />
              </g>
            );
          })}

          {/* Grid lines and row labels */}
          {ROWS.map((row, i) => {
            const yTop     = TOP_MARGIN + i * ROW_HEIGHT;
            const yMid     = yTop + ROW_HEIGHT / 2;
            const hoursVal = (log.totals[row.key] || 0).toFixed(2);

            return (
              <g key={row.key}>
                <rect x="0" y={yTop} width={LEFT_MARGIN - 8} height={ROW_HEIGHT} fill="#f1f5f9" rx="4" />
                <text x="12" y={yMid + 4} className="svg-row-label">{row.fullLabel}</text>

                <rect x={LEFT_MARGIN} y={yTop} width={GRID_WIDTH} height={ROW_HEIGHT} fill="none" stroke="#cbd5e1" strokeWidth={1} />

                {/* 15-minute sub-ticks */}
                {Array.from({ length: HOURS * 4 + 1 }).map((_, q) => {
                  const x          = LEFT_MARGIN + (q / 4) * HOUR_WIDTH;
                  const isHour     = q % 4 === 0;
                  const isHalf     = q % 2 === 0;
                  const tickHeight = isHour ? ROW_HEIGHT : isHalf ? ROW_HEIGHT * 0.5 : ROW_HEIGHT * 0.3;
                  return (
                    <line key={q} x1={x} x2={x} y1={yTop} y2={yTop + tickHeight}
                      stroke={isHour ? "#94a3b8" : isHalf ? "#cbd5e1" : "#e2e8f0"}
                      strokeWidth={isHour ? 1 : 0.5}
                    />
                  );
                })}

                <rect x={LEFT_MARGIN + GRID_WIDTH + 8} y={yTop} width={RIGHT_MARGIN - 12} height={ROW_HEIGHT} fill="#f8fafc" stroke="#cbd5e1" rx="4" />
                <text x={LEFT_MARGIN + GRID_WIDTH + (RIGHT_MARGIN - 12) / 2 + 8} y={yMid + 4} className="svg-total-text" textAnchor="middle">
                  {hoursVal} h
                </text>
              </g>
            );
          })}

          {/* ── Duty-Status Graph ─────────────────────────────────────────────── */}

          {/* Layer 1: Horizontal colored segments (one per merged status block) */}
          {colorPaths.map((cp, i) => (
            <path key={`seg-${i}`} d={cp.d} fill="none" stroke={cp.color} strokeWidth={3.5} strokeLinecap="square" />
          ))}

          {/* Layer 2: Vertical transition lines (exactly one per status change) */}
          {transitionLines.map((tl, i) => (
            <line key={`tl-${i}`} x1={tl.x} x2={tl.x} y1={tl.y1} y2={tl.y2}
              stroke="#1e293b" strokeWidth={2.5} strokeLinecap="square" />
          ))}

          {/* Layer 3: Status-change dots (only at genuine boundaries) */}
          {dotPoints.map((dp, i) => (
            <circle key={`dot-${i}`} cx={dp.x.toFixed(2)} cy={dp.y.toFixed(2)} r={4}
              fill={dp.color} stroke="#ffffff" strokeWidth={1.5} />
          ))}

          {/* Total 24h summary box */}
          <rect x={LEFT_MARGIN + GRID_WIDTH + 8} y={TOP_MARGIN + ROWS.length * ROW_HEIGHT + 6} width={RIGHT_MARGIN - 12} height={24} fill="#1e293b" rx="4" />
          <text x={LEFT_MARGIN + GRID_WIDTH + (RIGHT_MARGIN - 12) / 2 + 8} y={TOP_MARGIN + ROWS.length * ROW_HEIGHT + 22}
            fill="#ffffff" fontSize="11" fontWeight="700" textAnchor="middle">
            {total24h.toFixed(1)} Total
          </text>
        </svg>
      </div>

      {/* Form Bottom Grid: Remarks Table + 70-Hour Recap */}
      <div className="eld-bottom-section">
        {/* Left: Remarks Table */}
        <div className="eld-remarks-block">
          <h4>REMARKS &amp; DUTY STATUS LOG</h4>
          <table className="remarks-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Duty Status</th>
                <th>Location / City, State</th>
                <th>Activity / Remarks</th>
                <th>Miles</th>
              </tr>
            </thead>
            <tbody>
              {statusChanges.map((item, idx) => (
                <tr key={idx}>
                  <td className="time-col">{item.time}</td>
                  <td>
                    <span className={`status-badge status-${item.status.toLowerCase().replace(/\s+/g, "-")}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="location-col">{item.location}</td>
                  <td className="remark-col">{item.remark}</td>
                  <td className="miles-col">{item.miles}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Right: 70-Hour / 8-Day Driver Recap Box */}
        <div className="eld-recap-block">
          <h4>70-HR / 8-DAY RECAP</h4>
          <div className="recap-table">
            <div className="recap-row">
              <span className="recap-label">A. 70-Hr / 8-Day Limit</span>
              <span className="recap-val">{log.recap?.cycle_limit || 70.0} hrs</span>
            </div>
            <div className="recap-row">
              <span className="recap-label">B. Cycle Hours Prior to Today</span>
              <span className="recap-val">{log.recap?.cycle_prior || 0.0} hrs</span>
            </div>
            <div className="recap-row">
              <span className="recap-label">C. On-Duty Hours Today (D + ON)</span>
              <span className="recap-val highlight">{log.recap?.today_onduty || 0.0} hrs</span>
            </div>
            <div className="recap-row total-row">
              <span className="recap-label">D. Total On-Duty Hours (B + C)</span>
              <span className="recap-val">{log.recap?.total_cycle_used || 0.0} hrs</span>
            </div>
            <div className="recap-row avail-row">
              <span className="recap-label">E. Available Hours Tomorrow</span>
              <span className="recap-val avail">{log.recap?.available_tomorrow || 0.0} hrs</span>
            </div>
          </div>

          {/* Driver Signature Certification Box */}
          <div className="driver-signature-box">
            <span className="sig-label">Driver's Signature &amp; Certification</span>
            <p className="sig-statement">I certify these entries are true and correct.</p>
            <div className="sig-line">
              <span className="sig-handwritten">{meta.driver_name || "John Doe"}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
