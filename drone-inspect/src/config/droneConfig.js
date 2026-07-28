// ════════════════════════════════════════════════════════════════
//  DRONE CONFIGURATION — Edit this file for your specific setup
// ════════════════════════════════════════════════════════════════
//
//  This is the single source of truth for drone hardware details,
//  inspection area bounds, detection model settings, and server
//  connection parameters. The dashboard reads everything from here.
//
//  For dummy/demo mode: set dataSource.mode = "dummy"
//  For live Pi feed:    set dataSource.mode = "websocket" and
//                       fill in the host/port fields.
// ════════════════════════════════════════════════════════════════

const DroneConfig = {

  // ─── Drone Hardware ────────────────────────────────────
  drone: {
    id:          "DRN-001",
    name:        "Inspector Alpha",
    model:       "Custom Quadcopter",
    weight:      "2.4 kg",
    maxAltitude: 120,           // meters
    maxSpeed:    15,            // m/s
    flightTime:  25,            // minutes (max)
    camera: {
      model:      "RPi Camera V3",
      resolution: "1920x1080",
      fov:        75,           // degrees
      fps:        30,
    },
    computer: {
      model:  "Raspberry Pi 4B",
      ram:    "8GB",
      os:     "Raspberry Pi OS (Bookworm)",
      venv:   "/home/pi/detection-env",
    },
  },

  // ─── Inspection Area ───────────────────────────────────
  //  Define the GPS bounding box for the area being inspected.
  //  The grid map is stretched to fit these bounds.
  //  Update these before each inspection session.
  inspectionArea: {
    name:   "Site A — Industrial Complex",
    latMin: 23.0200,    // bottom edge (south)
    latMax: 23.0260,    // top edge (north)
    lonMin: 72.5700,    // left edge (west)
    lonMax: 72.5770,    // right edge (east)
    // Grid resolution — how many cells the area is divided into
    gridCols: 24,
    gridRows: 18,
  },

  // ─── Detection Models ──────────────────────────────────
  detectionModels: {
    person: {
      name:          "YOLOv8n-Person",
      file:          "yolov8n-person.pt",
      confidenceMin: 0.55,      // ignore detections below this
      color:         "#22c55e",  // green
      label:         "PERSON",
    },
    crack: {
      name:          "CrackNet-v2",
      file:          "cracknet_v2.pt",
      confidenceMin: 0.50,
      color:         "#ef4444",  // red
      label:         "CRACK",
    },
  },

  // ─── Data Source ────────────────────────────────────────
  //  "dummy"     → simulated data (for demos & development)
  //  "websocket" → live data from Pi server
  dataSource: {
    mode: "websocket",              // ← change to "websocket" for live
    websocket: {
      host: "10.228.26.158",    // Pi's IP on the local network
      port: 8765,
      videoPort: 5000,          // MJPEG stream port
      reconnectInterval: 3000,  // ms between reconnect attempts
      maxReconnectAttempts: 10,
    },
  },

  // ─── Dummy Data Settings ───────────────────────────────
  //  Controls how the simulation behaves in dummy mode.
  dummy: {
    detectionInterval: 1500,    // ms between detection checks
    detectionProbability: 0.60, // chance of detection per interval
    personRatio: 0.55,          // probability detection is person vs crack
    confidenceRange: [65, 98],  // min/max confidence for dummy detections
    droneSpeed: 0.04,           // lerp factor for drone movement
    targetChangeInterval: 2500, // ms between new drone target positions
    trailLength: 100,           // how many trail points to keep
    initialPosition: { lat: 23.0230, lon: 72.5735 },
    initialAltitude: 45,
    initialBattery: 92,
  },

  // ─── UI Settings ───────────────────────────────────────
  ui: {
    videoCanvas: { width: 640, height: 400 },
    mapCanvas:   { width: 480, height: 400 },
    maxLogEntries: 50,
    maxVisibleLog: 20,
    detectionBoxTTL: 80,        // frames before box fades from video
    theme: {
      bg:           "#060a13",
      panelBg:      "#0c1221",
      border:       "#1a2540",
      accent:       "#3b82f6",
      textPrimary:  "#e2e8f0",
      textSecondary:"#64748b",
      success:      "#22c55e",
      warning:      "#f59e0b",
      danger:       "#ef4444",
    },
  },
};

export default DroneConfig;
