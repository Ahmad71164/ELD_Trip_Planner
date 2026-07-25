import { useState } from "react";
import TripForm from "./components/TripForm.jsx";
import RouteMap from "./components/RouteMap.jsx";
import ELDLogSheet from "./components/ELDLogSheet.jsx";
import { planTrip } from "./api.js";

/* ── Reusable SVG icon wrapper ─────────────────────────────────────────────── */
function Icon({ children, size = 16, style, className }) {
  return (
    <svg
      width={size} height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
      className={className}
    >
      {children}
    </svg>
  );
}

/* ── Path constants ──────────────────────────────────────────────────────────── */
const P = {
  truck: (
    <>
      <rect x="1" y="3" width="15" height="13" rx="1" />
      <path d="M16 8h4l3 3v5h-7V8z" />
      <circle cx="5.5" cy="18.5" r="2.5" />
      <circle cx="18.5" cy="18.5" r="2.5" />
    </>
  ),
  route:     "M3 12h.01M12 3a9 9 0 0 1 9 9 9 9 0 0 1-9 9 9 9 0 0 1-9-9 9 9 0 0 1 9-9zm0 0v6l3 3",
  ruler:     "M21.3 8.7 8.7 21.3c-.8.8-2 .8-2.8 0l-1.9-1.9c-.8-.8-.8-2 0-2.8L16.6 3.9c.8-.8 2-.8 2.8 0l1.9 1.9c.8.8.8 2 0 2.8z",
  clock:     (<><circle cx="12" cy="12" r="10"/><path d="M12 6v6l3 3"/></>),
  clipboard: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2",
  calendar:  "M3 9h18M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2M3 9v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9M8 3v4M16 3v4",
  map:       "M3 7l6-4 6 4 6-4v14l-6 4-6-4-6 4V7z",
  layers:    "M2 17l10 5 10-5M2 12l10 5 10-5M12 2L2 7l10 5 10-5-10-5z",
  activity:  "M22 12h-4l-3 9L9 3l-3 9H2",
  alert:     "M10.3 3.3L2.1 17.5A2 2 0 0 0 3.8 20.5h16.4a2 2 0 0 0 1.7-3L13.7 3.3a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01",
};

/* ── Animated result entrance ─────────────────────────────────────────────── */
const itemStyle = (delay) => ({
  animation: `fadeUp 260ms cubic-bezier(.4,0,.2,1) ${delay}ms both`,
});

export default function App() {
  const [result, setResult]           = useState(null);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState("");
  const [activeTab, setActiveTab]     = useState("map");
  const [selectedDayTab, setSelectedDayTab] = useState("all");
  const [tripLabel, setTripLabel]     = useState("");

  const handleSubmit = async (payload) => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const data = await planTrip(payload);
      setResult(data);
      setTripLabel(`${payload.current_location} → ${payload.pickup_location} → ${payload.dropoff_location}`);
      setActiveTab("map");
      setSelectedDayTab("all");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const fmt = (iso) => {
    if (!iso) return "";
    return new Date(iso).toLocaleString([], {
      weekday: "short", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  };

  return (
    <div className="app-container">

      {/* ── HEADER ─────────────────────────────────────────────────────────── */}
      <header className="app-header">
        <div className="header-inner">
          <div className="brand-wrap">
            <Icon size={34} className="brand-icon">
              {P.truck}
            </Icon>
            <div>
              <div className="brand-name">ELD Trip Planner</div>
              <div className="brand-sub">FMCSA Hours-of-Service Engine &amp; Daily Log Generator</div>
            </div>
          </div>
          <div className="header-tags">
            <span className="header-tag">70-HR / 8-Day</span>
            <span className="header-tag">Property Carrier</span>
          </div>
        </div>
      </header>

      {/* ── MAIN ───────────────────────────────────────────────────────────── */}
      <main className="app-main">

        <TripForm onSubmit={handleSubmit} loading={loading} />

        {error && (
          <div className="app-error-banner" role="alert">
            <Icon size={16} className="error-icon">
              <path d={P.alert} />
            </Icon>
            <div>
              <strong>Routing error:</strong> {error}
            </div>
          </div>
        )}

        {result && (
          <div className="results-container">

            {/* ── KPI Row ─────────────────────────────────────────────────── */}
            <div className="kpi-dashboard">
              {[
                {
                  icon: <path d={P.ruler} />,
                  label: "Total Distance",
                  value: `${result.summary.total_miles.toLocaleString()} mi`,
                  delay: 0,
                },
                {
                  icon: P.clock,
                  label: "Drive Time",
                  value: `${result.summary.total_driving_hours} h`,
                  delay: 50,
                },
                {
                  icon: <path d={P.clipboard} />,
                  label: "Total On-Duty",
                  value: `${result.summary.total_on_duty_hours} h`,
                  delay: 100,
                },
                {
                  icon: <path d={P.calendar} />,
                  label: "Log Pages",
                  value: `${result.summary.num_log_days} days`,
                  delay: 150,
                  highlight: true,
                },
              ].map(({ icon, label, value, delay, highlight }) => (
                <div
                  key={label}
                  className={`kpi-card${highlight ? " highlight" : ""}`}
                  style={itemStyle(delay)}
                >
                  <div className="kpi-icon-wrap">
                    <Icon size={18}>{icon}</Icon>
                  </div>
                  <div className="kpi-info">
                    <span className="kpi-label">{label}</span>
                    <span className="kpi-value">{value}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* ── Tab Bar ─────────────────────────────────────────────────── */}
            <div style={itemStyle(80)}>
              <div className="results-tab-bar">
                {[
                  { id: "map",      icon: <path d={P.map} />,      label: "Route Map" },
                  { id: "logs",     icon: <path d={P.layers} />,   label: `Daily Logs (${result.logs.length})` },
                  { id: "timeline", icon: <path d={P.activity} />, label: "Itinerary" },
                ].map(({ id, icon, label }) => (
                  <button
                    key={id}
                    className={`tab-btn${activeTab === id ? " active" : ""}`}
                    onClick={() => setActiveTab(id)}
                  >
                    <Icon size={14}>{icon}</Icon>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* ── MAP ─────────────────────────────────────────────────────── */}
            {activeTab === "map" && (
              <div className="tab-content">
                <RouteMap route={result.route} />
              </div>
            )}

            {/* ── LOGS ────────────────────────────────────────────────────── */}
            {activeTab === "logs" && (
              <div className="tab-content">
                <div className="day-selector-bar">
                  <span className="day-select-label">Sheet:</span>
                  <button
                    className={`day-chip${selectedDayTab === "all" ? " active" : ""}`}
                    onClick={() => setSelectedDayTab("all")}
                  >
                    All days ({result.logs.length})
                  </button>
                  {result.logs.map((log, i) => (
                    <button
                      key={log.date}
                      className={`day-chip${selectedDayTab === i ? " active" : ""}`}
                      onClick={() => setSelectedDayTab(i)}
                    >
                      Day {i + 1} — {log.date}
                    </button>
                  ))}
                </div>

                <div className="log-sheets-wrapper">
                  {selectedDayTab === "all"
                    ? result.logs.map((log, i) => (
                        <ELDLogSheet
                          key={log.date}
                          log={log}
                          dayIndex={i}
                          meta={result.meta}
                          tripLabel={tripLabel}
                        />
                      ))
                    : result.logs[selectedDayTab] && (
                        <ELDLogSheet
                          key={result.logs[selectedDayTab].date}
                          log={result.logs[selectedDayTab]}
                          dayIndex={selectedDayTab}
                          meta={result.meta}
                          tripLabel={tripLabel}
                        />
                      )}
                </div>
              </div>
            )}

            {/* ── TIMELINE ────────────────────────────────────────────────── */}
            {activeTab === "timeline" && (
              <div className="tab-content">
                <div className="timeline-card">
                  <div className="timeline-card-header">
                    <h3>Trip Itinerary &amp; HOS Events</h3>
                    <p className="timeline-sub">
                      Chronological HOS log — {tripLabel}
                    </p>
                  </div>
                  <div className="timeline-list">
                    {result.logs.map((dayLog, dayIdx) => (
                      <div key={dayLog.date} className="timeline-day-group">
                        <div className="timeline-day-header">
                          <Icon size={13}><path d={P.calendar} /></Icon>
                          Day {dayIdx + 1} &mdash; {dayLog.date}
                          &nbsp;·&nbsp;{dayLog.total_miles} mi driven
                        </div>
                        <div className="timeline-items">
                          {dayLog.segments.map((seg, si) => {
                            const badgeClass =
                              seg.status === "OFF" ? "status-off-duty"
                              : seg.status === "SB" ? "status-sleeper-berth"
                              : seg.status === "D"  ? "status-driving"
                              : "status-on-duty--not-driving-";
                            const badgeText =
                              seg.status === "OFF" ? "Off Duty"
                              : seg.status === "SB" ? "Sleeper"
                              : seg.status === "D"  ? "Driving"
                              : "On Duty";
                            return (
                              <div
                                key={si}
                                className={`timeline-item type-${seg.status.toLowerCase()}`}
                              >
                                <div className="timeline-time">
                                  <span>{fmt(seg.start)}</span>
                                  <span style={{ color: "var(--text-lo)", fontWeight: 400 }}>
                                    → {fmt(seg.end)}
                                  </span>
                                  <span className="duration-pill">{seg.hours} h</span>
                                </div>
                                <div className="timeline-badge-wrap">
                                  <span className={`status-badge ${badgeClass}`}>{badgeText}</span>
                                </div>
                                <div className="timeline-details">
                                  <strong className="timeline-location">{seg.location || "En route"}</strong>
                                  <p className="timeline-remark">{seg.remark}</p>
                                  {seg.miles > 0 && (
                                    <span className="timeline-miles">{seg.miles} mi</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

          </div>
        )}
      </main>
    </div>
  );
}
