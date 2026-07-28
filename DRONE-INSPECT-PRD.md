# Drone Inspection System — Product Requirements Document

**Version:** 1.0  
**Date:** 23 July 2026  
**Status:** Active Development  

---

## 1. Overview

The Drone Inspection Dashboard is a web-based monitoring interface for a drone-mounted visual detection system. The drone carries a camera and a Raspberry Pi running person-detection and crack-detection models. The dashboard displays a live video feed with detection overlays and a spatial grid map that plots every detection at the drone's GPS-reported position.

**Current phase:** The drone hardware is not yet integrated. The dashboard ships first with simulated (dummy) data so the UI, layout, and data flow can be validated and demonstrated while hardware comes online. The architecture is designed so that swapping from dummy data to real telemetry requires changing only the data source layer — no UI rewrites.

### 1.1 Goals

- Provide a single screen where an operator sees: live camera feed, detection bounding boxes, a spatial map of all detections, and a running log.
- Accept video from three sources interchangeably: built-in simulation, local video file, or webcam/IP camera.
- Structure all data interfaces so the Pi's detection output can plug in directly when ready.
- Ship a demonstrable prototype within the current deadline using dummy data.

### 1.2 Users

- **Primary:** Drone operator monitoring an inspection in real time.
- **Secondary:** Project reviewers, demo audiences, and team members integrating the Pi's detection pipeline.

---

## 2. System Architecture

```
┌──────────────────────────────────────────────────────────┐
│                    Operator Browser                      │
│                                                          │
│  ┌─────────────────────┐   ┌──────────────────────────┐  │
│  │   VIDEO PANEL        │   │   GRID MAP PANEL         │  │
│  │                      │   │                          │  │
│  │  <canvas> element    │   │  <canvas> element        │  │
│  │  - draws video frame │   │  - draws grid + markers  │  │
│  │  - overlays boxes    │   │  - drone position        │  │
│  │  - HUD info          │   │  - detection dots        │  │
│  └──────────┬───────────┘   └────────────┬─────────────┘  │
│             │                            │                │
│             └──────────┬─────────────────┘                │
│                        │                                  │
│               ┌────────▼────────┐                         │
│               │  STATE MANAGER  │                         │
│               │  (React state)  │                         │
│               └────────┬────────┘                         │
│                        │                                  │
│          ┌─────────────┼─────────────┐                    │
│          ▼             ▼             ▼                    │
│   ┌────────────┐ ┌──────────┐ ┌───────────┐              │
│   │ Simulation │ │ Webcam / │ │ WebSocket │              │
│   │ Generator  │ │ File     │ │ Client    │              │
│   │ (dummy)    │ │ Reader   │ │ (future)  │              │
│   └────────────┘ └──────────┘ └─────┬─────┘              │
└──────────────────────────────────────┼────────────────────┘
                                       │ (future)
                              ┌────────▼────────┐
                              │  Raspberry Pi   │
                              │  Detection Node │
                              │  - YOLO / custom│
                              │  - GPS module   │
                              │  - video stream │
                              └─────────────────┘
```

### 2.1 Component Layers

| Layer | Current (Demo) | Future (Live) |
|---|---|---|
| **Video source** | Canvas simulation, file, or webcam via `getUserMedia` | RTSP/MJPEG stream from Pi or drone's camera |
| **Detection engine** | Random generator in browser (interval-based) | Pi's venv running YOLO/custom model; sends results over WebSocket |
| **Telemetry** | Simulated drone position (random walk) | GPS coordinates from drone autopilot via MAVLink or custom serial |
| **Transport** | In-browser state only | WebSocket server on Pi → browser client |

---

## 3. Dashboard Layout Specification

The entire interface fits a single screen. No scrolling is needed for the primary workflow.

```
┌──────────────────────────────────────────────────────────┐
│  HEADER BAR — system title, status chips (ALT, BAT, GPS) │
├──────────────────────────────────────────────────────────┤
│  CONTROLS — source selector, detect toggle, clear, badges│
├───────────────────────────────┬──────────────────────────┤
│                               │                          │
│   VIDEO PANEL (60%)           │   GRID MAP (40%)         │
│                               │                          │
│   Live feed + bounding boxes  │   20×16 grid             │
│   + HUD overlay               │   drone icon + trail     │
│                               │   person / crack markers │
│                               │                          │
│                               │   Legend at bottom       │
├───────────────────────────────┴──────────────────────────┤
│  DETECTION LOG — scrollable table, most-recent first     │
├──────────────────────────────────────────────────────────┤
│  FOOTER — mode label, timestamp                          │
└──────────────────────────────────────────────────────────┘
```

### 3.1 Breakpoints

| Viewport | Behavior |
|---|---|
| ≥ 1024 px | Video and Grid side by side (60/40 split) |
| < 1024 px | Video stacked above Grid, each full width |

---

## 4. Component Specifications

### 4.1 Header Bar

Displays system identity and live telemetry chips.

| Chip | Label | Source (Demo) | Source (Live) |
|---|---|---|---|
| ALT | Altitude | Hardcoded `45m` | MAVLink altitude reading |
| BAT | Battery | Hardcoded `78%` | Drone battery telemetry |
| GPS | Position | Simulated `(x, y)` | Lat/Lon from GPS module |
| LINK | Connection | `LIVE` when active | WebSocket connection state |

### 4.2 Controls Bar

| Control | Type | Action |
|---|---|---|
| SIM / CAM / FILE | Segmented button | Switches the video source feeding the Video Panel |
| DETECTING / PAUSED | Toggle button | Starts or pauses the detection engine and drone movement |
| CLEAR | Button | Resets all grid markers, detection log, and drone trail |
| Detection badges | Read-only | Live count of person and crack detections |

### 4.3 Video Panel

A `<canvas>` element (620×380 logical pixels, CSS-scaled to container width).

**Simulation mode** renders:
- Dark ground texture with subtle parallax movement
- Rectangular "structures" simulating rooftops seen from above
- Horizontal scan-line effect
- Sweeping blue scan bar

**Webcam mode** draws frames from `navigator.mediaDevices.getUserMedia` onto the canvas.

**File mode** draws frames from a `<video>` element loaded via file input.

**All modes** overlay:
- Detection bounding boxes (dashed stroke, corner accents)
  - Green for person, red for crack
  - Label pill: `TYPE CONFIDENCE%`
  - Boxes fade out over ~3 seconds (TTL counter)
- Center crosshair (thin blue, dashed)
- Bottom-left HUD: FPS, timestamp, source label

### 4.4 Grid Map Panel

A `<canvas>` element (460×370 logical pixels).

Renders a 20-column × 16-row grid representing the inspection area.

| Element | Visual | Update Rate |
|---|---|---|
| Grid lines | Subtle white lines, 6% opacity | Static |
| Axis labels | Every 4th row/col | Static |
| Drone trail | Blue translucent polyline, last 80 positions | 50 ms |
| Drone icon | Blue arrow/chevron with radial glow | 50 ms |
| Person marker | Green dot (4 px) + pulse ring (8 px) | On detection |
| Crack marker | Red dot (4 px) + pulse ring (8 px) | On detection |
| Recent labels | "P" or "C" next to last 5 markers | On detection |
| Coordinate readout | Bottom-left, blue mono text | 50 ms |

**Marker persistence:** Markers remain until the operator presses CLEAR. Older markers fade slightly (alpha decreases with age) but never disappear on their own.

### 4.5 Detection Log

A scrollable table below the main panels. Maximum visible height: 200 px.

| Column | Content |
|---|---|
| TIME | `HH:MM:SS` timestamp |
| TYPE | `PERSON` (green badge) or `CRACK` (red badge) |
| CONF. | Confidence percentage; color-coded (green > 85, amber > 70, red otherwise) |
| GRID POS | `(x, y)` coordinates on the grid |
| ID | 6-character alphanumeric unique ID |

Entries are ordered most-recent-first. The buffer holds the last 30 entries; the table displays the first 15.

---

## 5. Data Models

### 5.1 Detection Object

This is the core data structure. Every detection — simulated or real — must conform to this shape.

```typescript
interface Detection {
  id: string;            // unique 6-char ID, e.g. "a3f9k2"
  type: "person" | "crack";
  confidence: number;    // 0–100, one decimal place
  
  // Video-space coordinates (pixels on the 620×380 canvas)
  videoX: number;
  videoY: number;
  videoW: number;        // bounding box width
  videoH: number;        // bounding box height
  
  // Grid-space coordinates (cell units on the 20×16 grid)
  gridX: number;
  gridY: number;
  
  timestamp: string;     // "HH:MM:SS"
  ttl: number;           // frames remaining for video overlay (starts at 60)
}
```

### 5.2 Grid Marker

A simplified version stored for the grid map.

```typescript
interface GridMarker {
  id: string;
  type: "person" | "crack";
  x: number;             // grid column (float)
  y: number;             // grid row (float)
  confidence: number;
  timestamp: string;
}
```

### 5.3 Drone Telemetry

```typescript
interface DroneTelemetry {
  position: { x: number; y: number };   // grid coordinates
  altitude: number;                      // meters
  battery: number;                       // 0–100 percent
  heading: number;                       // 0–360 degrees
  speed: number;                         // m/s
  linkStatus: "connected" | "degraded" | "lost";
}
```

---

## 6. Video Source Integration

### 6.1 Simulation (Default)

No external dependencies. The canvas draws a synthetic aerial scene. Detections are generated randomly at 1.2-second intervals with a 35% skip probability.

### 6.2 Webcam

Uses the browser's `navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 } })` API. The returned `MediaStream` is drawn frame-by-frame onto the canvas. Detection overlays are drawn on top.

**Requirements:** HTTPS or localhost (browser security policy). User must grant camera permission.

### 6.3 Video File

A hidden `<input type="file" accept="video/*">` lets the user pick any local video. The file is loaded into a `<video>` element via `URL.createObjectURL`, set to loop and muted autoplay, and drawn frame-by-frame onto the canvas.

**Supported formats:** Whatever the browser supports — typically MP4 (H.264), WebM, Ogg.

### 6.4 Pi Detection Output (Future)

When the Pi's venv is producing detection results, they can be consumed in two ways:

**Option A — WebSocket (recommended):**

The Pi runs a lightweight WebSocket server (e.g., Python `websockets` library). It sends a JSON message per detection:

```json
{
  "type": "detection",
  "payload": {
    "id": "a3f9k2",
    "detection_type": "person",
    "confidence": 92.3,
    "bbox": [120, 80, 200, 180],
    "gps": { "lat": 23.0225, "lon": 72.5714 },
    "timestamp": 1721700000.123
  }
}
```

The dashboard's WebSocket client maps `bbox` to video-canvas coordinates and `gps` to grid coordinates.

**Option B — HTTP polling:**

The Pi exposes a REST endpoint (`GET /detections`) returning the latest batch. The dashboard polls every 500 ms. Higher latency than WebSocket but simpler to implement.

**Option C — Shared file / MJPEG:**

If the Pi's detection script already writes annotated frames (OpenCV `imwrite`) or serves an MJPEG stream, the dashboard can consume that directly via an `<img>` tag or `fetch` with `ReadableStream`. The grid markers would still need a separate data channel.

---

## 7. Video Stream Integration (Pi Camera → Dashboard)

### 7.1 MJPEG over HTTP (Simplest)

On the Pi, using Flask:

```python
# stream_server.py (runs on Pi)
from flask import Flask, Response
import cv2

app = Flask(__name__)
camera = cv2.VideoCapture(0)  # or your detection pipeline's output

def generate_frames():
    while True:
        success, frame = camera.read()
        if not success:
            break
        # Your detection pipeline annotates 'frame' here
        _, buffer = cv2.imencode('.jpg', frame)
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + buffer.tobytes() + b'\r\n')

@app.route('/video_feed')
def video_feed():
    return Response(generate_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)
```

On the dashboard, replace the canvas simulation with:

```javascript
// In the video panel, use an <img> tag instead of canvas for the raw feed
<img src="http://<pi-ip>:5000/video_feed" alt="Drone feed" />
```

Or draw it onto the canvas for overlay control:

```javascript
const img = new Image();
img.onload = () => ctx.drawImage(img, 0, 0, canvasWidth, canvasHeight);
img.src = "http://<pi-ip>:5000/video_feed";
```

### 7.2 WebSocket + Binary Frames (Lower Latency)

For tighter control, the Pi sends JPEG-encoded frames over WebSocket:

```python
# ws_stream.py (runs on Pi)
import asyncio, websockets, cv2, json

async def stream(websocket):
    cap = cv2.VideoCapture(0)
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        
        # Run detection
        detections = run_detection(frame)  # your pipeline
        
        # Send frame
        _, buf = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
        await websocket.send(buf.tobytes())
        
        # Send detections as JSON
        await websocket.send(json.dumps({
            "detections": detections,
            "drone_pos": get_gps_position(),
            "timestamp": time.time()
        }))
        
        await asyncio.sleep(0.033)  # ~30 FPS

asyncio.run(websockets.serve(stream, "0.0.0.0", 8765))
```

---

## 8. Grid Coordinate Mapping

### 8.1 Demo Mode

The grid is an abstract 20×16 cell space. The drone's simulated position is a random walk within this space. Detections are placed near the drone's current position with ±1.5 cell jitter.

### 8.2 Live Mode

Real GPS coordinates need mapping to the grid. Define a bounding box for the inspection area:

```javascript
const AREA_BOUNDS = {
  latMin: 23.020,  latMax: 23.025,   // example: ~550m north-south
  lonMin: 72.570,  lonMax: 72.576,   // example: ~550m east-west
};

function gpsToGrid(lat, lon) {
  return {
    x: ((lon - AREA_BOUNDS.lonMin) / (AREA_BOUNDS.lonMax - AREA_BOUNDS.lonMin)) * GRID_COLS,
    y: ((AREA_BOUNDS.latMax - lat) / (AREA_BOUNDS.latMax - AREA_BOUNDS.latMin)) * GRID_ROWS,
  };
}
```

The operator configures `AREA_BOUNDS` before each inspection session to match the survey area.

---

## 9. Dummy Data Specification

Used in demo mode to make the dashboard look realistic.

### 9.1 Drone Movement

- **Algorithm:** Random walk with smoothing. A new target is chosen every 2 seconds; the drone lerps toward it at 5% per 50 ms tick.
- **Bounds:** Stays within grid cells (1, 1) to (18, 14) to avoid edges.
- **Trail:** Last 80 positions stored, drawn as a polyline.

### 9.2 Detection Generation

- **Interval:** Every 1200 ms, a detection has a 65% chance of firing.
- **Type split:** 55% person, 45% crack.
- **Confidence range:** 70.0–98.0%, uniform random.
- **Video box position:** Random within canvas, sized 40–100 px per axis.
- **Grid position:** Drone position ± 1.5 cells random jitter.
- **Box TTL:** 60 ticks at 50 ms = ~3 seconds visible on video.

### 9.3 Telemetry

| Field | Demo Value |
|---|---|
| Altitude | Fixed 45 m |
| Battery | Fixed 78% |
| GPS | Simulated `(x, y)` from drone position |
| Link | `LIVE` when active, `OFF` when paused |

---

## 10. Technical Stack

| Layer | Technology |
|---|---|
| Frontend framework | React 18 (functional components, hooks) |
| Styling | Tailwind CSS utility classes |
| Canvas rendering | Native Canvas 2D API |
| Video capture | `navigator.mediaDevices.getUserMedia` |
| Future transport | WebSocket (`ws` or browser native) |
| Pi detection engine | Python, OpenCV, YOLO (in Pi's venv) |
| Pi video server | Flask MJPEG or Python `websockets` |

### 10.1 Dependencies (Frontend)

- `react`, `react-dom` — UI framework
- No additional libraries needed for the demo build
- Future: `reconnecting-websocket` for robust Pi connection

### 10.2 Dependencies (Pi Side, Future)

- `opencv-python` — video capture and frame encoding
- `flask` or `websockets` — stream server
- Detection model (YOLO / custom) — already in Pi's venv
- `pyserial` or `pymavlink` — GPS/telemetry from drone autopilot

---

## 11. Integration Checklist

Steps to go from demo mode to live drone feed:

### Phase 1 — Video Feed

- [ ] Set up MJPEG or WebSocket stream server on Pi
- [ ] Test Pi stream from browser (`http://<pi-ip>:5000/video_feed`)
- [ ] Add "PI" option to dashboard's source selector
- [ ] Draw Pi stream frames onto video canvas
- [ ] Verify detection overlays render on top of Pi frames

### Phase 2 — Detection Data

- [ ] Define JSON message format (see Section 6.4)
- [ ] Add WebSocket client to dashboard
- [ ] Map incoming `bbox` to video-canvas coordinates
- [ ] Map incoming `gps` to grid coordinates (Section 8.2)
- [ ] Replace simulation interval with WebSocket listener

### Phase 3 — Telemetry

- [ ] Read GPS from drone autopilot (MAVLink or serial)
- [ ] Read battery and altitude from drone
- [ ] Include telemetry in WebSocket messages
- [ ] Update header chips from live data

### Phase 4 — Hardening

- [ ] Add WebSocket reconnection logic
- [ ] Add "connection lost" indicator in header
- [ ] Handle frame drops gracefully (show last frame + warning)
- [ ] Add session recording (save detections to JSON file)
- [ ] Add export: download detection log as CSV

---

## 12. File Structure (Recommended for Production Build)

```
drone-inspect-dashboard/
├── public/
│   └── index.html
├── src/
│   ├── App.jsx                    # root layout
│   ├── components/
│   │   ├── Header.jsx             # status bar
│   │   ├── ControlBar.jsx         # source selector, toggles
│   │   ├── VideoPanel.jsx         # canvas + video rendering
│   │   ├── GridPanel.jsx          # canvas grid map
│   │   ├── DetectionLog.jsx       # scrollable table
│   │   └── StatusChip.jsx         # telemetry pill
│   ├── hooks/
│   │   ├── useSimulation.js       # drone movement + detection gen
│   │   ├── useVideoSource.js      # webcam / file / stream mgmt
│   │   └── useWebSocket.js        # future Pi connection
│   ├── lib/
│   │   ├── constants.js           # colors, grid size, intervals
│   │   ├── types.js               # JSDoc typedefs or TypeScript
│   │   └── coordMapper.js         # GPS ↔ grid conversion
│   └── styles/
│       └── globals.css
├── pi-server/
│   ├── stream_server.py           # MJPEG server
│   ├── ws_server.py               # WebSocket server
│   └── requirements.txt
├── package.json
└── README.md
```

---

## 13. Milestones

| # | Milestone | Deliverable | Status |
|---|---|---|---|
| 1 | Dashboard UI complete | Working React app with simulation mode | ✅ Done |
| 2 | File/webcam input working | Operator can load any video file or use webcam | ✅ Done |
| 3 | PRD and spec documented | This document | ✅ Done |
| 4 | Pi MJPEG stream server | Flask server on Pi serving camera frames | ⬜ Pending |
| 5 | Pi detection → WebSocket | Detection results sent as JSON over WS | ⬜ Pending |
| 6 | Dashboard ↔ Pi integration | Live video + live detections in dashboard | ⬜ Pending |
| 7 | GPS integration | Real coordinates on grid map | ⬜ Pending |
| 8 | Session recording | Save and replay inspection sessions | ⬜ Pending |

---

## 14. Open Questions

1. **Video resolution from Pi?** — What resolution will the Pi camera output? This affects canvas sizing and bandwidth.
2. **Detection model output format?** — Does the Pi's YOLO output include class labels and bounding boxes in a standard format (e.g., `[x1, y1, x2, y2, conf, class]`)?
3. **GPS module model?** — Which GPS module is on the drone? This determines the serial protocol for reading coordinates.
4. **Network topology?** — Will the Pi and the operator's laptop be on the same WiFi network, or will there be a relay (e.g., 4G dongle on the drone)?
5. **Inspection area size?** — What is the typical area being inspected? This determines the grid's real-world resolution.
6. **Multi-drone?** — Is there a future need for multiple drones on the same dashboard?

---

*End of document. For questions, refer to the codebase or contact the team lead.*
