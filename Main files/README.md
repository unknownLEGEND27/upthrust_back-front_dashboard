# Drone Inspection Dashboard

Real-time visual detection dashboard for drone-based person and crack inspection. Operates in two modes: **DUMMY** (simulation for demos) and **LIVE** (connected to Raspberry Pi detection server).

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                  BROWSER DASHBOARD                      │
│                                                         │
│  ┌─────────────┐  ┌──────────┐  ┌───────────────────┐  │
│  │ Video Panel  │  │ GPS Map  │  │ Detection Log     │  │
│  │ (canvas)     │  │ (canvas) │  │ (scrollable tbl)  │  │
│  └──────┬───────┘  └────┬─────┘  └────────┬──────────┘  │
│         └───────┬───────┘                 │             │
│           CONFIG │ ← droneConfig.js       │             │
│                  │                        │             │
│     ┌────────────┼────────────────────────┘             │
│     │   injectDetection(det)                            │
│     │   ↑ called by:                                    │
│     │   ├── DummyEngine (simulation)                    │
│     │   ├── WebSocket listener (live Pi)                │
│     │   └── Manual Inject panel (testing)               │
│     └───────────────────────────────────────────────────│
└────────────────────────────┬────────────────────────────┘
                             │ WebSocket (live mode)
                    ┌────────▼────────┐
                    │  Raspberry Pi   │
                    │  detection_     │
                    │  server.py      │
                    │  ├── Camera     │
                    │  ├── YOLO       │
                    │  ├── GPS        │
                    │  └── WS + MJPEG │
                    └─────────────────┘
```

## Key Design Decision

All detections — whether from dummy simulation, manual injection, or live WebSocket — flow through one single function: `injectDetection(det)`. This means:

- The UI never knows or cares where data came from
- Switching between dummy and live is a one-line config change
- Manual testing produces identical visual output to production

## File Structure

```
drone-inspect/
├── src/
│   ├── config/
│   │   └── droneConfig.js        ← Edit this for your drone
│   ├── services/
│   │   └── types.js              ← Data interfaces (Detection, Telemetry, etc.)
│   ├── components/
│   │   └── Dashboard.jsx         ← Main dashboard (single-file for now)
│   └── hooks/                    ← (expand here for production)
├── pi-server/
│   └── detection_server.py       ← Runs on the Pi
└── README.md
```

## Quick Start

### 1. Demo Mode (No Hardware)

Open the `.jsx` artifact in Claude — it runs immediately with simulated data. Or drop it into any React project:

```bash
npx create-react-app drone-inspect
# Replace src/App.js with the dashboard component
npm start
```

### 2. Connect to Raspberry Pi

**On the Pi:**

```bash
# In your detection venv
source /home/pi/detection-env/bin/activate

# Install server dependencies
pip install flask opencv-python websockets ultralytics

# Run the server
python detection_server.py --video-port 5000 --ws-port 8765
```

**On the dashboard:**

1. Open the CONFIG tab
2. Enter the Pi's IP in the WebSocket URL field: `ws://192.168.1.100:8765`
3. Enter MJPEG URL: `http://192.168.1.100:5000/video_feed`
4. Switch from DUMMY to LIVE mode

### 3. Manual Detection Injection

For demos and testing without any hardware:

1. Open the INJECT tab
2. Set detection type, confidence, and GPS coordinates
3. Click INJECT — it appears on both video and map
4. Use Quick Presets for instant demo scenarios (clusters, etc.)

## Data Flow

### Detection Object (the universal data shape)

```javascript
{
  id:         "a3f9k2b1",          // unique 8-char ID
  type:       "person",            // "person" | "crack"
  confidence: 92.3,                // 0–100
  bbox:       { x, y, w, h },     // video-pixel coordinates
  gps:        { lat, lon },        // real-world GPS
  grid:       { x, y },           // mapped to grid cells
  timeStr:    "14:23:07",          // human-readable
  ttl:        80,                  // frames remaining on video overlay
}
```

Every component consumes this exact shape. The Pi server must produce messages that map to it (see types.js for the WebSocket message format).

### GPS ↔ Grid Mapping

The inspection area is defined as a GPS bounding box in `droneConfig.js`:

```javascript
area: {
  latMin: 23.0200,  latMax: 23.0260,
  lonMin: 72.5700,  lonMax: 72.5770,
  cols: 24,         rows: 18,
}
```

`gpsToGrid(lat, lon)` maps any GPS point within this box to a grid cell. `gridToGps(gx, gy)` does the reverse. Update the bounds before each inspection.

### Video Sources

| Source | How It Works |
|--------|-------------|
| SIM    | Canvas-drawn simulated aerial view (no deps) |
| CAM    | Browser webcam via getUserMedia |
| FILE   | Local video file loaded into <video> element |
| PI     | MJPEG stream from Pi (set URL in Config tab) |

All sources go through the same canvas pipeline, so detection overlays render identically regardless of source.

## Expanding to Production

### Add a new detection model

1. Add the model config to `droneConfig.js`:
   ```javascript
   models: {
     person: { ... },
     crack:  { ... },
     corrosion: { color: "#f97316", label: "CORROSION", minConf: 60 },
   }
   ```

2. Load the model in `detection_server.py` and include `"type": "corrosion"` in WebSocket messages.

3. The dashboard automatically picks up the color and label from config.

### Add telemetry fields

1. Add to `droneConfig.js` and the Telemetry type in `types.js`
2. Add a Chip component in the header
3. Send the field from `detection_server.py`

### Recording / Export

The detection log is in React state as a plain array. To export:

```javascript
// Add a button that does:
const csv = log.map(d => `${d.timeStr},${d.type},${d.confidence},${d.gps.lat},${d.gps.lon}`).join('\n');
const blob = new Blob([csv], { type: 'text/csv' });
// ... download blob
```

## Pi Server Reference

`detection_server.py` runs two services:

| Service | Port | Protocol | Purpose |
|---------|------|----------|---------|
| MJPEG   | 5000 | HTTP     | Video frames from camera |
| WebSocket | 8765 | WS     | Detection events + telemetry |

### WebSocket Messages (Pi → Dashboard)

**Detection:**
```json
{ "msg": "detection", "id": "d0000001", "type": "person",
  "confidence": 92.3, "bbox": [120, 80, 200, 180],
  "gps": { "lat": 23.0225, "lon": 72.5714 }, "timestamp": 1721700000123 }
```

**Telemetry (every 500ms):**
```json
{ "msg": "telemetry", "position": { "lat": 23.023, "lon": 72.5735 },
  "altitude": 45.2, "battery": 78, "heading": 135.5,
  "speed": 3.2, "timestamp": 1721700000456 }
```

### GPS Module

Replace the `get_gps_position()` stub in `detection_server.py` with your actual GPS reader. Common options:

- **gpsd** — `pip install gps3` and read from gpsd daemon
- **Serial NMEA** — parse $GPGGA sentences from USB GPS
- **MAVLink** — `pip install pymavlink` for autopilot telemetry

---

*Built for the Drone Inspection project. See DRONE-INSPECT-PRD.md for full specification.*
