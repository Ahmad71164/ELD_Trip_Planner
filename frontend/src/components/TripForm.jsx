import { useState } from "react";

const nowLocalIso = () => {
  const d = new Date();
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

const PRESETS = [
  {
    name: "Richmond → Newark",
    current_location: "Richmond, VA",
    pickup_location: "Baltimore, MD",
    dropoff_location: "Newark, NJ",
    current_cycle_used_hours: 15.0,
  },
  {
    name: "Chicago → Nashville",
    current_location: "Chicago, IL",
    pickup_location: "Indianapolis, IN",
    dropoff_location: "Nashville, TN",
    current_cycle_used_hours: 12.5,
  },
  {
    name: "Los Angeles → Dallas",
    current_location: "Los Angeles, CA",
    pickup_location: "Phoenix, AZ",
    dropoff_location: "Dallas, TX",
    current_cycle_used_hours: 45.0,
  },
];

const ASSUMPTIONS = [
  { label: "70-hr / 8-day cycle limit" },
  { label: "11-hr daily driving limit" },
  { label: "14-hr on-duty window" },
  { label: "30-min break after 8 h driving" },
  { label: "10-hr off-duty rest to reset day clocks" },
  { label: "Fuel stop every 1,000 mi (30 min, on-duty)" },
  { label: "1 hr on-duty at pickup; 1 hr at drop-off" },
  { label: "No adverse driving conditions exception" },
];

/* Tiny check-mark icon — uses CSS var(--s-600) teal via .assumption-icon class */
const CheckIcon = () => (
  <svg
    className="assumption-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

/* Spinner icon */
const SpinnerIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ animation: "spin 1s linear infinite" }}
    aria-hidden="true"
  >
    <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0" opacity=".25" />
    <path d="M21 12a9 9 0 0 0-9-9" />
  </svg>
);

/* Arrow right for submit */
const ArrowIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M12 5l7 7-7 7" />
  </svg>
);

export default function TripForm({ onSubmit, loading }) {
  const [form, setForm] = useState({
    current_location: "Chicago, IL",
    pickup_location: "Indianapolis, IN",
    dropoff_location: "Nashville, TN",
    current_cycle_used_hours: "12.5",
    start_datetime: nowLocalIso(),
    driver_name: "John Doe",
    carrier_name: "Apex Logistics Freight LLC",
    carrier_address: "100 Freight Way, Chicago, IL",
    home_terminal: "Chicago Terminal #4",
    truck_number: "TRK-7740",
    trailer_number: "TRL-9921",
    shipping_doc: "BOL-884021",
  });

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [formError, setFormError] = useState("");

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const loadPreset = (p) => {
    setForm({
      ...form,
      current_location: p.current_location,
      pickup_location: p.pickup_location,
      dropoff_location: p.dropoff_location,
      current_cycle_used_hours: String(p.current_cycle_used_hours),
    });
    setFormError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError("");
    if (
      !form.current_location.trim() ||
      !form.pickup_location.trim() ||
      !form.dropoff_location.trim() ||
      form.current_cycle_used_hours === ""
    ) {
      setFormError("All location fields and cycle hours are required.");
      return;
    }
    const cycle = Number(form.current_cycle_used_hours);
    if (Number.isNaN(cycle) || cycle < 0 || cycle > 70) {
      setFormError("Current cycle used must be between 0 and 70 hours.");
      return;
    }
    onSubmit({ ...form, current_cycle_used_hours: cycle });
  };

  return (
    <div className="trip-form-card">
      {/* Section header */}
      <div className="card-section-header">
        <div>
          <h2>Plan trip &amp; generate ELD logs</h2>
          <p>Enter route points and cycle hours. All FMCSA HOS rules are applied automatically.</p>
        </div>
      </div>

      {/* Quick presets */}
      <div className="presets-bar">
        <span className="presets-label">Presets</span>
        <div className="presets-list">
          {PRESETS.map((p, idx) => (
            <button
              key={idx}
              type="button"
              className="preset-chip"
              onClick={() => loadPreset(p)}
              disabled={loading}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <form className="trip-form-body" onSubmit={handleSubmit}>
        {/* Required fields grid */}
        <div className="form-grid">
          <div className="form-group">
            <label htmlFor="current_location">
              Current location <span className="req">*</span>
            </label>
            <input
              id="current_location"
              type="text"
              placeholder="e.g. Richmond, VA"
              value={form.current_location}
              onChange={update("current_location")}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="pickup_location">
              Pickup location <span className="req">*</span>
            </label>
            <input
              id="pickup_location"
              type="text"
              placeholder="e.g. Baltimore, MD"
              value={form.pickup_location}
              onChange={update("pickup_location")}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="dropoff_location">
              Drop-off location <span className="req">*</span>
            </label>
            <input
              id="dropoff_location"
              type="text"
              placeholder="e.g. Newark, NJ"
              value={form.dropoff_location}
              onChange={update("dropoff_location")}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="current_cycle_used_hours">
              Current cycle used (hrs) <span className="req">*</span>
            </label>
            <input
              id="current_cycle_used_hours"
              type="number"
              min="0"
              max="70"
              step="0.25"
              placeholder="e.g. 15.0"
              value={form.current_cycle_used_hours}
              onChange={update("current_cycle_used_hours")}
              required
              disabled={loading}
            />
            <span className="input-hint">0 – 70 h (70-hr / 8-day limit)</span>
          </div>

          <div className="form-group span-2">
            <label htmlFor="start_datetime">Departure date &amp; time</label>
            <input
              id="start_datetime"
              type="datetime-local"
              value={form.start_datetime}
              onChange={update("start_datetime")}
              disabled={loading}
            />
          </div>
        </div>

        {/* Advanced toggle */}
        <div className="advanced-toggle-wrap">
          <button
            type="button"
            className="advanced-toggle-btn"
            onClick={() => setShowAdvanced(!showAdvanced)}
          >
            {showAdvanced ? "▲ Hide" : "▼ Customize"} driver, carrier &amp; vehicle info
          </button>
        </div>

        {showAdvanced && (
          <div className="advanced-fields-grid">
            <div className="form-group">
              <label>Driver name</label>
              <input type="text" value={form.driver_name} onChange={update("driver_name")} disabled={loading} />
            </div>
            <div className="form-group">
              <label>Carrier name</label>
              <input type="text" value={form.carrier_name} onChange={update("carrier_name")} disabled={loading} />
            </div>
            <div className="form-group">
              <label>Carrier address</label>
              <input type="text" value={form.carrier_address} onChange={update("carrier_address")} disabled={loading} />
            </div>
            <div className="form-group">
              <label>Home terminal</label>
              <input type="text" value={form.home_terminal} onChange={update("home_terminal")} disabled={loading} />
            </div>
            <div className="form-group">
              <label>Truck / Tractor #</label>
              <input type="text" value={form.truck_number} onChange={update("truck_number")} disabled={loading} />
            </div>
            <div className="form-group">
              <label>Trailer #</label>
              <input type="text" value={form.trailer_number} onChange={update("trailer_number")} disabled={loading} />
            </div>
            <div className="form-group">
              <label>Shipping doc / Commodity #</label>
              <input type="text" value={form.shipping_doc} onChange={update("shipping_doc")} disabled={loading} />
            </div>
          </div>
        )}

        {formError && (
          <div className="form-error-alert" role="alert">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M10.3 3.3L2.1 17.5A2 2 0 0 0 3.8 20.5h16.4a2 2 0 0 0 1.7-3L13.7 3.3a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01" />
            </svg>
            {formError}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? (
              <span className="btn-spinner-wrap">
                <SpinnerIcon /> Geocoding &amp; computing logs…
              </span>
            ) : (
              <>Calculate route &amp; generate logs <ArrowIcon /></>
            )}
          </button>
        </div>

        {/* HOS assumptions — scannable grid */}
        <div className="form-assumptions-notice">
          <div className="assumptions-title">Applied FMCSA assumptions</div>
          <div className="assumptions-grid">
            {ASSUMPTIONS.map((a, i) => (
              <div key={i} className="assumption-row">
                <CheckIcon />
                {a.label}
              </div>
            ))}
          </div>
        </div>
      </form>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
