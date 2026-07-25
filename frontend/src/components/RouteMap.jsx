import { MapContainer, TileLayer, Polyline, Marker, Popup } from "react-leaflet";
import L from "leaflet";

/* ── Marker factory — clean dot with letter, no emoji ─────────────────────── */
const makeIcon = (bg, text, borderColor = "#ffffff") =>
  L.divIcon({
    className: "custom-leaflet-marker",
    html: `<div style="
      width:28px;height:28px;border-radius:50%;
      background:${bg};border:2px solid ${borderColor};
      box-shadow:0 2px 6px rgba(0,0,0,.28);
      display:flex;align-items:center;justify-content:center;
      color:#fff;font-weight:700;font-size:11px;
      font-family:'IBM Plex Sans',system-ui,sans-serif;
      letter-spacing:-.2px;
    ">${text}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });

const iconOrigin = makeIcon("#16a34a", "A");
const iconPickup = makeIcon("#2563eb", "P");
const iconDropoff = makeIcon("#dc2626", "D");
const iconFuel    = makeIcon("#d97706", "F");
const iconRest    = makeIcon("#7c3aed", "R");

export default function RouteMap({ route }) {
  if (!route || !route.geometry || route.geometry.length === 0) return null;

  const positions = route.geometry.map(([lon, lat]) => [lat, lon]);
  const bounds    = L.latLngBounds(positions);

  const fuelCount   = Math.max(0, Math.floor(route.distance_miles / 1000));
  const fuelMarkers = Array.from({ length: fuelCount }, (_, i) => {
    const frac = (i + 1) / (fuelCount + 1);
    const idx  = Math.floor(frac * (positions.length - 1));
    return { pos: positions[idx], miles: Math.round((i + 1) * 1000), number: i + 1 };
  });

  return (
    <div className="route-map-card">
      {/* Header */}
      <div className="map-header">
        <div className="map-title">
          <h3>Route overview &amp; stop details</h3>
          <p>OpenStreetMap / OSRM routing — fuel and rest stops calculated automatically</p>
        </div>
        <div className="map-badge-group">
          <span className="map-badge badge-distance">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21.3 8.7 8.7 21.3c-.8.8-2 .8-2.8 0l-1.9-1.9c-.8-.8-.8-2 0-2.8L16.6 3.9c.8-.8 2-.8 2.8 0l1.9 1.9c.8.8.8 2 0 2.8z" />
            </svg>
            {route.distance_miles.toLocaleString()} mi
          </span>
          <span className="map-badge badge-duration">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" /><path d="M12 6v6l3 3" />
            </svg>
            {route.duration_hours.toFixed(1)} h drive time
          </span>
        </div>
      </div>

      {/* Map */}
      <div className="map-wrap">
        <MapContainer
          bounds={bounds}
          boundsOptions={{ padding: [40, 40] }}
          style={{ height: "440px", width: "100%" }}
          scrollWheelZoom={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Polyline
            positions={positions}
            pathOptions={{ color: "#2563eb", weight: 4, opacity: 0.85 }}
          />

          {/* Origin / Pickup / Drop-off */}
          {route.stops.map((stop, i) => {
            const icon =
              stop.type === "pickup"  ? iconPickup  :
              stop.type === "dropoff" ? iconDropoff : iconOrigin;
            return (
              <Marker key={i} position={[stop.lat, stop.lon]} icon={icon}>
                <Popup>
                  <div className="map-popup">
                    <strong>{stop.label}</strong>
                    <p>{stop.lat.toFixed(4)}, {stop.lon.toFixed(4)}</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* Fuel stops */}
          {fuelMarkers.map((f, i) => (
            <Marker key={`fuel-${i}`} position={f.pos} icon={iconFuel}>
              <Popup>
                <div className="map-popup">
                  <strong>Fuel stop #{f.number}</strong>
                  <p>~{f.miles.toLocaleString()} mi into trip</p>
                  <p className="sub">Required every 1,000 mi · 30 min on-duty</p>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Rest / break stops from HOS simulation */}
          {route.stops_log &&
            route.stops_log
              .filter((s) => s.type === "break" || s.type === "rest")
              .map((s, i) => {
                const frac = (i + 1) / (route.stops_log.length + 1);
                const idx  = Math.floor(frac * (positions.length - 1));
                const pos  = positions[idx] || positions[0];
                return (
                  <Marker key={`rest-${i}`} position={pos} icon={iconRest}>
                    <Popup>
                      <div className="map-popup">
                        <strong>{s.label}</strong>
                        <p>{s.location}</p>
                        <p className="sub">{s.duration_hours} h</p>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
        </MapContainer>
      </div>

      {/* Legend */}
      <div className="map-legend">
        <div className="legend-item"><span className="dot dot-start" />Current location (A)</div>
        <div className="legend-item"><span className="dot dot-pick"  />Pickup (P)</div>
        <div className="legend-item"><span className="dot dot-drop"  />Drop-off (D)</div>
        <div className="legend-item"><span className="dot dot-fuel"  />Fuel stop (F) — every ~1,000 mi</div>
        <div className="legend-item"><span className="dot dot-rest"  />Rest / break (R) — HOS required</div>
      </div>
    </div>
  );
}
