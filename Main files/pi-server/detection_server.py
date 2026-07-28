"""
═══════════════════════════════════════════════════════════════
  DRONE INSPECTION — Pi Detection Server
  
  Runs on the Raspberry Pi. Provides two services:
  
  1. MJPEG video stream on HTTP :5000/video_feed
     → Dashboard displays this in the video panel
  
  2. WebSocket on :8765
     → Sends detection events + telemetry as JSON
     → Dashboard plots these on the grid map
  
  Usage:
    # Activate your detection venv first
    source /home/pi/detection-env/bin/activate
    
    # Run the server
    python detection_server.py
    
    # Or with custom ports
    python detection_server.py --video-port 5000 --ws-port 8765
  
  Requirements (install in venv):
    pip install flask opencv-python websockets ultralytics
═══════════════════════════════════════════════════════════════
"""

import asyncio
import json
import time
import threading
import argparse
import logging
from collections import deque

import cv2

# ─── Configuration ────────────────────────────────────────

CAMERA_INDEX     = 0          # 0 = default Pi camera
FRAME_WIDTH      = 640
FRAME_HEIGHT     = 480
JPEG_QUALITY     = 70
DETECTION_FPS    = 10         # how often to run detection (not camera FPS)

# Detection model paths — update these to match your venv setup
PERSON_MODEL     = "yolov8n.pt"           # or your custom person model
CRACK_MODEL      = "cracknet_v2.pt"       # your crack detection model

PERSON_CONF_MIN  = 0.55
CRACK_CONF_MIN   = 0.50

# ─── GPS Module ───────────────────────────────────────────
#  Replace this with your actual GPS reader.
#  Common options:
#    - gpsd + gps3 library
#    - serial NMEA parser
#    - MAVLink from autopilot

def get_gps_position():
    """
    Returns current GPS position.
    Replace this stub with your actual GPS module reader.
    
    Example with gpsd:
        from gps3 import gps3
        gps_socket = gps3.GPSDSocket()
        data_stream = gps3.DataStream()
        gps_socket.connect()
        gps_socket.watch()
        for new_data in gps_socket:
            if new_data:
                data_stream.unpack(new_data)
                return {
                    "lat": float(data_stream.TPV['lat']),
                    "lon": float(data_stream.TPV['lon'])
                }
    """
    # STUB — returns fixed position; replace with real GPS
    return {"lat": 23.0230, "lon": 72.5735}


def get_drone_telemetry():
    """
    Returns full telemetry packet.
    Replace with MAVLink / serial reader for real data.
    """
    pos = get_gps_position()
    return {
        "position": pos,
        "altitude": 45.0,       # replace with barometer/GPS altitude
        "battery": 85,          # replace with battery monitor
        "heading": 0.0,         # replace with compass/IMU
        "speed": 2.5,           # replace with GPS ground speed
        "timestamp": int(time.time() * 1000),
    }


# ─── Detection Engine ────────────────────────────────────

class DetectionEngine:
    """
    Wraps your detection models. Runs inference on frames
    and returns structured detection results.
    """
    
    def __init__(self):
        self.person_model = None
        self.crack_model = None
        self._load_models()
    
    def _load_models(self):
        """Load detection models. Modify for your setup."""
        try:
            from ultralytics import YOLO
            
            logging.info(f"Loading person model: {PERSON_MODEL}")
            self.person_model = YOLO(PERSON_MODEL)
            
            logging.info(f"Loading crack model: {CRACK_MODEL}")
            self.crack_model = YOLO(CRACK_MODEL)
            
            logging.info("Models loaded successfully")
        except ImportError:
            logging.warning(
                "ultralytics not installed. Running without detection. "
                "Install with: pip install ultralytics"
            )
        except Exception as e:
            logging.warning(f"Could not load models: {e}. Running without detection.")
    
    def detect(self, frame):
        """
        Run both detection models on a frame.
        
        Returns list of dicts:
          [
            {
              "type": "person",
              "confidence": 92.3,
              "bbox": [x, y, w, h]   # pixel coordinates
            },
            ...
          ]
        """
        detections = []
        
        # Person detection
        if self.person_model:
            results = self.person_model(frame, verbose=False, conf=PERSON_CONF_MIN)
            for r in results:
                for box in r.boxes:
                    cls = int(box.cls[0])
                    # YOLOv8 class 0 = person
                    if cls == 0:
                        x1, y1, x2, y2 = box.xyxy[0].tolist()
                        detections.append({
                            "type": "person",
                            "confidence": round(float(box.conf[0]) * 100, 1),
                            "bbox": [
                                int(x1),
                                int(y1),
                                int(x2 - x1),
                                int(y2 - y1),
                            ],
                        })
        
        # Crack detection
        if self.crack_model:
            results = self.crack_model(frame, verbose=False, conf=CRACK_CONF_MIN)
            for r in results:
                for box in r.boxes:
                    x1, y1, x2, y2 = box.xyxy[0].tolist()
                    detections.append({
                        "type": "crack",
                        "confidence": round(float(box.conf[0]) * 100, 1),
                        "bbox": [
                            int(x1),
                            int(y1),
                            int(x2 - x1),
                            int(y2 - y1),
                        ],
                    })
        
        return detections


# ─── Shared State ─────────────────────────────────────────

class SharedState:
    """Thread-safe shared state between MJPEG and WebSocket servers."""
    
    def __init__(self):
        self.latest_frame = None
        self.latest_detections = []
        self.connected_clients = set()
        self.detection_queue = deque(maxlen=100)
        self.lock = threading.Lock()
    
    def update_frame(self, frame):
        with self.lock:
            self.latest_frame = frame
    
    def update_detections(self, dets):
        with self.lock:
            self.latest_detections = dets
            for d in dets:
                self.detection_queue.append(d)
    
    def get_frame_jpeg(self):
        with self.lock:
            if self.latest_frame is None:
                return None
            _, buf = cv2.imencode(
                '.jpg', self.latest_frame,
                [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY]
            )
            return buf.tobytes()


state = SharedState()
engine = DetectionEngine()


# ─── Camera + Detection Loop ─────────────────────────────

def camera_loop():
    """Main camera capture and detection loop. Runs in its own thread."""
    cap = cv2.VideoCapture(CAMERA_INDEX)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, FRAME_WIDTH)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, FRAME_HEIGHT)
    
    if not cap.isOpened():
        logging.error("Cannot open camera. Check CAMERA_INDEX.")
        return
    
    logging.info(f"Camera opened: {FRAME_WIDTH}x{FRAME_HEIGHT}")
    frame_interval = 1.0 / DETECTION_FPS
    det_id_counter = 0
    
    while True:
        start = time.time()
        
        ret, frame = cap.read()
        if not ret:
            logging.warning("Frame read failed, retrying...")
            time.sleep(0.1)
            continue
        
        # Update shared frame (for MJPEG stream)
        state.update_frame(frame)
        
        # Run detection
        raw_dets = engine.detect(frame)
        gps = get_gps_position()
        
        # Build structured detection messages
        det_messages = []
        for d in raw_dets:
            det_id_counter += 1
            det_messages.append({
                "msg": "detection",
                "id": f"d{det_id_counter:07d}",
                "type": d["type"],
                "confidence": d["confidence"],
                "bbox": d["bbox"],
                "gps": gps,
                "timestamp": int(time.time() * 1000),
            })
        
        if det_messages:
            state.update_detections(det_messages)
        
        # Maintain target FPS
        elapsed = time.time() - start
        if elapsed < frame_interval:
            time.sleep(frame_interval - elapsed)


# ─── MJPEG HTTP Server ───────────────────────────────────

def start_mjpeg_server(port):
    """Flask MJPEG stream server."""
    from flask import Flask, Response
    
    app = Flask(__name__)
    app.logger.setLevel(logging.WARNING)
    
    def generate_frames():
        while True:
            jpeg = state.get_frame_jpeg()
            if jpeg:
                yield (
                    b'--frame\r\n'
                    b'Content-Type: image/jpeg\r\n\r\n' + jpeg + b'\r\n'
                )
            time.sleep(0.033)  # ~30 FPS
    
    @app.route('/video_feed')
    def video_feed():
        return Response(
            generate_frames(),
            mimetype='multipart/x-mixed-replace; boundary=frame'
        )
    
    @app.route('/health')
    def health():
        return {"status": "ok", "camera": state.latest_frame is not None}
    
    logging.info(f"MJPEG stream: http://0.0.0.0:{port}/video_feed")
    app.run(host='0.0.0.0', port=port, threaded=True)


# ─── WebSocket Server ────────────────────────────────────

async def ws_handler(websocket):
    """Handle a single WebSocket client connection."""
    client_id = id(websocket)
    state.connected_clients.add(client_id)
    logging.info(f"Client connected ({len(state.connected_clients)} total)")
    
    try:
        # Send initial status
        await websocket.send(json.dumps({
            "msg": "status",
            "link": "connected",
            "model_loaded": engine.person_model is not None,
            "recording": False,
        }))
        
        last_telemetry = 0
        sent_detection_idx = len(state.detection_queue)
        
        while True:
            now = time.time()
            
            # Send telemetry every 500ms
            if now - last_telemetry > 0.5:
                telemetry = get_drone_telemetry()
                telemetry["msg"] = "telemetry"
                await websocket.send(json.dumps(telemetry))
                last_telemetry = now
            
            # Send any new detections
            current_len = len(state.detection_queue)
            if current_len > sent_detection_idx:
                new_dets = list(state.detection_queue)[sent_detection_idx:]
                for det in new_dets:
                    await websocket.send(json.dumps(det))
                sent_detection_idx = current_len
            
            # Check for client messages (e.g., commands)
            try:
                msg = await asyncio.wait_for(websocket.recv(), timeout=0.05)
                data = json.loads(msg)
                logging.info(f"Client command: {data}")
                # Handle commands here (e.g., change altitude, return home)
            except asyncio.TimeoutError:
                pass
            
            await asyncio.sleep(0.03)
    
    except Exception as e:
        logging.info(f"Client disconnected: {e}")
    finally:
        state.connected_clients.discard(client_id)


async def start_ws_server(port):
    """Start the WebSocket server."""
    import websockets
    logging.info(f"WebSocket server: ws://0.0.0.0:{port}")
    async with websockets.serve(ws_handler, "0.0.0.0", port):
        await asyncio.Future()  # run forever


# ─── Main ────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="Drone Inspection Detection Server")
    parser.add_argument("--video-port", type=int, default=5000, help="MJPEG stream port")
    parser.add_argument("--ws-port", type=int, default=8765, help="WebSocket port")
    parser.add_argument("--no-camera", action="store_true", help="Skip camera (WS telemetry only)")
    args = parser.parse_args()
    
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
    )
    
    logging.info("══════════════════════════════════════════")
    logging.info("  Drone Inspection Detection Server")
    logging.info("══════════════════════════════════════════")
    
    # Start camera + detection in background thread
    if not args.no_camera:
        cam_thread = threading.Thread(target=camera_loop, daemon=True)
        cam_thread.start()
    
    # Start MJPEG server in background thread
    mjpeg_thread = threading.Thread(
        target=start_mjpeg_server, args=(args.video_port,), daemon=True
    )
    mjpeg_thread.start()
    
    # Start WebSocket server (main thread event loop)
    asyncio.run(start_ws_server(args.ws_port))


if __name__ == "__main__":
    main()
