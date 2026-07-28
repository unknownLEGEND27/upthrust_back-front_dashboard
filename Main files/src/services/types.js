// ════════════════════════════════════════════════════════════════
//  DATA TYPES — Shared interfaces for the entire system.
//  Both the dashboard and the Pi server must produce/consume
//  data matching these shapes exactly.
// ════════════════════════════════════════════════════════════════

/**
 * @typedef {Object} Detection
 * @property {string}  id          - Unique 8-char alphanumeric ID
 * @property {"person"|"crack"} type
 * @property {number}  confidence  - 0–100, one decimal place
 * @property {BBox}    bbox        - Bounding box in video-pixel space
 * @property {GpsPoint} gps       - Where the detection is in the real world
 * @property {GridPoint} grid     - Mapped grid coordinates (computed by dashboard)
 * @property {number}  timestamp   - Unix timestamp (ms)
 * @property {string}  timeStr     - Human-readable "HH:MM:SS"
 * @property {number}  ttl         - Remaining frames for video overlay
 */

/**
 * @typedef {Object} BBox
 * @property {number} x  - Top-left X (video pixels)
 * @property {number} y  - Top-left Y (video pixels)
 * @property {number} w  - Width (video pixels)
 * @property {number} h  - Height (video pixels)
 */

/**
 * @typedef {Object} GpsPoint
 * @property {number} lat - Latitude (decimal degrees)
 * @property {number} lon - Longitude (decimal degrees)
 */

/**
 * @typedef {Object} GridPoint
 * @property {number} x - Column position (float, 0 to gridCols)
 * @property {number} y - Row position (float, 0 to gridRows)
 */

/**
 * @typedef {Object} DroneTelemetry
 * @property {GpsPoint} position
 * @property {number}   altitude    - Meters AGL
 * @property {number}   battery     - 0–100 percent
 * @property {number}   heading     - 0–360 degrees
 * @property {number}   speed       - m/s
 * @property {"connected"|"degraded"|"lost"} linkStatus
 * @property {number}   timestamp   - Unix timestamp (ms)
 */

/**
 * @typedef {Object} GridMarker
 * @property {string}  id
 * @property {"person"|"crack"} type
 * @property {GpsPoint} gps
 * @property {GridPoint} grid
 * @property {number}  confidence
 * @property {string}  timeStr
 */

/**
 * WebSocket message format — what the Pi sends to the dashboard.
 *
 * Message types:
 *
 * 1. Detection event:
 *    {
 *      "msg": "detection",
 *      "id": "a3f9k2b1",
 *      "type": "person",
 *      "confidence": 92.3,
 *      "bbox": [120, 80, 200, 180],    // [x, y, w, h] in pixels
 *      "gps": { "lat": 23.0225, "lon": 72.5714 },
 *      "timestamp": 1721700000123
 *    }
 *
 * 2. Telemetry update:
 *    {
 *      "msg": "telemetry",
 *      "position": { "lat": 23.0230, "lon": 72.5735 },
 *      "altitude": 45.2,
 *      "battery": 78,
 *      "heading": 135.5,
 *      "speed": 3.2,
 *      "timestamp": 1721700000456
 *    }
 *
 * 3. Status update:
 *    {
 *      "msg": "status",
 *      "link": "connected",
 *      "model_loaded": true,
 *      "recording": false
 *    }
 */

// Helper: generate a unique ID
export function generateId() {
  return Math.random().toString(36).slice(2, 10);
}

// Helper: format timestamp
export function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString("en-GB", { hour12: false });
}

// Helper: GPS → Grid coordinate mapping
export function gpsToGrid(lat, lon, area) {
  return {
    x: ((lon - area.lonMin) / (area.lonMax - area.lonMin)) * area.gridCols,
    y: ((area.latMax - lat) / (area.latMax - area.latMin)) * area.gridRows,
  };
}

// Helper: Grid → GPS coordinate mapping
export function gridToGps(gx, gy, area) {
  return {
    lat: area.latMax - (gy / area.gridRows) * (area.latMax - area.latMin),
    lon: area.lonMin + (gx / area.gridCols) * (area.lonMax - area.lonMin),
  };
}
