// import { useState, useEffect, useRef, useCallback, useMemo } from "react";

// // ══════════════════════════════════════════════════════════════
// //  CONFIGURATION — Edit this block for your drone setup.
// //  In production, this lives in src/config/droneConfig.js
// // ══════════════════════════════════════════════════════════════
// const CONFIG = {
//   drone: {
//     id: "DRN-001", name: "Inspector Alpha", model: "Custom Quadcopter",
//     camera: { model: "RPi Camera V3", resolution: "1920×1080", fov: 75, fps: 30 },
//     computer: { model: "Raspberry Pi 4B", ram: "8GB" },
//   },
//   area: {
//     name: "Site A — Industrial Complex",
//     latMin: 23.0200, latMax: 23.0260,
//     lonMin: 72.5700, lonMax: 72.5770,
//     cols: 24, rows: 18,
//   },
//   models: {
//     person: { color: "#22c55e", label: "PERSON", minConf: 55 },
//     crack:  { color: "#ef4444", label: "CRACK",  minConf: 50 },
//   },
//   dummy: {
//     interval: 1400, probability: 0.6, personRatio: 0.55,
//     confRange: [62, 98], speed: 0.04, targetInterval: 2200, trailLen: 120,
//     startPos: { lat: 23.0230, lon: 72.5735 }, alt: 45, bat: 92,
//   },
//   ws: { host: "192.168.1.100", port: 8765, videoPort: 5000 },
//   ui: { videoW: 640, videoH: 400, mapW: 500, mapH: 420, maxLog: 50, boxTTL: 80 },
// };

// // ══════════════════════════════════════════════════════════════
// //  HELPERS
// // ══════════════════════════════════════════════════════════════
// const uid = () => Math.random().toString(36).slice(2, 10);
// const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// const lerp = (a, b, t) => a + (b - a) * t;
// const ts = () => new Date().toLocaleTimeString("en-GB", { hour12: false });
// const gpsToGrid = (lat, lon) => ({
//   x: ((lon - CONFIG.area.lonMin) / (CONFIG.area.lonMax - CONFIG.area.lonMin)) * CONFIG.area.cols,
//   y: ((CONFIG.area.latMax - lat) / (CONFIG.area.latMax - CONFIG.area.latMin)) * CONFIG.area.rows,
// });
// const gridToGps = (gx, gy) => ({
//   lat: CONFIG.area.latMax - (gy / CONFIG.area.rows) * (CONFIG.area.latMax - CONFIG.area.latMin),
//   lon: CONFIG.area.lonMin + (gx / CONFIG.area.cols) * (CONFIG.area.lonMax - CONFIG.area.lonMin),
// });

// // Simulated aerial structures
// const STRUCTURES = [
//   { x: 80, y: 50, w: 150, h: 90 }, { x: 310, y: 120, w: 110, h: 70 },
//   { x: 160, y: 210, w: 80, h: 120 }, { x: 440, y: 40, w: 95, h: 95 },
//   { x: 40, y: 270, w: 130, h: 55 }, { x: 380, y: 230, w: 100, h: 80 },
//   { x: 520, y: 160, w: 70, h: 100 },
// ];

// // ══════════════════════════════════════════════════════════════
// //  MICRO COMPONENTS
// // ══════════════════════════════════════════════════════════════
// const Chip = ({ label, value, color = "#64748b" }) => (
//   <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-gray-800/70 border border-gray-700/40">
//     <span className="text-[10px] text-gray-500 uppercase tracking-widest">{label}</span>
//     <span className="text-[11px] font-mono font-semibold" style={{ color }}>{value}</span>
//   </div>
// );

// const Badge = ({ type, count }) => {
//   const c = CONFIG.models[type]?.color || "#888";
//   return (
//     <div className="flex items-center gap-1.5 px-2 py-0.5 rounded" style={{ background: c + "14", border: `1px solid ${c}30` }}>
//       <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: c }} />
//       <span className="text-[11px] font-mono font-medium" style={{ color: c }}>
//         {count} {CONFIG.models[type]?.label || type}
//       </span>
//     </div>
//   );
// };

// const TabBtn = ({ active, onClick, children }) => (
//   <button onClick={onClick} className={`px-3 py-1 text-[11px] font-mono transition-all rounded ${active ? "bg-blue-600/80 text-white shadow-sm shadow-blue-500/20" : "text-gray-500 hover:text-gray-300 hover:bg-gray-800/60"}`}>
//     {children}
//   </button>
// );

// // ══════════════════════════════════════════════════════════════
// //  MAIN DASHBOARD
// // ══════════════════════════════════════════════════════════════
// export default function Dashboard() {
//   // ── State ──
//   const [mode, setMode] = useState("dummy"); // "dummy" | "websocket"
//   const [videoSrc, setVideoSrc] = useState("sim");
//   const [isActive, setIsActive] = useState(true);
//   const [tab, setTab] = useState("monitor"); // "monitor" | "config" | "inject"

//   // Telemetry
//   const [telemetry, setTelemetry] = useState({
//     lat: CONFIG.dummy.startPos.lat, lon: CONFIG.dummy.startPos.lon,
//     alt: CONFIG.dummy.alt, bat: CONFIG.dummy.bat, heading: 0, speed: 2.1, link: "connected",
//   });
//   const [droneGrid, setDroneGrid] = useState(() => gpsToGrid(CONFIG.dummy.startPos.lat, CONFIG.dummy.startPos.lon));
//   const [droneTarget, setDroneTarget] = useState(() => gpsToGrid(CONFIG.dummy.startPos.lat, CONFIG.dummy.startPos.lon));
//   const [trail, setTrail] = useState([]);

//   // Detections
//   const [activeBoxes, setActiveBoxes] = useState([]);
//   const [gridMarkers, setGridMarkers] = useState([]);
//   const [log, setLog] = useState([]);

//   // Video
//   const [videoFile, setVideoFile] = useState(null);
//   const [webcamOn, setWebcamOn] = useState(false);

//   // WebSocket
//   const [wsStatus, setWsStatus] = useState("disconnected");
//   const [wsUrl, setWsUrl] = useState(`ws://${CONFIG.ws.host}:${CONFIG.ws.port}`);
//   const [mjpegUrl, setMjpegUrl] = useState(`http://${CONFIG.ws.host}:${CONFIG.ws.videoPort}/video_feed`);

//   // Manual inject form
//   const [injectType, setInjectType] = useState("person");
//   const [injectConf, setInjectConf] = useState(88);
//   const [injectLat, setInjectLat] = useState(CONFIG.dummy.startPos.lat.toFixed(4));
//   const [injectLon, setInjectLon] = useState(CONFIG.dummy.startPos.lon.toFixed(4));

//   // Refs
//   const vidCanvasRef = useRef(null);
//   const mapCanvasRef = useRef(null);
//   const videoElRef = useRef(null);
//   const fileInputRef = useRef(null);
//   const wcStreamRef = useRef(null);
//   const wsRef = useRef(null);
//   const animRef = useRef(null);
//   const frameRef = useRef(0);

//   const { cols, rows } = CONFIG.area;

//   // ── Inject a detection (from dummy engine, manual, or WebSocket) ──
//   const injectDetection = useCallback((det) => {
//     const grid = det.grid || gpsToGrid(det.gps.lat, det.gps.lon);
//     const full = {
//       id: det.id || uid(),
//       type: det.type,
//       confidence: det.confidence,
//       bbox: det.bbox || {
//         x: 30 + Math.random() * (CONFIG.ui.videoW - 160),
//         y: 20 + Math.random() * (CONFIG.ui.videoH - 140),
//         w: 50 + Math.random() * 80,
//         h: 50 + Math.random() * 80,
//       },
//       gps: det.gps,
//       grid,
//       timeStr: det.timeStr || ts(),
//       ttl: CONFIG.ui.boxTTL,
//     };
//     setActiveBoxes(prev => [...prev, full]);
//     setGridMarkers(prev => [...prev.slice(-(CONFIG.ui.maxLog - 1)), {
//       id: full.id, type: full.type, gps: full.gps, grid,
//       confidence: full.confidence, timeStr: full.timeStr,
//     }]);
//     setLog(prev => [full, ...prev].slice(0, CONFIG.ui.maxLog));
//   }, []);

//   // ── WebSocket connection ──
//   useEffect(() => {
//     if (mode !== "websocket") {
//       if (wsRef.current) { wsRef.current.close(); wsRef.current = null; }
//       setWsStatus("disconnected");
//       return;
//     }
//     let retries = 0;
//     const connect = () => {
//       setWsStatus("connecting");
//       const ws = new WebSocket(wsUrl);
//       wsRef.current = ws;
//       ws.onopen = () => { setWsStatus("connected"); retries = 0; };
//       ws.onmessage = (e) => {
//         try {
//           const data = JSON.parse(e.data);
//           if (data.msg === "detection") {
//             injectDetection({
//               id: data.id, type: data.type, confidence: data.confidence,
//               bbox: data.bbox ? { x: data.bbox[0], y: data.bbox[1], w: data.bbox[2], h: data.bbox[3] } : undefined,
//               gps: data.gps, timeStr: ts(),
//             });
//           } else if (data.msg === "telemetry") {
//             const g = gpsToGrid(data.position.lat, data.position.lon);
//             setTelemetry({
//               lat: data.position.lat, lon: data.position.lon,
//               alt: data.altitude, bat: data.battery, heading: data.heading,
//               speed: data.speed, link: "connected",
//             });
//             setDroneGrid(g);
//             setTrail(prev => [...prev.slice(-(CONFIG.dummy.trailLen - 1)), g]);
//           }
//         } catch {}
//       };
//       ws.onclose = () => {
//         setWsStatus("disconnected");
//         if (retries < 10) { retries++; setTimeout(connect, 3000); }
//       };
//       ws.onerror = () => ws.close();
//     };
//     connect();
//     return () => { if (wsRef.current) wsRef.current.close(); };
//   }, [mode, wsUrl, injectDetection]);

//   // ── Dummy drone movement ──
//   useEffect(() => {
//     if (!isActive || mode !== "dummy") return;
//     const iv = setInterval(() => {
//       setDroneTarget({ x: clamp(Math.random() * cols, 1.5, cols - 1.5), y: clamp(Math.random() * rows, 1.5, rows - 1.5) });
//     }, CONFIG.dummy.targetInterval);
//     return () => clearInterval(iv);
//   }, [isActive, mode, cols, rows]);

//   useEffect(() => {
//     if (!isActive || mode !== "dummy") return;
//     const iv = setInterval(() => {
//       setDroneGrid(prev => {
//         const nx = lerp(prev.x, droneTarget.x, CONFIG.dummy.speed);
//         const ny = lerp(prev.y, droneTarget.y, CONFIG.dummy.speed);
//         const gps = gridToGps(nx, ny);
//         setTelemetry(t => ({ ...t, lat: gps.lat, lon: gps.lon }));
//         setTrail(tr => [...tr.slice(-(CONFIG.dummy.trailLen - 1)), { x: nx, y: ny }]);
//         return { x: nx, y: ny };
//       });
//     }, 50);
//     return () => clearInterval(iv);
//   }, [isActive, mode, droneTarget]);

//   // ── Dummy detection generator ──
//   useEffect(() => {
//     if (!isActive || mode !== "dummy") return;
//     const iv = setInterval(() => {
//       if (Math.random() > CONFIG.dummy.probability) return;
//       const type = Math.random() < CONFIG.dummy.personRatio ? "person" : "crack";
//       const [lo, hi] = CONFIG.dummy.confRange;
//       const conf = parseFloat((lo + Math.random() * (hi - lo)).toFixed(1));
//       const gx = clamp(droneGrid.x + (Math.random() - 0.5) * 4, 0.5, cols - 0.5);
//       const gy = clamp(droneGrid.y + (Math.random() - 0.5) * 4, 0.5, rows - 0.5);
//       const gps = gridToGps(gx, gy);
//       injectDetection({ type, confidence: conf, gps, grid: { x: gx, y: gy } });
//     }, CONFIG.dummy.interval);
//     return () => clearInterval(iv);
//   }, [isActive, mode, droneGrid, cols, rows, injectDetection]);

//   // ── Active box TTL decay ──
//   useEffect(() => {
//     if (!isActive) return;
//     const iv = setInterval(() => {
//       setActiveBoxes(prev => prev.map(b => ({ ...b, ttl: b.ttl - 1 })).filter(b => b.ttl > 0));
//     }, 40);
//     return () => clearInterval(iv);
//   }, [isActive]);

//   // ── Webcam ──
//   const startWebcam = useCallback(async () => {
//     try {
//       const s = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 400 } });
//       wcStreamRef.current = s; setWebcamOn(true);
//     } catch { setVideoSrc("sim"); }
//   }, []);
//   const stopWebcam = useCallback(() => {
//     wcStreamRef.current?.getTracks().forEach(t => t.stop());
//     wcStreamRef.current = null; setWebcamOn(false);
//   }, []);
//   useEffect(() => { if (videoSrc === "cam") startWebcam(); else stopWebcam(); return stopWebcam; }, [videoSrc, startWebcam, stopWebcam]);

//   // ── File video ──
//   useEffect(() => {
//     if (videoSrc === "file" && videoFile && videoElRef.current) {
//       const url = URL.createObjectURL(videoFile);
//       videoElRef.current.src = url; videoElRef.current.play();
//       return () => URL.revokeObjectURL(url);
//     }
//   }, [videoSrc, videoFile]);

//   // ══════════════════════════════════════════════════════════
//   //  VIDEO CANVAS RENDERER
//   // ══════════════════════════════════════════════════════════
//   useEffect(() => {
//     const c = vidCanvasRef.current; if (!c) return;
//     const ctx = c.getContext("2d");
//     const W = c.width, H = c.height;
//     let running = true;

//     const draw = () => {
//       if (!running) return;
//       // Background
//       if (videoSrc === "cam" && wcStreamRef.current) {
//         const v = document.createElement("video"); v.srcObject = wcStreamRef.current; v.play();
//         try { ctx.drawImage(v, 0, 0, W, H); } catch {}
//       } else if (videoSrc === "file" && videoElRef.current && !videoElRef.current.paused) {
//         try { ctx.drawImage(videoElRef.current, 0, 0, W, H); } catch {}
//       } else if (videoSrc === "mjpeg") {
//               ctx.fillStyle = "#0d1117"; ctx.fillRect(0, 0, W, H);
//       } else {
//         // Simulated aerial
//         ctx.fillStyle = "#0b1018"; ctx.fillRect(0, 0, W, H);
//         const t = Date.now() * 0.001;
//         for (let i = 0; i < 180; i++) {
//           const sx = (i * 37.7 + t * 6) % W, sy = (i * 23.3 + t * 4) % H;
//           ctx.fillStyle = `rgba(${35 + Math.sin(i)*8},${42 + Math.cos(i*.7)*8},${50 + Math.sin(i*1.3)*6},0.5)`;
//           ctx.fillRect(sx, sy, 3 + Math.sin(i * .5) * 2, 3 + Math.cos(i * .3) * 2);
//         }
//         STRUCTURES.forEach((s, i) => {
//           const ox = Math.sin(t * .3 + i) * 1.5, oy = Math.cos(t * .2 + i) * 1.5;
//           ctx.fillStyle = `rgba(${52+i*7},${58+i*5},${70+i*4},0.65)`;
//           ctx.fillRect(s.x + ox, s.y + oy, s.w, s.h);
//           ctx.strokeStyle = "rgba(90,100,120,0.35)"; ctx.lineWidth = 1;
//           ctx.strokeRect(s.x + ox, s.y + oy, s.w, s.h);
//         });
//         for (let y = 0; y < H; y += 3) {
//           ctx.fillStyle = `rgba(0,0,0,${0.04 + Math.sin(y * .1 + t * 3) * .015})`;
//           ctx.fillRect(0, y, W, 1.5);
//         }
//         const scanY = (t * 55) % H;
//         const gr = ctx.createLinearGradient(0, scanY - 15, 0, scanY + 15);
//         gr.addColorStop(0, "transparent"); gr.addColorStop(0.5, "rgba(59,130,246,0.06)"); gr.addColorStop(1, "transparent");
//         ctx.fillStyle = gr; ctx.fillRect(0, scanY - 15, W, 30);
//       }

//       // Detection boxes
//       activeBoxes.forEach(d => {
//         const alpha = Math.min(1, d.ttl / 20);
//         const c = CONFIG.models[d.type]?.color || "#888";
//         const { x, y, w, h } = d.bbox;
//         ctx.strokeStyle = c; ctx.globalAlpha = alpha; ctx.lineWidth = 2;
//         ctx.setLineDash([5, 3]); ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
//         // Corners
//         const L = 10; ctx.lineWidth = 2.5;
//         [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]].forEach(([cx,cy,dx,dy]) => {
//           ctx.beginPath(); ctx.moveTo(cx, cy + dy * L); ctx.lineTo(cx, cy); ctx.lineTo(cx + dx * L, cy); ctx.stroke();
//         });
//         // Label
//         const lbl = `${CONFIG.models[d.type]?.label || d.type} ${d.confidence}%`;
//         ctx.font = "bold 10px ui-monospace,monospace";
//         const tw = ctx.measureText(lbl).width;
//         ctx.fillStyle = c; ctx.fillRect(x, y - 18, tw + 10, 16);
//         ctx.fillStyle = "#fff"; ctx.fillText(lbl, x + 5, y - 5);
//         ctx.globalAlpha = 1;
//       });

//       // HUD
//       ctx.fillStyle = "rgba(59,130,246,0.5)"; ctx.font = "10px ui-monospace,monospace";
//       ctx.fillText(`${ts()}  |  SRC: ${videoSrc.toUpperCase()}  |  MODE: ${mode.toUpperCase()}`, 8, H - 8);
//       ctx.strokeStyle = "rgba(59,130,246,0.15)"; ctx.lineWidth = 1; ctx.setLineDash([3,3]);
//       ctx.beginPath(); ctx.moveTo(W/2,0); ctx.lineTo(W/2,H); ctx.moveTo(0,H/2); ctx.lineTo(W,H/2); ctx.stroke();
//       ctx.beginPath(); ctx.arc(W/2,H/2,25,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]);

//       frameRef.current++;
//       animRef.current = requestAnimationFrame(draw);
//     };
//     draw();
//     return () => { running = false; cancelAnimationFrame(animRef.current); };
//   }, [videoSrc, activeBoxes, webcamOn, mode]);

//   // ══════════════════════════════════════════════════════════
//   //  MAP CANVAS RENDERER
//   // ══════════════════════════════════════════════════════════
//   useEffect(() => {
//     const c = mapCanvasRef.current; if (!c) return;
//     const ctx = c.getContext("2d");
//     const W = c.width, H = c.height;
//     const cw = W / cols, ch = H / rows;

//     ctx.fillStyle = "#060a13"; ctx.fillRect(0, 0, W, H);

//     // Grid
//     ctx.strokeStyle = "rgba(255,255,255,0.05)"; ctx.lineWidth = 1;
//     for (let i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, H); ctx.stroke(); }
//     for (let j = 0; j <= rows; j++) { ctx.beginPath(); ctx.moveTo(0, j * ch); ctx.lineTo(W, j * ch); ctx.stroke(); }

//     // GPS axis labels
//     ctx.fillStyle = "rgba(100,116,139,0.4)"; ctx.font = "8px ui-monospace,monospace";
//     for (let i = 0; i <= cols; i += 4) {
//       const lon = CONFIG.area.lonMin + (i / cols) * (CONFIG.area.lonMax - CONFIG.area.lonMin);
//       ctx.fillText(lon.toFixed(3), i * cw + 2, H - 3);
//     }
//     for (let j = 0; j <= rows; j += 3) {
//       const lat = CONFIG.area.latMax - (j / rows) * (CONFIG.area.latMax - CONFIG.area.latMin);
//       ctx.save(); ctx.translate(3, j * ch + 3);
//       ctx.fillText(lat.toFixed(3), 0, 0); ctx.restore();
//     }

//     // Trail
//     if (trail.length > 1) {
//       ctx.beginPath(); ctx.moveTo(trail[0].x * cw, trail[0].y * ch);
//       trail.forEach((p, i) => { if (i) ctx.lineTo(p.x * cw, p.y * ch); });
//       ctx.strokeStyle = "rgba(59,130,246,0.25)"; ctx.lineWidth = 1.5; ctx.stroke();
//     }

//     // Markers
//     gridMarkers.forEach((m, i) => {
//       const mx = m.grid.x * cw, my = m.grid.y * ch;
//       const c = CONFIG.models[m.type]?.color || "#888";
//       const age = gridMarkers.length - i;
//       const alpha = Math.max(0.25, 1 - age * 0.012);

//       ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2);
//       ctx.fillStyle = c + Math.round(alpha * 30).toString(16).padStart(2, "0"); ctx.fill();
//       ctx.beginPath(); ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
//       ctx.fillStyle = c + Math.round(alpha * 255).toString(16).padStart(2, "0"); ctx.fill();

//       if (age <= 3) {
//         ctx.font = "bold 9px ui-monospace,monospace"; ctx.fillStyle = c;
//         ctx.fillText(m.type === "person" ? "P" : "C", mx + 8, my + 3);
//       }
//     });

//     // Drone
//     const dx = droneGrid.x * cw, dy = droneGrid.y * ch;
//     const glow = ctx.createRadialGradient(dx, dy, 0, dx, dy, 18);
//     glow.addColorStop(0, "rgba(59,130,246,0.35)"); glow.addColorStop(1, "transparent");
//     ctx.fillStyle = glow; ctx.fillRect(dx - 18, dy - 18, 36, 36);
//     ctx.save(); ctx.translate(dx, dy);
//     ctx.fillStyle = "#3b82f6";
//     ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fill();
//     ctx.restore();

//     // Info
//     const gps = gridToGps(droneGrid.x, droneGrid.y);
//     ctx.fillStyle = "rgba(59,130,246,0.6)"; ctx.font = "10px ui-monospace,monospace";
//     ctx.fillText(`${gps.lat.toFixed(4)}°N  ${gps.lon.toFixed(4)}°E`, 6, 14);
//     ctx.fillText(`${CONFIG.area.name}`, 6, H - 4);

//   }, [droneGrid, gridMarkers, trail, cols, rows, frameRef.current]);

//   // ── Counts ──
//   const pCount = gridMarkers.filter(m => m.type === "person").length;
//   const cCount = gridMarkers.filter(m => m.type === "crack").length;

//   // ══════════════════════════════════════════════════════════
//   //  RENDER
//   // ══════════════════════════════════════════════════════════
//   return (
//     <div className="min-h-screen text-gray-200" style={{ background: "#060a13", fontFamily: "'Inter',system-ui,sans-serif" }}>
//       {/* Hidden elements */}
//       <video ref={videoElRef} style={{ display: "none" }} loop muted playsInline />
//       <input ref={fileInputRef} type="file" accept="video/*" style={{ display: "none" }}
//         onChange={e => { if (e.target.files[0]) { setVideoFile(e.target.files[0]); setVideoSrc("file"); }}} />

//       {/* ═══ HEADER ═══ */}
//       <header className="border-b px-4 py-2.5" style={{ borderColor: "#1a2540" }}>
//         <div className="flex items-center justify-between flex-wrap gap-2">
//           <div className="flex items-center gap-3">
//             <div className="flex items-center gap-2">
//               <div className={`w-2 h-2 rounded-full ${isActive && (mode === "dummy" || wsStatus === "connected") ? "bg-emerald-500 animate-pulse" : "bg-gray-600"}`} />
//               <span className="text-sm font-bold tracking-wide text-gray-100">DRONE INSPECT</span>
//             </div>
//             <span className="text-[10px] font-mono text-gray-600 hidden sm:inline">
//               {CONFIG.drone.id} — {mode === "dummy" ? "SIMULATION" : wsStatus.toUpperCase()}
//             </span>
//           </div>
//           <div className="flex items-center gap-1.5 flex-wrap">
//             <Chip label="ALT" value={`${telemetry.alt}m`} color="#3b82f6" />
//             <Chip label="BAT" value={`${telemetry.bat}%`} color={telemetry.bat > 30 ? "#22c55e" : "#ef4444"} />
//             <Chip label="GPS" value={`${telemetry.lat.toFixed(4)}, ${telemetry.lon.toFixed(4)}`} color="#f59e0b" />
//             <Chip label="LINK" value={mode === "dummy" ? "SIM" : wsStatus === "connected" ? "LIVE" : "OFF"}
//               color={mode === "dummy" ? "#3b82f6" : wsStatus === "connected" ? "#22c55e" : "#ef4444"} />
//           </div>
//         </div>
//       </header>

//       {/* ═══ TABS + CONTROLS ═══ */}
//       <div className="border-b px-4 py-2 flex items-center justify-between flex-wrap gap-2" style={{ borderColor: "#1a2540" }}>
//         <div className="flex items-center gap-2">
//           {/* Main tabs */}
//           <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-gray-800/40 border border-gray-700/30">
//             {[["monitor", "MONITOR"], ["config", "CONFIG"], ["inject", "INJECT"]].map(([k, l]) => (
//               <TabBtn key={k} active={tab === k} onClick={() => setTab(k)}>{l}</TabBtn>
//             ))}
//           </div>
//           <div className="w-px h-5 bg-gray-700/40 mx-1" />
//           {/* Data source */}
//           <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-gray-800/40 border border-gray-700/30">
//             {[["dummy", "DUMMY"], ["websocket", "LIVE"]].map(([k, l]) => (
//               <TabBtn key={k} active={mode === k} onClick={() => setMode(k)}>{l}</TabBtn>
//             ))}
//           </div>
//           {/* Video source */}
//           {tab === "monitor" && (
//             <>
//               <div className="w-px h-5 bg-gray-700/40 mx-1" />
//               <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-gray-800/40 border border-gray-700/30">
//                 {[["sim", "SIM"], ["cam", "CAM"], ["file", "FILE"], ["mjpeg", "PI"]].map(([k, l]) => (
//                   <TabBtn key={k} active={videoSrc === k} onClick={() => {
//                     if (k === "file") fileInputRef.current?.click(); else setVideoSrc(k);
//                   }}>{l}</TabBtn>
//                 ))}
//               </div>
//             </>
//           )}
//         </div>
//         <div className="flex items-center gap-2">
//           <button onClick={() => setIsActive(a => !a)}
//             className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-all ${isActive ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-gray-700 bg-gray-800/50 text-gray-500"}`}>
//             {isActive ? "● ACTIVE" : "○ PAUSED"}
//           </button>
//           <button onClick={() => { setGridMarkers([]); setLog([]); setTrail([]); }}
//             className="px-2.5 py-1 rounded text-[11px] font-mono border border-gray-700/40 text-gray-500 hover:bg-gray-800/60">CLEAR</button>
//           <Badge type="person" count={pCount} />
//           <Badge type="crack" count={cCount} />
//         </div>
//       </div>

//       {/* ═══ MAIN CONTENT ═══ */}
//       {tab === "monitor" && (
//         <>
//           <div className="flex flex-col lg:flex-row">
//             {/* Video panel */}
//             <div className="lg:w-3/5 border-r" style={{ borderColor: "#1a2540" }}>
//               <div className="px-3 py-1.5 border-b flex items-center justify-between" style={{ borderColor: "#141d30" }}>
//                 <div className="flex items-center gap-2">
//                   <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
//                   <span className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">Live Feed</span>
//                 </div>
//                 <span className="text-[10px] font-mono text-gray-600">
//                   {videoSrc === "file" && videoFile ? videoFile.name : videoSrc.toUpperCase()} — {CONFIG.ui.videoW}×{CONFIG.ui.videoH}
//                 </span>
//               </div>
//               <div className="p-2 flex justify-center" style={{ background: "#060a13" }}>
//                 {videoSrc === "mjpeg" ? (
//                   <iframe
//                     src={mjpegUrl}
//                     title="Pi Stream"
//                     className="rounded border w-full"
//                     style={{ borderColor: "#1a2540", width: CONFIG.ui.videoW, height: CONFIG.ui.videoH, border: "none" }}
//                     allow="camera"
//                   />
//                 ) : (
//                   <canvas ref={vidCanvasRef} width={CONFIG.ui.videoW} height={CONFIG.ui.videoH}
//                     className="rounded border w-full" style={{ borderColor: "#1a2540", maxWidth: CONFIG.ui.videoW }} />
//                 )}
//               </div>
//             </div>
//             {/* Map panel */}
//             <div className="lg:w-2/5">
//               <div className="px-3 py-1.5 border-b flex items-center justify-between" style={{ borderColor: "#141d30" }}>
//                 <div className="flex items-center gap-2">
//                   <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
//                   <span className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">GPS Detection Map</span>
//                 </div>
//                 <span className="text-[10px] font-mono text-gray-600">{cols}×{rows} Grid</span>
//               </div>
//               <div className="p-2 flex justify-center" style={{ background: "#060a13" }}>
//                 <canvas ref={mapCanvasRef} width={CONFIG.ui.mapW} height={CONFIG.ui.mapH}
//                   className="rounded border w-full" style={{ borderColor: "#1a2540", maxWidth: CONFIG.ui.mapW }} />
//               </div>
//               <div className="px-3 pb-2 flex items-center gap-4 text-[10px] text-gray-500">
//                 <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-500" /> Drone</span>
//                 <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500" /> Person</span>
//                 <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500" /> Crack</span>
//                 <span className="flex items-center gap-1"><span className="inline-block w-2 h-0.5 rounded bg-blue-500/30" /> Trail</span>
//               </div>
//             </div>
//           </div>

//           {/* Detection log */}
//           <div className="border-t" style={{ borderColor: "#1a2540" }}>
//             <div className="px-4 py-1.5 border-b flex items-center justify-between" style={{ borderColor: "#141d30" }}>
//               <span className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">Detection Log</span>
//               <span className="text-[10px] font-mono text-gray-600">{log.length} entries</span>
//             </div>
//             <div className="overflow-auto" style={{ maxHeight: 180 }}>
//               <table className="w-full text-[11px] font-mono">
//                 <thead><tr className="text-gray-600 border-b" style={{ borderColor: "#141d30" }}>
//                   <th className="px-3 py-1.5 text-left font-medium">TIME</th>
//                   <th className="px-3 py-1.5 text-left font-medium">TYPE</th>
//                   <th className="px-3 py-1.5 text-left font-medium">CONF</th>
//                   <th className="px-3 py-1.5 text-left font-medium">GPS</th>
//                   <th className="px-3 py-1.5 text-left font-medium">GRID</th>
//                   <th className="px-3 py-1.5 text-left font-medium">ID</th>
//                 </tr></thead>
//                 <tbody>
//                   {log.length === 0 ? (
//                     <tr><td colSpan={6} className="px-3 py-5 text-center text-gray-700">Waiting for detections…</td></tr>
//                   ) : log.slice(0, 20).map(d => (
//                     <tr key={d.id} className="border-b hover:bg-gray-800/20 transition-colors" style={{ borderColor: "#0e1525" }}>
//                       <td className="px-3 py-1 text-gray-500">{d.timeStr}</td>
//                       <td className="px-3 py-1">
//                         <span className="px-1.5 py-0.5 rounded text-[10px] font-bold"
//                           style={{ color: CONFIG.models[d.type]?.color, background: (CONFIG.models[d.type]?.color || "#888") + "15" }}>
//                           {CONFIG.models[d.type]?.label || d.type}
//                         </span>
//                       </td>
//                       <td className="px-3 py-1" style={{ color: d.confidence > 85 ? "#22c55e" : d.confidence > 70 ? "#f59e0b" : "#ef4444" }}>{d.confidence}%</td>
//                       <td className="px-3 py-1 text-gray-500">{d.gps.lat.toFixed(4)}, {d.gps.lon.toFixed(4)}</td>
//                       <td className="px-3 py-1 text-gray-500">({d.grid.x.toFixed(1)}, {d.grid.y.toFixed(1)})</td>
//                       <td className="px-3 py-1 text-gray-700">{d.id}</td>
//                     </tr>
//                   ))}
//                 </tbody>
//               </table>
//             </div>
//           </div>
//         </>
//       )}

//       {/* ═══ CONFIG TAB ═══ */}
//       {tab === "config" && (
//         <div className="p-5 max-w-3xl mx-auto space-y-5">
//           {/* Drone hardware */}
//           <div className="rounded-lg border p-4" style={{ background: "#0c1221", borderColor: "#1a2540" }}>
//             <h3 className="text-xs font-mono text-gray-400 uppercase tracking-widest mb-3">Drone Hardware</h3>
//             <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[12px]">
//               {[
//                 ["ID", CONFIG.drone.id], ["Name", CONFIG.drone.name], ["Model", CONFIG.drone.model],
//                 ["Camera", CONFIG.drone.camera.model], ["Resolution", CONFIG.drone.camera.resolution],
//                 ["FOV", CONFIG.drone.camera.fov + "°"], ["FPS", CONFIG.drone.camera.fps],
//                 ["Computer", CONFIG.drone.computer.model], ["RAM", CONFIG.drone.computer.ram],
//               ].map(([k, v]) => (
//                 <div key={k}><span className="text-gray-600 text-[10px] uppercase">{k}</span><div className="text-gray-300 font-mono">{v}</div></div>
//               ))}
//             </div>
//           </div>
//           {/* Inspection area */}
//           <div className="rounded-lg border p-4" style={{ background: "#0c1221", borderColor: "#1a2540" }}>
//             <h3 className="text-xs font-mono text-gray-400 uppercase tracking-widest mb-3">Inspection Area</h3>
//             <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
//               {[
//                 ["Site", CONFIG.area.name], ["Grid", `${CONFIG.area.cols}×${CONFIG.area.rows}`],
//                 ["Lat Range", `${CONFIG.area.latMin}–${CONFIG.area.latMax}`],
//                 ["Lon Range", `${CONFIG.area.lonMin}–${CONFIG.area.lonMax}`],
//               ].map(([k, v]) => (
//                 <div key={k}><span className="text-gray-600 text-[10px] uppercase">{k}</span><div className="text-gray-300 font-mono text-[11px]">{v}</div></div>
//               ))}
//             </div>
//           </div>
//           {/* Connection */}
//           <div className="rounded-lg border p-4" style={{ background: "#0c1221", borderColor: "#1a2540" }}>
//             <h3 className="text-xs font-mono text-gray-400 uppercase tracking-widest mb-3">WebSocket Connection</h3>
//             <div className="space-y-2">
//               <div className="flex items-center gap-2">
//                 <label className="text-[11px] text-gray-500 w-20">WS URL</label>
//                 <input value={wsUrl} onChange={e => setWsUrl(e.target.value)}
//                   className="flex-1 px-2 py-1 rounded text-[11px] font-mono bg-gray-900 border border-gray-700 text-gray-300 focus:outline-none focus:border-blue-500" />
//               </div>
//               <div className="flex items-center gap-2">
//                 <label className="text-[11px] text-gray-500 w-20">MJPEG</label>
//                 <input value={mjpegUrl} onChange={e => setMjpegUrl(e.target.value)}
//                   className="flex-1 px-2 py-1 rounded text-[11px] font-mono bg-gray-900 border border-gray-700 text-gray-300 focus:outline-none focus:border-blue-500" />
//               </div>
//               <div className="flex items-center gap-3 mt-2">
//                 <div className={`w-2 h-2 rounded-full ${wsStatus === "connected" ? "bg-emerald-500" : wsStatus === "connecting" ? "bg-amber-500 animate-pulse" : "bg-gray-600"}`} />
//                 <span className="text-[11px] font-mono text-gray-400">{wsStatus.toUpperCase()}</span>
//               </div>
//             </div>
//           </div>
//           {/* Detection models */}
//           <div className="rounded-lg border p-4" style={{ background: "#0c1221", borderColor: "#1a2540" }}>
//             <h3 className="text-xs font-mono text-gray-400 uppercase tracking-widest mb-3">Detection Models</h3>
//             <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
//               {Object.entries(CONFIG.models).map(([key, m]) => (
//                 <div key={key} className="rounded p-3 border" style={{ borderColor: m.color + "30", background: m.color + "08" }}>
//                   <div className="text-[12px] font-mono font-semibold" style={{ color: m.color }}>{m.label}</div>
//                   <div className="text-[11px] text-gray-500 mt-1">Min confidence: {m.minConf}%</div>
//                   <div className="text-[11px] text-gray-500">Color: {m.color}</div>
//                 </div>
//               ))}
//             </div>
//           </div>
//         </div>
//       )}

//       {/* ═══ INJECT TAB ═══ */}
//       {tab === "inject" && (
//         <div className="p-5 max-w-xl mx-auto space-y-4">
//           <div className="rounded-lg border p-5" style={{ background: "#0c1221", borderColor: "#1a2540" }}>
//             <h3 className="text-xs font-mono text-gray-400 uppercase tracking-widest mb-4">Manual Detection Injection</h3>
//             <p className="text-[12px] text-gray-500 mb-4">
//               Add detections manually for demos and testing. These appear on both the video panel and the grid map exactly like real detections.
//             </p>
//             <div className="space-y-3">
//               <div className="flex items-center gap-3">
//                 <label className="text-[11px] text-gray-500 w-24">Type</label>
//                 <div className="flex gap-1">
//                   {["person", "crack"].map(t => (
//                     <button key={t} onClick={() => setInjectType(t)}
//                       className={`px-3 py-1 rounded text-[11px] font-mono border transition-all ${injectType === t ? "border-blue-500/40 bg-blue-500/10 text-blue-400" : "border-gray-700 text-gray-500"}`}>
//                       {CONFIG.models[t]?.label || t}
//                     </button>
//                   ))}
//                 </div>
//               </div>
//               <div className="flex items-center gap-3">
//                 <label className="text-[11px] text-gray-500 w-24">Confidence</label>
//                 <input type="range" min="30" max="100" value={injectConf} onChange={e => setInjectConf(+e.target.value)}
//                   className="flex-1 h-1 rounded-full appearance-none bg-gray-700" />
//                 <span className="text-[12px] font-mono text-gray-300 w-10 text-right">{injectConf}%</span>
//               </div>
//               <div className="flex items-center gap-3">
//                 <label className="text-[11px] text-gray-500 w-24">Latitude</label>
//                 <input value={injectLat} onChange={e => setInjectLat(e.target.value)}
//                   className="flex-1 px-2 py-1 rounded text-[11px] font-mono bg-gray-900 border border-gray-700 text-gray-300 focus:outline-none focus:border-blue-500" />
//               </div>
//               <div className="flex items-center gap-3">
//                 <label className="text-[11px] text-gray-500 w-24">Longitude</label>
//                 <input value={injectLon} onChange={e => setInjectLon(e.target.value)}
//                   className="flex-1 px-2 py-1 rounded text-[11px] font-mono bg-gray-900 border border-gray-700 text-gray-300 focus:outline-none focus:border-blue-500" />
//               </div>
//               <button onClick={() => {
//                 injectDetection({
//                   type: injectType, confidence: injectConf,
//                   gps: { lat: parseFloat(injectLat), lon: parseFloat(injectLon) },
//                 });
//               }}
//                 className="w-full mt-2 px-4 py-2 rounded-lg text-[12px] font-mono font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors">
//                 INJECT DETECTION
//               </button>
//             </div>
//           </div>

//           {/* Quick inject presets */}
//           <div className="rounded-lg border p-4" style={{ background: "#0c1221", borderColor: "#1a2540" }}>
//             <h3 className="text-xs font-mono text-gray-400 uppercase tracking-widest mb-3">Quick Presets</h3>
//             <div className="grid grid-cols-2 gap-2">
//               {[
//                 { label: "Person — North", type: "person", conf: 94, lat: 23.0250, lon: 72.5730 },
//                 { label: "Crack — East", type: "crack", conf: 87, lat: 23.0228, lon: 72.5760 },
//                 { label: "Person — Center", type: "person", conf: 91, lat: 23.0230, lon: 72.5735 },
//                 { label: "Crack — South", type: "crack", conf: 76, lat: 23.0210, lon: 72.5720 },
//                 { label: "Cluster — 3 cracks", type: "multi-crack", conf: 0, lat: 0, lon: 0 },
//                 { label: "Cluster — 5 persons", type: "multi-person", conf: 0, lat: 0, lon: 0 },
//               ].map((p, i) => (
//                 <button key={i} onClick={() => {
//                   if (p.type === "multi-crack") {
//                     for (let n = 0; n < 3; n++) setTimeout(() => injectDetection({
//                       type: "crack", confidence: 70 + Math.random() * 25,
//                       gps: { lat: 23.0220 + Math.random() * 0.002, lon: 72.5740 + Math.random() * 0.002 },
//                     }), n * 300);
//                   } else if (p.type === "multi-person") {
//                     for (let n = 0; n < 5; n++) setTimeout(() => injectDetection({
//                       type: "person", confidence: 75 + Math.random() * 20,
//                       gps: { lat: 23.0235 + Math.random() * 0.003, lon: 72.5720 + Math.random() * 0.003 },
//                     }), n * 250);
//                   } else {
//                     injectDetection({ type: p.type, confidence: p.conf, gps: { lat: p.lat, lon: p.lon } });
//                   }
//                 }}
//                   className="px-3 py-2 rounded border text-[11px] font-mono text-gray-400 hover:text-gray-200 hover:bg-gray-800/50 transition-colors text-left"
//                   style={{ borderColor: "#1a2540" }}>
//                   {p.label}
//                 </button>
//               ))}
//             </div>
//           </div>
//         </div>
//       )}

//       {/* ═══ FOOTER ═══ */}
//       <footer className="border-t px-4 py-1.5 flex items-center justify-between text-[10px] font-mono text-gray-700" style={{ borderColor: "#1a2540" }}>
//         <span>Drone Inspection System — {CONFIG.drone.name} — {mode === "dummy" ? "Simulation Mode" : "Live Mode"}</span>
//         <span>{ts()}</span>
//       </footer>
//     </div>
//   );
// }

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import DroneConfig from './config/droneConfig.js';

/* ══════════════════════════════════════════════════════════
   THEMES
   ══════════════════════════════════════════════════════════ */
const THEMES = {
  night: {
    ink: "#0A0C09", inkDeep: "#060806", panel: "#101410", panelLit: "#151A14",
    rule: "#242D22", ruleLit: "#39452F",
    phosphor: "#FFB020", phosphorDim: "#7A5A1E",
    chart: "#E879C7", person: "#4ADE80", crack: "#FB7185",
    text: "#D8DCD2", textDim: "#6E7668", textFaint: "#454C42",
  },
  day: {
    ink: "#F5F3EC", inkDeep: "#EAE7DD", panel: "#FFFEF9", panelLit: "#FFFFFF",
    rule: "#C9C4B4", ruleLit: "#A69F88",
    phosphor: "#8B4513", phosphorDim: "#B8905A",
    chart: "#B83280", person: "#15803D", crack: "#B91C1C",
    text: "#1F1D18", textDim: "#5C574B", textFaint: "#8B8674",
  },
};

const CONFIG = {
  drone: {
    id: "DRN-001", name: "Inspector Alpha", model: "Custom Quadcopter",
    camera: { model: "RPi Camera V3", resolution: "1920×1080", fov: 75, fps: 30 },
    computer: { model: "Raspberry Pi 4B", ram: "8GB" },
  },
  area: {
    name: "Site A — Industrial Complex",
    latMin: 23.0200, latMax: 23.0260,
    lonMin: 72.5700, lonMax: 72.5770,
    cols: 24, rows: 18,
  },
  models: {
    person: { label: "PERSON", minConf: 55 },
    crack:  { label: "CRACK",  minConf: 50 },
  },
  dummy: {
    interval: 1400, probability: 0.6, personRatio: 0.55,
    confRange: [62, 98], speed: 0.04, targetInterval: 2200, trailLen: 200,
    startPos: { lat: 23.0230, lon: 72.5735 }, alt: 45, bat: 92,
    dedupRadiusMeters: 5,
  },
  ws: {
    host: DroneConfig.dataSource.websocket.host,
    port: DroneConfig.dataSource.websocket.port,
    videoPort: DroneConfig.dataSource.websocket.videoPort,
  },
  ui: { videoW: 640, videoH: 400, mapW: 520, mapH: 430, maxLog: 200, boxTTL: 80 },
  footprint: { w: 50, h: 31 },
};

const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ts = () => new Date().toLocaleTimeString("en-GB", { hour12: false });
const gpsToGrid = (lat, lon) => ({
  x: ((lon - CONFIG.area.lonMin) / (CONFIG.area.lonMax - CONFIG.area.lonMin)) * CONFIG.area.cols,
  y: ((CONFIG.area.latMax - lat) / (CONFIG.area.latMax - CONFIG.area.latMin)) * CONFIG.area.rows,
});
const gridToGps = (gx, gy) => ({
  lat: CONFIG.area.latMax - (gy / CONFIG.area.rows) * (CONFIG.area.latMax - CONFIG.area.latMin),
  lon: CONFIG.area.lonMin + (gx / CONFIG.area.cols) * (CONFIG.area.lonMax - CONFIG.area.lonMin),
});
const gpsDistanceM = (lat1, lon1, lat2, lon2) => {
  const dLat = (lat2 - lat1) * 111000;
  const dLon = (lon2 - lon1) * 103000;
  return Math.sqrt(dLat * dLat + dLon * dLon);
};
const M_PER_COL = ((CONFIG.area.lonMax - CONFIG.area.lonMin) * 103000) / CONFIG.area.cols;
const M_PER_ROW = ((CONFIG.area.latMax - CONFIG.area.latMin) * 111000) / CONFIG.area.rows;

/* ══════════════════════════════════════════════════════════
   AUDIO
   ══════════════════════════════════════════════════════════ */
function useChime() {
  const ctxRef = useRef(null);
  return useCallback((freq = 660) => {
    try {
      if (!ctxRef.current) ctxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const ctx = ctxRef.current;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = freq; o.type = 'sine';
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      o.start(); o.stop(ctx.currentTime + 0.4);
    } catch {}
  }, []);
}

/* ══════════════════════════════════════════════════════════
   EXPORT UTILITIES
   ══════════════════════════════════════════════════════════ */
function downloadFile(filename, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}
function toCSV(log) {
  const header = "id,time,type,confidence,meters_north_of_home,meters_east_of_home,grid_x,grid_y\n";
  const homeCol = CONFIG.area.cols / 2, homeRow = CONFIG.area.rows / 2;
  const rows = log.map(d => {
    const nM = Math.round((homeRow - d.grid.y) * M_PER_ROW);
    const eM = Math.round((d.grid.x - homeCol) * M_PER_COL);
    return `${d.id},${d.timeStr},${d.type},${d.confidence},${nM},${eM},${d.grid.x.toFixed(2)},${d.grid.y.toFixed(2)}`;
  }).join('\n');
  return header + rows;
}
function toKML(log, trail) {
  const homeCol = CONFIG.area.cols / 2, homeRow = CONFIG.area.rows / 2;
  const detPins = log.map(d => {
    const nM = Math.round((homeRow - d.grid.y) * M_PER_ROW);
    const eM = Math.round((d.grid.x - homeCol) * M_PER_COL);
    return `
    <Placemark>
      <name>${d.type.toUpperCase()} ${d.confidence}%</name>
      <description>Time: ${d.timeStr}\nID: ${d.id}\nPosition: ${nM >= 0 ? '+' : ''}${nM}m N, ${eM >= 0 ? '+' : ''}${eM}m E of home</description>
      <styleUrl>#${d.type}Style</styleUrl>
      <Point><coordinates>${d.gps.lon},${d.gps.lat},0</coordinates></Point>
    </Placemark>`;
  }).join('');
  const trailPath = trail.length > 1 ? `
    <Placemark>
      <name>Flight Track</name>
      <styleUrl>#trackStyle</styleUrl>
      <LineString>
        <coordinates>${trail.map(p => {
          const g = gridToGps(p.x, p.y); return `${g.lon},${g.lat},0`;
        }).join(' ')}</coordinates>
      </LineString>
    </Placemark>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>Drone Inspection Report</name>
  <description>Positions are estimated relative to the takeoff point (no GPS onboard) and plotted on an arbitrary local coordinate frame — not true survey-grade GPS coordinates.</description>
  <Style id="personStyle"><IconStyle><color>ff80de4a</color><scale>1.1</scale><Icon><href>http://maps.google.com/mapfiles/kml/paddle/grn-circle.png</href></Icon></IconStyle></Style>
  <Style id="crackStyle"><IconStyle><color>ff5571fb</color><scale>1.1</scale><Icon><href>http://maps.google.com/mapfiles/kml/paddle/red-circle.png</href></Icon></IconStyle></Style>
  <Style id="trackStyle"><LineStyle><color>ff20b0ff</color><width>2</width></LineStyle></Style>
  ${trailPath}
  ${detPins}
</Document>
</kml>`;
}

/* ══════════════════════════════════════════════════════════
   INSTRUMENT COMPONENTS
   ══════════════════════════════════════════════════════════ */
const Readout = ({ label, value, unit, tone, wide, T }) => (
  <div className="di-readout" style={{ minWidth: wide ? 118 : 62 }}>
    <div className="di-readout-label">{label}</div>
    <div className="di-readout-value" style={{ color: tone || T.phosphor }}>
      {value}{unit && <span className="di-readout-unit">{unit}</span>}
    </div>
  </div>
);

const BatteryGauge = ({ pct, minutesLeft, T }) => {
  const p = clamp(pct, 0, 100);
  const tone = p > 40 ? T.phosphor : p > 18 ? "#F97316" : T.crack;
  return (
    <div className="di-readout" style={{ minWidth: 96 }}>
      <div className="di-readout-label">Battery</div>
      <div className="di-batt-row">
        <div className="di-batt-cell">
          <div className="di-batt-fill" style={{ width: `${p}%`, background: tone }} />
        </div>
        <span className="di-batt-num" style={{ color: tone }}>{Math.round(p)}</span>
      </div>
      {minutesLeft > 0 && minutesLeft < 999 && (
        <div style={{ fontSize: 8, color: T.textFaint, marginTop: 1, letterSpacing: '.1em' }}>
          ~{minutesLeft.toFixed(0)} MIN LEFT
        </div>
      )}
    </div>
  );
};

const HeadingGauge = ({ deg, T }) => (
  <div className="di-readout" style={{ minWidth: 74 }}>
    <div className="di-readout-label">Heading</div>
    <div className="di-hdg-row">
      <svg width="16" height="16" viewBox="0 0 16 16">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke={T.ruleLit} strokeWidth="1" />
        <g transform={`rotate(${deg} 8 8)`}>
          <path d="M8 1.5 L10 7 L8 5.8 L6 7 Z" fill={T.phosphor} />
        </g>
      </svg>
      <span className="di-readout-value" style={{ color: T.phosphor }}>
        {String(Math.round(deg)).padStart(3, "0")}<span className="di-readout-unit">°</span>
      </span>
    </div>
  </div>
);

const LinkLamp = ({ status, T }) => {
  const on = status === "connected";
  const warm = status === "connecting";
  const tone = on ? T.person : warm ? T.phosphor : T.crack;
  const word = on ? "LINK" : warm ? "ACQ" : "NO LINK";
  return (
    <div className="di-lamp" style={{ borderColor: tone + "44", background: tone + "0F" }}>
      <span className={`di-lamp-dot ${on || warm ? "di-pulse" : ""}`} style={{ background: tone }} />
      <span style={{ color: tone }}>{word}</span>
    </div>
  );
};

const Seg = ({ active, onClick, children, tone, T }) => (
  <button onClick={onClick} className={`di-seg ${active ? "di-seg-on" : ""}`}
    style={active ? { color: tone || T.phosphor, borderColor: (tone || T.phosphor) + "55", background: (tone || T.phosphor) + "14" } : {}}>
    {children}
  </button>
);

const Tally = ({ type, count, T }) => {
  const c = type === "person" ? T.person : T.crack;
  return (
    <div className="di-tally">
      <span className="di-tally-swatch" style={{ background: c }} />
      <span className="di-tally-num" style={{ color: count > 0 ? c : T.textFaint }}>{String(count).padStart(2, "0")}</span>
      <span className="di-tally-label">{CONFIG.models[type].label}</span>
    </div>
  );
};

/* ══════════════════════════════════════════════════════════
   MAIN DASHBOARD
   ══════════════════════════════════════════════════════════ */
export default function Dashboard() {
  const [theme, setTheme] = useState("night");
  const T = THEMES[theme];

  const [mode, setMode] = useState("websocket");
  const [videoSrc, setVideoSrc] = useState("mjpeg");
  const [isActive, setIsActive] = useState(true);
  const [tab, setTab] = useState("monitor");
  const [detectMode, setDetectMode] = useState("person");

  const [confFilter, setConfFilter] = useState(0);
  const [followDrone, setFollowDrone] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const chime = useChime();
  const [heatmap, setHeatmap] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionStart, setSessionStart] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [weather, setWeather] = useState(null);
  const [sessionsList, setSessionsList] = useState([]);

  // Waypoint navigation
  const [waypoints, setWaypoints] = useState([]);
  const [waypointMode, setWaypointMode] = useState(false);

  const [telemetry, setTelemetry] = useState({
    lat: CONFIG.dummy.startPos.lat, lon: CONFIG.dummy.startPos.lon,
    alt: CONFIG.dummy.alt, bat: CONFIG.dummy.bat, heading: 0, speed: 2.1,
    minutes_remaining: 0,
  });
  const [droneGrid, setDroneGrid] = useState(() => gpsToGrid(CONFIG.dummy.startPos.lat, CONFIG.dummy.startPos.lon));
  const [droneTarget, setDroneTarget] = useState(() => gpsToGrid(CONFIG.dummy.startPos.lat, CONFIG.dummy.startPos.lon));
  const [droneHeading, setDroneHeading] = useState(0);
  const [trail, setTrail] = useState([]);
  const [activeBoxes, setActiveBoxes] = useState([]);
  const [gridMarkers, setGridMarkers] = useState([]);
  const [log, setLog] = useState([]);
  const [wsStatus, setWsStatus] = useState("disconnected");
  const [wsUrl, setWsUrl] = useState(`ws://${CONFIG.ws.host}:${CONFIG.ws.port}`);
  const [mjpegUrl, setMjpegUrl] = useState(`http://${CONFIG.ws.host}:${CONFIG.ws.videoPort}/video_feed`);
  const [apiBase] = useState(`http://${CONFIG.ws.host}:${CONFIG.ws.videoPort}`);
  const [injectType, setInjectType] = useState("person");
  const [injectConf, setInjectConf] = useState(88);
  const [injectNorth, setInjectNorth] = useState("10");
  const [injectEast, setInjectEast] = useState("10");

  const mapCanvasRef = useRef(null);
  const wsRef = useRef(null);

  // Refs for canvas draw + stable callbacks
  const droneRef = useRef(droneGrid);
  const markersRef = useRef(gridMarkers);
  const trailRef = useRef(trail);
  const headingRef = useRef(0);
  const selectedRef = useRef(null);
  const followRef = useRef(false);
  const heatmapRef = useRef(false);
  const confFilterRef = useRef(0);
  const soundRef = useRef(true);          // ← FIX 1: mute via ref
  const waypointsRef = useRef([]);         // ← FIX 7: waypoint draw

  useEffect(() => { droneRef.current = droneGrid; }, [droneGrid]);
  useEffect(() => { markersRef.current = gridMarkers; }, [gridMarkers]);
  useEffect(() => { trailRef.current = trail; }, [trail]);
  useEffect(() => { headingRef.current = telemetry.heading || droneHeading || 0; }, [telemetry.heading, droneHeading]);
  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);
  useEffect(() => { followRef.current = followDrone; }, [followDrone]);
  useEffect(() => { heatmapRef.current = heatmap; }, [heatmap]);
  useEffect(() => { confFilterRef.current = confFilter; }, [confFilter]);
  useEffect(() => { soundRef.current = soundOn; }, [soundOn]);
  useEffect(() => { waypointsRef.current = waypoints; }, [waypoints]);

  const { cols, rows } = CONFIG.area;

  // ── Inject detection (single-input path for all modes) ──
  const injectDetection = useCallback((det) => {
    const grid = det.grid || gpsToGrid(det.gps.lat, det.gps.lon);
    const full = {
      id: det.id || uid(),
      type: det.type,
      confidence: det.confidence,
      bbox: det.bbox,
      gps: det.gps,
      grid,
      timeStr: det.timeStr || ts(),
      timestamp: det.timestamp || Date.now(),
      snapshot: det.snapshot,
      arrivedAt: performance.now(),
    };
    setActiveBoxes(prev => [...prev, { ...full, ttl: CONFIG.ui.boxTTL }]);
    setGridMarkers(prev => [...prev.slice(-(CONFIG.ui.maxLog - 1)), full]);
    setLog(prev => [full, ...prev].slice(0, CONFIG.ui.maxLog));
    // ← FIX 1: read live mute state from ref
    if (soundRef.current) chime(det.type === "person" ? 660 : 440);
  }, [chime]);

  const sendModeChange = useCallback((newMode) => {
    setDetectMode(newMode);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ msg: "set_mode", mode: newMode }));
    }
  }, []);

  const sendReturnHome = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ msg: "command", payload: { action: "return_home" } }));
    }
  }, []);

  const toggleSession = useCallback(() => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      alert("No connection to drone."); return;
    }
    if (sessionActive) {
      wsRef.current.send(JSON.stringify({ msg: "session_stop" }));
    } else {
      wsRef.current.send(JSON.stringify({ msg: "session_start" }));
      setSessionStart(Date.now());
    }
  }, [sessionActive]);

  // ── Session list refresh + download ──
  const refreshSessions = useCallback(async () => {
    try {
      const r = await fetch(`${apiBase}/session/list`);
      const d = await r.json();
      setSessionsList(d.sessions || []);
    } catch {}
  }, [apiBase]);

  useEffect(() => {
    if (wsStatus === "connected") refreshSessions();
  }, [wsStatus, sessionActive, refreshSessions]);

  const downloadSession = (sid) => {
    window.open(`${apiBase}/session/${sid}`, '_blank');
  };

  // ── Waypoint push ──
  const sendWaypoints = useCallback(async () => {
    try {
      await fetch(`${apiBase}/waypoints/set`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ waypoints }),
      });
    } catch { alert('Failed to send waypoints'); }
  }, [waypoints, apiBase]);

  // ── WebSocket ──
  useEffect(() => {
    if (mode !== "websocket") {
      if (wsRef.current) { wsRef.current.close(); wsRef.current = null; }
      setWsStatus("disconnected"); return;
    }
    let retries = 0;
    const connect = () => {
      setWsStatus("connecting");
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      ws.onopen = () => { setWsStatus("connected"); retries = 0; };
      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.msg === "detection") {
            injectDetection({
              id: data.id, type: data.type, confidence: data.confidence,
              bbox: data.bbox ? { x: data.bbox[0], y: data.bbox[1], w: data.bbox[2], h: data.bbox[3] } : undefined,
              gps: data.gps, timeStr: ts(), timestamp: data.timestamp,
              snapshot: data.snapshot,
            });
          } else if (data.msg === "telemetry") {
            const g = gpsToGrid(data.position.lat, data.position.lon);
            setTelemetry({
              lat: data.position.lat, lon: data.position.lon,
              alt: data.altitude, bat: data.battery, heading: data.heading,
              speed: data.speed, minutes_remaining: data.minutes_remaining || 0,
            });
            setSessionActive(!!data.session_active);
            setDroneGrid(g);
            setTrail(prev => [...prev.slice(-(CONFIG.dummy.trailLen - 1)), g]);
          } else if (data.msg === "mode_changed") {
            setDetectMode(data.mode);
          } else if (data.msg === "session_started") {
            setSessionActive(true); setSessionStart(Date.now());
          } else if (data.msg === "session_stopped") {
            setSessionActive(false);
          }
        } catch {}
      };
      ws.onclose = () => {
        setWsStatus("disconnected");
        if (retries < 10) { retries++; setTimeout(connect, 3000); }
      };
      ws.onerror = () => ws.close();
    };
    connect();
    return () => { if (wsRef.current) wsRef.current.close(); };
  }, [mode, wsUrl, injectDetection]);

  // ── Weather (fetches from Pi) ──
  useEffect(() => {
    if (wsStatus !== "connected") return;
    const fetchWx = async () => {
      try {
        const r = await fetch(`${apiBase}/weather`);
        setWeather(await r.json());
      } catch {}
    };
    fetchWx();
    const iv = setInterval(fetchWx, 60000);
    return () => clearInterval(iv);
  }, [wsStatus, apiBase]);

  // ── FIX 4: Curvy dummy drone movement (smooth noise-driven wander) ──
  const dummyPhaseRef = useRef({ p1: Math.random() * 100, p2: Math.random() * 100 });

  useEffect(() => {
    if (!isActive || mode !== "dummy") return;
    const iv = setInterval(() => {
      setDroneGrid(prev => {
        const ph = dummyPhaseRef.current;
        ph.p1 += 0.015; ph.p2 += 0.008;

        // Smooth curvy motion using summed sines
        const angleNoise =
          Math.sin(ph.p1) * 0.5 +
          Math.sin(ph.p1 * 2.3 + 1.7) * 0.3 +
          Math.sin(ph.p1 * 5.1 + 3.2) * 0.2;
        const speedNoise = 0.05 + Math.abs(Math.sin(ph.p2)) * 0.06;

        // Home-bias when too far from center
        const cx = cols / 2, cy = rows / 2;
        const dx = prev.x - cx, dy = prev.y - cy;
        const distFromCenter = Math.sqrt(dx * dx + dy * dy);
        const maxRange = Math.min(cols, rows) * 0.42;

        // Base heading from noise, biased home if far
        let hdg = angleNoise * Math.PI * 2;
        if (distFromCenter > maxRange) {
          const homeAngle = Math.atan2(-dy, -dx);
          const bias = Math.min(1, (distFromCenter - maxRange) / 3);
          hdg = homeAngle * bias + hdg * (1 - bias);
        }

        const nx = clamp(prev.x + Math.cos(hdg) * speedNoise, 0.5, cols - 0.5);
        const ny = clamp(prev.y + Math.sin(hdg) * speedNoise, 0.5, rows - 0.5);

        // Update heading for map compass — degrees, 0=N clockwise
        const dxMove = nx - prev.x, dyMove = ny - prev.y;
        if (Math.abs(dxMove) + Math.abs(dyMove) > 0.001) {
          const degrees = (Math.atan2(dxMove, -dyMove) * 180 / Math.PI + 360) % 360;
          setDroneHeading(degrees);
          setTelemetry(t => ({ ...t, heading: degrees, speed: speedNoise * 60 }));
        }

        const gps = gridToGps(nx, ny);
        setTelemetry(t => ({ ...t, lat: gps.lat, lon: gps.lon }));
        setTrail(tr => [...tr.slice(-(CONFIG.dummy.trailLen - 1)), { x: nx, y: ny }]);
        return { x: nx, y: ny };
      });
    }, 50);
    return () => clearInterval(iv);
  }, [isActive, mode, cols, rows]);

  // ── FIX 2 + 8: Dummy detections at drone position + dedup ──
  useEffect(() => {
    if (!isActive || mode !== "dummy") return;
    const iv = setInterval(() => {
      if (Math.random() > CONFIG.dummy.probability) return;
      let type;
      if (detectMode === "person") type = "person";
      else if (detectMode === "crack") type = "crack";
      else type = Math.random() < 0.5 ? "person" : "crack";

      const [lo, hi] = CONFIG.dummy.confRange;
      const conf = parseFloat((lo + Math.random() * (hi - lo)).toFixed(1));

      // Detection = drone position + small pixel-space offset (mimics pi geo.py)
      const offsetX = (Math.random() - 0.5) * 1.2;
      const offsetY = (Math.random() - 0.5) * 0.8;
      const gx = clamp(droneGrid.x + offsetX, 0.5, cols - 0.5);
      const gy = clamp(droneGrid.y + offsetY, 0.5, rows - 0.5);
      const gps = gridToGps(gx, gy);

      // Dedup: same-type within radius = skip
      const dupe = gridMarkers.some(m => {
        if (m.type !== type) return false;
        return gpsDistanceM(m.gps.lat, m.gps.lon, gps.lat, gps.lon) < CONFIG.dummy.dedupRadiusMeters;
      });
      if (dupe) return;

      injectDetection({ type, confidence: conf, gps, grid: { x: gx, y: gy } });
    }, CONFIG.dummy.interval);
    return () => clearInterval(iv);
  }, [isActive, mode, droneGrid, cols, rows, injectDetection, detectMode, gridMarkers]);

  // ── Active box TTL ──
  useEffect(() => {
    if (!isActive) return;
    const iv = setInterval(() => {
      setActiveBoxes(prev => prev.map(b => ({ ...b, ttl: b.ttl - 1 })).filter(b => b.ttl > 0));
    }, 40);
    return () => clearInterval(iv);
  }, [isActive]);

  const filteredLog = useMemo(() => log.filter(d => d.confidence >= confFilter), [log, confFilter]);
  const filteredMarkers = useMemo(() => gridMarkers.filter(d => d.confidence >= confFilter), [gridMarkers, confFilter]);
  const pCount = filteredMarkers.filter(m => m.type === "person").length;
  const cCount = filteredMarkers.filter(m => m.type === "crack").length;

  /* ══════════════════════════════════════════════════════
     CHART SCOPE — FIX 3: infinite grid in follow mode
     ══════════════════════════════════════════════════════ */
  useEffect(() => {
    const c = mapCanvasRef.current; if (!c) return;
    const ctx = c.getContext("2d");
    const W = c.width, H = c.height;
    const cw = W / cols, ch = H / rows;
    let running = true;

    const paint = () => {
      if (!running) return;
      const now = performance.now();
      const drone = droneRef.current;
      const markers = markersRef.current.filter(m => m.confidence >= confFilterRef.current);
      const track = trailRef.current;
      const hdg = headingRef.current;
      const follow = followRef.current;
      const selected = selectedRef.current;
      const wps = waypointsRef.current;

      let ox = 0, oy = 0;
      if (follow) {
        ox = W / 2 - drone.x * cw;
        oy = H / 2 - drone.y * ch;
      }

      ctx.fillStyle = T.inkDeep;
      ctx.fillRect(0, 0, W, H);

      // ── FIX 3: Grid extends across whole visible area in follow mode ──
      const gridPad = 40;
      const iStart = follow ? Math.floor(-ox / cw) - gridPad : 0;
      const iEnd = follow ? Math.ceil((W - ox) / cw) + gridPad : cols;
      const jStart = follow ? Math.floor(-oy / ch) - gridPad : 0;
      const jEnd = follow ? Math.ceil((H - oy) / ch) + gridPad : rows;

      for (let i = iStart; i <= iEnd; i++) {
        ctx.strokeStyle = i % 4 === 0 ? T.phosphor + "38" : T.phosphor + "14";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(i * cw + ox, 0); ctx.lineTo(i * cw + ox, H); ctx.stroke();
      }
      for (let j = jStart; j <= jEnd; j++) {
        ctx.strokeStyle = j % 3 === 0 ? T.phosphor + "38" : T.phosphor + "14";
        ctx.beginPath(); ctx.moveTo(0, j * ch + oy); ctx.lineTo(W, j * ch + oy); ctx.stroke();
      }

      // Axis labels — distance from home, in metres (no GPS shown)
      if (!follow) {
        ctx.fillStyle = T.phosphor + "6c";
        ctx.font = "500 8px 'JetBrains Mono', monospace";
        const homeCol = cols / 2, homeRow = rows / 2;
        for (let i = 0; i <= cols; i += 4) {
          const eastM = Math.round((i - homeCol) * M_PER_COL);
          ctx.fillText(`${eastM >= 0 ? '+' : ''}${eastM}m`, i * cw + 3, H - 4);
        }
        for (let j = 0; j <= rows; j += 3) {
          const northM = Math.round((homeRow - j) * M_PER_ROW);
          ctx.fillText(`${northM >= 0 ? '+' : ''}${northM}m`, 3, j * ch + 10);
        }
      }

      const dx = drone.x * cw + ox, dy = drone.y * ch + oy;

      // Heatmap
      if (heatmapRef.current && markers.length > 0) {
        markers.forEach(m => {
          const mx = m.grid.x * cw + ox, my = m.grid.y * ch + oy;
          const col = m.type === "person" ? T.person : T.crack;
          const grad = ctx.createRadialGradient(mx, my, 0, mx, my, 35);
          grad.addColorStop(0, col + "44");
          grad.addColorStop(1, "transparent");
          ctx.fillStyle = grad;
          ctx.fillRect(mx - 35, my - 35, 70, 70);
        });
      }

      // Range rings
      [100, 250].forEach(r => {
        const rx = (r / M_PER_COL) * cw;
        const ry = (r / M_PER_ROW) * ch;
        ctx.strokeStyle = T.phosphor + "22"; ctx.lineWidth = 1;
        ctx.setLineDash([2, 5]);
        ctx.beginPath(); ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = T.phosphor + "4c"; ctx.font = "500 7px 'JetBrains Mono', monospace";
        ctx.fillText(`${r}m`, dx + rx - 20, dy - 3);
      });

      // Flight track
      if (track.length > 1) {
        ctx.beginPath();
        ctx.moveTo(track[0].x * cw + ox, track[0].y * ch + oy);
        for (let i = 1; i < track.length; i++) ctx.lineTo(track[i].x * cw + ox, track[i].y * ch + oy);
        ctx.strokeStyle = T.phosphor + "4c"; ctx.lineWidth = 1.25; ctx.stroke();
        for (let i = 0; i < track.length; i += 20) {
          const p = track[i];
          ctx.fillStyle = T.phosphor + "80";
          ctx.fillRect(p.x * cw + ox - 1, p.y * ch + oy - 1, 2, 2);
        }
      }

      // Waypoints (FIX 7)
      if (wps.length > 0) {
        wps.forEach((wp, idx) => {
          const g = gpsToGrid(wp.lat, wp.lon);
          const wx = g.x * cw + ox, wy = g.y * ch + oy;
          ctx.strokeStyle = T.chart; ctx.fillStyle = T.chart;
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(wx, wy, 6, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(wx, wy, 2, 0, Math.PI * 2); ctx.fill();
          ctx.font = "700 9px 'JetBrains Mono', monospace";
          ctx.fillText(`WP${idx + 1}`, wx + 9, wy + 3);
          if (idx > 0) {
            const prev = gpsToGrid(wps[idx - 1].lat, wps[idx - 1].lon);
            ctx.strokeStyle = T.chart + "66";
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(prev.x * cw + ox, prev.y * ch + oy);
            ctx.lineTo(wx, wy);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        });
      }

      // Contacts
      if (!heatmapRef.current) {
        markers.forEach((m, i) => {
          const mx = m.grid.x * cw + ox, my = m.grid.y * ch + oy;
          const col = m.type === "person" ? T.person : T.crack;
          const age = markers.length - i;
          const hold = Math.max(0.28, 1 - age * 0.011);
          const isSel = selected === m.id;

          if (m.arrivedAt && now - m.arrivedAt < 1100) {
            const since = now - m.arrivedAt;
            const k = since / 1100;
            ctx.strokeStyle = col; ctx.globalAlpha = (1 - k) * 0.85;
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(mx, my, 4 + k * 22, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
          }

          ctx.globalAlpha = hold;
          ctx.strokeStyle = col; ctx.lineWidth = isSel ? 2.5 : 1.25;
          ctx.beginPath(); ctx.arc(mx, my, isSel ? 8 : 5.5, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(mx, my, 1.8, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;

          if (isSel) {
            ctx.strokeStyle = col; ctx.setLineDash([2, 3]);
            ctx.beginPath(); ctx.arc(mx, my, 14, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
          }
        });
      }

      // Camera footprint
      const fpW = (CONFIG.footprint.w / M_PER_COL) * cw;
      const fpH = (CONFIG.footprint.h / M_PER_ROW) * ch;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate((hdg * Math.PI) / 180);
      ctx.fillStyle = T.phosphor + "18";
      ctx.fillRect(-fpW / 2, -fpH / 2, fpW, fpH);
      ctx.strokeStyle = T.phosphor + "8c"; ctx.lineWidth = 1;
      ctx.strokeRect(-fpW / 2, -fpH / 2, fpW, fpH);
      ctx.beginPath(); ctx.moveTo(0, -fpH / 2); ctx.lineTo(0, -fpH / 2 - 7); ctx.stroke();
      ctx.restore();

      // Aircraft
      ctx.save(); ctx.translate(dx, dy); ctx.rotate((hdg * Math.PI) / 180);
      ctx.fillStyle = T.phosphor;
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3.2); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
      ctx.restore();

      // Position readout — metres from home, not GPS
      const homeColR = cols / 2, homeRowR = rows / 2;
      const northMR = Math.round((homeRowR - drone.y) * M_PER_ROW);
      const eastMR = Math.round((drone.x - homeColR) * M_PER_COL);
      ctx.fillStyle = T.phosphor;
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.fillText(`${northMR >= 0 ? '+' : ''}${northMR}m N  ${eastMR >= 0 ? '+' : ''}${eastMR}m E  ·  from home`, 6, 13);

      requestAnimationFrame(paint);
    };
    const id = requestAnimationFrame(paint);
    return () => { running = false; cancelAnimationFrame(id); };
  }, [cols, rows, T]);

  // ── Map click: waypoint drop OR contact select ──
  const handleMapClick = useCallback((e) => {
    const canvas = mapCanvasRef.current; if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;
    const cw = canvas.width / cols, ch = canvas.height / rows;
    let ox = 0, oy = 0;
    if (followDrone) {
      ox = canvas.width / 2 - droneGrid.x * cw;
      oy = canvas.height / 2 - droneGrid.y * ch;
    }
    const worldX = (clickX - ox) / cw;
    const worldY = (clickY - oy) / ch;

    if (waypointMode) {
      const gps = gridToGps(worldX, worldY);
      setWaypoints(w => [...w, gps]);
      return;
    }

    let closest = null, minDist = 15;
    gridMarkers.forEach(m => {
      if (m.confidence < confFilter) return;
      const mx = m.grid.x * cw + ox, my = m.grid.y * ch + oy;
      const d = Math.sqrt((clickX - mx) ** 2 + (clickY - my) ** 2);
      if (d < minDist) { minDist = d; closest = m; }
    });
    setSelectedId(closest?.id || null);
    if (closest) {
      const row = document.getElementById(`log-${closest.id}`);
      row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [cols, rows, gridMarkers, followDrone, droneGrid, confFilter, waypointMode]);

  // Report
  const generateReport = useCallback(() => {
    const win = window.open('', '_blank');
    const rows = filteredLog.map(d => `
      <tr>
        <td>${d.timeStr}</td>
        <td style="color:${d.type === 'person' ? T.person : T.crack}"><b>${d.type.toUpperCase()}</b></td>
        <td>${d.confidence}%</td>
        <td>${(() => {
          const homeCol = cols / 2, homeRow = rows / 2;
          const nM = Math.round((homeRow - d.grid.y) * M_PER_ROW);
          const eM = Math.round((d.grid.x - homeCol) * M_PER_COL);
          return `${nM >= 0 ? '+' : ''}${nM}m N, ${eM >= 0 ? '+' : ''}${eM}m E`;
        })()}</td>
        <td>${d.snapshot ? `<img src="${apiBase}/snapshot/${d.snapshot}" style="width:80px;height:50px;object-fit:cover"/>` : ''}</td>
      </tr>`).join('');
    win.document.write(`
      <html><head><title>Inspection Report</title>
      <style>
        body{font-family:Arial,sans-serif;padding:30px;color:#222}
        h1{border-bottom:2px solid #333;padding-bottom:10px}
        .stats{display:flex;gap:30px;margin:20px 0;padding:15px;background:#f5f5f0;border-left:4px solid ${T.phosphor}}
        .stat-v{font-size:26px;font-weight:700;color:${T.phosphor}}.stat-l{font-size:11px;text-transform:uppercase;color:#777}
        table{width:100%;border-collapse:collapse;margin-top:20px;font-size:12px}
        th,td{padding:8px;border-bottom:1px solid #ddd;text-align:left}
        th{background:#f5f5f0;text-transform:uppercase;font-size:10px;letter-spacing:.1em}
        @media print { body { padding: 15px } }
      </style></head><body>
        <h1>Drone Inspection Report</h1>
        <p><b>Site:</b> ${CONFIG.area.name}<br><b>Aircraft:</b> ${CONFIG.drone.name} (${CONFIG.drone.id})<br><b>Generated:</b> ${new Date().toLocaleString()}</p>
        <div class="stats">
          <div><div class="stat-v">${filteredLog.length}</div><div class="stat-l">Total contacts</div></div>
          <div><div class="stat-v">${pCount}</div><div class="stat-l">Persons</div></div>
          <div><div class="stat-v">${cCount}</div><div class="stat-l">Cracks</div></div>
        </div>
        <table><thead><tr><th>Time</th><th>Type</th><th>Conf</th><th>Position</th><th>Snapshot</th></tr></thead>
        <tbody>${rows}</tbody></table>
        <script>setTimeout(()=>window.print(),500)</script>
      </body></html>`);
  }, [filteredLog, T, pCount, cCount, apiBase]);

  const modeTone = detectMode === "person" ? T.person : detectMode === "crack" ? T.crack : T.chart;
  const selectedContact = log.find(d => d.id === selectedId);
  const sessionElapsed = sessionStart ? Math.round((Date.now() - sessionStart) / 1000) : 0;

  return (
    <div className="di-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');
        .di-root { min-height:100vh; background: radial-gradient(120% 80% at 50% -10%, ${T.panelLit} 0%, transparent 60%), ${T.ink}; color:${T.text}; font-family:'JetBrains Mono',monospace; font-size:12px; -webkit-font-smoothing:antialiased; }
        .di-root *,*::before,*::after{box-sizing:border-box}
        .di-root button{font-family:inherit;cursor:pointer}
        .di-root button:focus-visible,.di-root input:focus-visible{outline:2px solid ${T.phosphor};outline-offset:2px}
        .di-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:10px 18px;border-bottom:1px solid ${T.rule};background:linear-gradient(180deg,${T.panelLit},${T.panel})}
        .di-brand{display:flex;align-items:baseline;gap:12px}
        .di-brand-mark{font-family:'Saira Condensed',sans-serif;font-weight:700;font-size:19px;letter-spacing:.14em;text-transform:uppercase;color:${T.text}}
        .di-brand-sub{font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:${T.textDim}}
        .di-instruments{display:flex;align-items:stretch;gap:0;flex-wrap:wrap}
        .di-readout{padding:0 13px;border-left:1px solid ${T.rule}}
        .di-readout:first-child{border-left:none}
        .di-readout-label{font-size:8.5px;letter-spacing:.2em;text-transform:uppercase;color:${T.textFaint};margin-bottom:2px}
        .di-readout-value{font-family:'Saira Condensed',sans-serif;font-weight:600;font-size:19px;line-height:1;font-variant-numeric:tabular-nums}
        .di-readout-unit{font-size:10px;margin-left:2px;opacity:.65}
        .di-hdg-row{display:flex;align-items:center;gap:5px}
        .di-batt-row{display:flex;align-items:center;gap:6px}
        .di-batt-cell{width:30px;height:11px;border:1px solid ${T.ruleLit};border-radius:1px;padding:1.5px;position:relative}
        .di-batt-cell::after{content:'';position:absolute;right:-3px;top:3px;width:2px;height:3px;background:${T.ruleLit}}
        .di-batt-fill{height:100%;transition:width .4s ease}
        .di-batt-num{font-family:'Saira Condensed',sans-serif;font-weight:600;font-size:17px;line-height:1;font-variant-numeric:tabular-nums}
        .di-lamp{display:flex;align-items:center;gap:6px;padding:5px 10px;margin-left:12px;border:1px solid;border-radius:2px;font-size:10px;letter-spacing:.14em;font-weight:600;align-self:center}
        .di-lamp-dot{width:6px;height:6px;border-radius:50%}
        .di-pulse{animation:diPulse 1.7s ease-in-out infinite}
        @keyframes diPulse{0%,100%{opacity:1}50%{opacity:.3}}
        .di-bar{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:8px 18px;border-bottom:1px solid ${T.rule};background:${T.inkDeep}}
        .di-group{display:flex;align-items:center;gap:4px}
        .di-group-label{font-size:8.5px;letter-spacing:.2em;text-transform:uppercase;color:${T.textFaint};margin-right:6px}
        .di-seg{padding:5px 12px;background:transparent;color:${T.textDim};border:1px solid ${T.rule};border-radius:2px;font-size:10px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;transition:all .15s}
        .di-seg:hover{color:${T.text};border-color:${T.ruleLit}}
        .di-seg-on{font-weight:700}
        .di-tally{display:flex;align-items:center;gap:5px;padding:0 9px}
        .di-tally-swatch{width:7px;height:7px;border-radius:50%}
        .di-tally-num{font-family:'Saira Condensed',sans-serif;font-weight:700;font-size:17px;line-height:1;font-variant-numeric:tabular-nums}
        .di-tally-label{font-size:8.5px;letter-spacing:.16em;color:${T.textFaint};text-transform:uppercase}
        .di-cols{display:flex;flex-wrap:wrap}
        .di-col-feed{flex:1 1 560px;border-right:1px solid ${T.rule};min-width:0}
        .di-col-chart{flex:1 1 380px;min-width:0}
        .di-panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 14px;border-bottom:1px solid ${T.rule}}
        .di-panel-title{font-family:'Saira Condensed',sans-serif;font-size:12px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:${T.textDim}}
        .di-panel-meta{font-size:9.5px;letter-spacing:.1em;color:${T.textFaint}}
        .di-mode-flag{font-size:9px;font-weight:700;letter-spacing:.14em;padding:2px 7px;border-radius:2px;border:1px solid}
        .di-stage{padding:12px;display:flex;justify-content:center;background:${T.inkDeep}}
        .di-bezel{position:relative;padding:5px;background:linear-gradient(180deg,${T.panelLit},${T.panel});border:1px solid ${T.rule};border-radius:3px;box-shadow:inset 0 1px 0 ${T.phosphor}0f,0 8px 24px -12px #000;max-width:100%}
        .di-bezel::before,.di-bezel::after{content:'';position:absolute;width:9px;height:9px;border-color:${T.phosphorDim};border-style:solid}
        .di-bezel::before{top:3px;left:3px;border-width:1px 0 0 1px}
        .di-bezel::after{bottom:3px;right:3px;border-width:0 1px 1px 0}
        .di-screen{display:block;background:#000;border-radius:1px;cursor:pointer}
        .di-legend{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:0 14px 12px;font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:${T.textFaint}}
        .di-legend span.k{display:inline-flex;align-items:center;gap:6px}
        .di-legend i{width:9px;height:9px;border-radius:50%;border:1.25px solid currentColor;display:inline-block}
        .di-contacts{border-top:1px solid ${T.rule}}
        .di-table-wrap{max-height:200px;overflow:auto}
        .di-table{width:100%;border-collapse:collapse;font-size:11px}
        .di-table th{position:sticky;top:0;z-index:1;text-align:left;font-weight:500;font-size:8.5px;letter-spacing:.2em;text-transform:uppercase;color:${T.textFaint};padding:7px 14px;background:${T.inkDeep};border-bottom:1px solid ${T.rule}}
        .di-table td{padding:6px 14px;border-bottom:1px solid ${T.rule}80;color:${T.textDim};font-variant-numeric:tabular-nums}
        .di-row{animation:diSlide .25s ease-out;cursor:pointer}
        @keyframes diSlide{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}
        .di-row:hover td,.di-row.sel td{background:${T.phosphor}0f;color:${T.text}}
        .di-row.sel td{background:${T.phosphor}22}
        .di-type{display:inline-block;padding:1px 7px;border-radius:2px;font-size:9px;font-weight:700;letter-spacing:.12em}
        .di-thumb{width:44px;height:28px;object-fit:cover;border-radius:2px;background:${T.inkDeep};display:block}
        .di-empty{padding:34px 14px;text-align:center;color:${T.textFaint};font-size:11px}
        .di-sheet{padding:22px 18px;max-width:780px;margin:0 auto;display:grid;gap:16px}
        .di-card{border:1px solid ${T.rule};border-radius:3px;background:linear-gradient(180deg,${T.panelLit},${T.panel});padding:16px 18px}
        .di-card-title{font-family:'Saira Condensed',sans-serif;font-size:12px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:${T.textDim};padding-bottom:10px;margin-bottom:14px;border-bottom:1px solid ${T.rule}}
        .di-spec-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:14px}
        .di-spec-k{font-size:8.5px;letter-spacing:.2em;text-transform:uppercase;color:${T.textFaint}}
        .di-spec-v{font-family:'Saira Condensed',sans-serif;font-size:15px;font-weight:500;color:${T.text};margin-top:2px}
        .di-field{display:flex;align-items:center;gap:12px;margin-bottom:10px}
        .di-field label{width:92px;flex-shrink:0;font-size:9px;letter-spacing:.18em;text-transform:uppercase;color:${T.textFaint}}
        .di-input{flex:1;min-width:0;padding:7px 10px;background:${T.inkDeep};border:1px solid ${T.rule};border-radius:2px;color:${T.text};font-family:'JetBrains Mono',monospace;font-size:11px}
        .di-input:focus{border-color:${T.phosphorDim};outline:none}
        .di-hint{font-size:11px;color:${T.textDim};line-height:1.55;margin-bottom:16px}
        .di-submit{width:100%;margin-top:6px;padding:10px;background:${T.phosphor};color:${T.inkDeep};border:none;border-radius:2px;font-family:'Saira Condensed',sans-serif;font-size:14px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;transition:filter .15s}
        .di-submit:hover{filter:brightness(1.12)}
        .di-preset-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px}
        .di-preset{padding:9px 11px;text-align:left;background:${T.inkDeep};color:${T.textDim};border:1px solid ${T.rule};border-radius:2px;font-size:10.5px;transition:all .15s}
        .di-preset:hover{color:${T.text};border-color:${T.phosphorDim}}
        .di-range{flex:1;accent-color:${T.phosphor}}
        .di-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:8px 18px;border-top:1px solid ${T.rule};font-size:9px;letter-spacing:.16em;text-transform:uppercase;color:${T.textFaint}}
        .di-icobtn{background:transparent;border:1px solid ${T.rule};border-radius:2px;padding:4px 8px;color:${T.textDim};font-size:10px;letter-spacing:.1em;transition:all .15s}
        .di-icobtn:hover{color:${T.text};border-color:${T.ruleLit}}
        .di-icobtn.on{color:${T.phosphor};border-color:${T.phosphorDim};background:${T.phosphor}12}
        .di-modal{position:fixed;top:0;left:0;right:0;bottom:0;background:${T.inkDeep}dd;display:flex;align-items:center;justify-content:center;z-index:100;padding:20px}
        .di-modal-body{max-width:640px;width:100%;background:${T.panel};border:1px solid ${T.rule};border-radius:3px;padding:20px;max-height:90vh;overflow:auto}
        .di-badge-rec{display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border:1px solid ${T.crack}55;background:${T.crack}18;color:${T.crack};font-size:9px;letter-spacing:.15em;font-weight:700;border-radius:2px}
        .di-rec-dot{width:6px;height:6px;background:${T.crack};border-radius:50%;animation:diPulse 1.2s infinite}
        .di-wx{display:flex;align-items:center;gap:6px;padding:3px 10px;border-left:1px solid ${T.rule};font-size:10px;color:${T.textDim}}
        .di-wx b{color:${T.phosphor};font-family:'Saira Condensed',sans-serif;font-size:14px}
        @media (prefers-reduced-motion:reduce){.di-root *,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
        @media (max-width:720px){
          .di-readout{padding:0 9px}.di-readout-value{font-size:16px}
          .di-col-feed{border-right:none;border-bottom:1px solid ${T.rule}}
          .di-brand-sub{display:none}.di-instruments{gap:0}
        }
      `}</style>

      {/* HEADER */}
      <header className="di-head">
        <div className="di-brand">
          <span className="di-brand-mark">Drone Inspect</span>
          <span className="di-brand-sub">{CONFIG.drone.id} · {CONFIG.area.name}</span>
        </div>
        <div className="di-instruments">
          <Readout T={T} label="Altitude" value={Math.round(telemetry.alt)} unit="m" />
          <Readout T={T} label="Speed" value={(telemetry.speed ?? 0).toFixed(1)} unit="m/s" />
          <HeadingGauge T={T} deg={telemetry.heading || 0} />
          <BatteryGauge T={T} pct={telemetry.bat} minutesLeft={telemetry.minutes_remaining} />
          <Readout T={T} wide label="From home" value={(() => {
            const homeCol = cols / 2, homeRow = rows / 2;
            const northM = Math.round((homeRow - droneGrid.y) * M_PER_ROW);
            const eastM = Math.round((droneGrid.x - homeCol) * M_PER_COL);
            return `${northM >= 0 ? '+' : ''}${northM}m N  ${eastM >= 0 ? '+' : ''}${eastM}m E`;
          })()} tone={T.text} />
          {weather && (
            <div className="di-wx" title={`${weather.conditions} · Wind from ${weather.wind_direction}°`}>
              <span>WIND</span><b>{weather.wind_speed}<span style={{fontSize:8}}>m/s</span></b>
              <span>TEMP</span><b>{weather.temperature}<span style={{fontSize:8}}>°C</span></b>
              {!weather.safe_to_fly && <span style={{color:T.crack, fontSize:9}}>⚠ WINDY</span>}
            </div>
          )}
          <LinkLamp T={T} status={mode === "dummy" ? "connected" : wsStatus} />
        </div>
      </header>

      {/* COMMAND BAR */}
      <div className="di-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
          <div className="di-group">
            {[["monitor", "Monitor"], ["config", "Config"], ["inject", "Inject"]].map(([k, l]) => (
              <Seg T={T} key={k} active={tab === k} onClick={() => setTab(k)}>{l}</Seg>
            ))}
          </div>
          <div className="di-group">
            <span className="di-group-label">Looking for</span>
            {[["person", "Person", T.person], ["crack", "Crack", T.crack], ["all", "Both", T.chart]].map(([k, l, tone]) => (
              <Seg T={T} key={k} active={detectMode === k} onClick={() => sendModeChange(k)} tone={tone}>{l}</Seg>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {sessionActive && (
            <span className="di-badge-rec">
              <span className="di-rec-dot"></span>REC {Math.floor(sessionElapsed/60)}:{String(sessionElapsed%60).padStart(2,'0')}
            </span>
          )}
          <Tally T={T} type="person" count={pCount} />
          <Tally T={T} type="crack" count={cCount} />
          <Seg T={T} active={isActive} onClick={() => setIsActive(a => !a)} tone={isActive ? T.person : undefined}>
            {isActive ? "Recording" : "Paused"}
          </Seg>
          <Seg T={T} active={false} onClick={() => { setGridMarkers([]); setLog([]); setTrail([]); setSelectedId(null); }}>Clear</Seg>
        </div>
      </div>

      {/* MONITOR TAB */}
      {tab === "monitor" && (
        <>
          <div style={{ padding: '6px 18px', borderBottom: `1px solid ${T.rule}`, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', background: T.ink }}>
            <button className={`di-icobtn ${soundOn ? 'on' : ''}`} onClick={() => setSoundOn(s => !s)}>
              {soundOn ? '🔊 SOUND' : '🔇 MUTE'}
            </button>
            <button className={`di-icobtn ${followDrone ? 'on' : ''}`} onClick={() => setFollowDrone(f => !f)}>
              📍 FOLLOW
            </button>
            <button className={`di-icobtn ${heatmap ? 'on' : ''}`} onClick={() => setHeatmap(h => !h)}>
              🔥 HEATMAP
            </button>
            <button className={`di-icobtn ${theme === 'day' ? 'on' : ''}`} onClick={() => setTheme(t => t === 'night' ? 'day' : 'night')}>
              {theme === 'night' ? '☀ DAY' : '🌙 NIGHT'}
            </button>
            <div style={{ width: 1, height: 18, background: T.rule }} />
            <button className={`di-icobtn ${waypointMode ? 'on' : ''}`} onClick={() => setWaypointMode(w => !w)}>
              📌 WAYPOINT
            </button>
            {waypoints.length > 0 && (
              <>
                <span style={{ fontSize: 10, color: T.chart, letterSpacing: '.1em' }}>{waypoints.length} WP</span>
                <button className="di-icobtn" onClick={sendWaypoints}>↗ SEND</button>
                <button className="di-icobtn" onClick={() => setWaypoints([])}>✕ CLEAR</button>
              </>
            )}
            <div style={{ width: 1, height: 18, background: T.rule }} />
            <button className={`di-icobtn ${sessionActive ? 'on' : ''}`} onClick={toggleSession}>
              {sessionActive ? '⏹ STOP REC' : '⏺ RECORD'}
            </button>
            <button className="di-icobtn" onClick={() => downloadFile(`inspection_${Date.now()}.csv`, toCSV(filteredLog), 'text/csv')}>
              ↓ CSV
            </button>
            <button className="di-icobtn" onClick={() => downloadFile(`inspection_${Date.now()}.kml`, toKML(filteredLog, trail), 'application/vnd.google-earth.kml+xml')}>
              ↓ KML
            </button>
            <button className="di-icobtn" onClick={generateReport}>
              ↓ PDF
            </button>
            <div style={{ width: 1, height: 18, background: T.rule }} />
            <button className="di-icobtn" style={{ borderColor: T.crack + '55', color: T.crack }}
              onClick={() => { if (confirm('Send return-to-home?')) sendReturnHome(); }}>
              🏠 RTH
            </button>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 9, letterSpacing: '.15em', color: T.textFaint, textTransform: 'uppercase' }}>Min conf</span>
              <input type="range" min="0" max="100" value={confFilter} onChange={e => setConfFilter(+e.target.value)}
                className="di-range" style={{ width: 100 }} />
              <span style={{ fontFamily: "'Saira Condensed', sans-serif", fontSize: 14, fontWeight: 600, color: T.phosphor, width: 30 }}>
                {confFilter}%
              </span>
            </div>
          </div>

          <div className="di-cols">
            <section className="di-col-feed">
              <div className="di-panel-head">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="di-panel-title">Camera</span>
                  <span className="di-mode-flag" style={{ color: modeTone, borderColor: modeTone + "44", background: modeTone + "12" }}>
                    {CONFIG.models[detectMode]?.label ?? "BOTH"}
                  </span>
                </div>
                <span className="di-panel-meta">{CONFIG.ui.videoW}×{CONFIG.ui.videoH} · {CONFIG.drone.camera.fps} fps</span>
              </div>
              <div className="di-stage">
                <div className="di-bezel">
                  <iframe src={mjpegUrl} title="Drone camera" className="di-screen"
                    style={{ width: CONFIG.ui.videoW, height: CONFIG.ui.videoH, border: "none", maxWidth: "100%" }} />
                </div>
              </div>
            </section>

            <section className="di-col-chart">
              <div className="di-panel-head">
                <span className="di-panel-title">Chart</span>
                <span className="di-panel-meta">
                  {Math.round(M_PER_COL * cols)}×{Math.round(M_PER_ROW * rows)}m · {followDrone ? 'FOLLOW' : 'NORTH UP'}
                </span>
              </div>
              <div className="di-stage">
                <div className="di-bezel">
                  <canvas ref={mapCanvasRef} width={CONFIG.ui.mapW} height={CONFIG.ui.mapH}
                    className="di-screen" style={{ maxWidth: "100%" }} onClick={handleMapClick} />
                </div>
              </div>
              <div className="di-legend">
                <span className="k" style={{ color: T.phosphor }}>
                  <svg width="9" height="9" viewBox="0 0 10 10"><path d="M5 0 L9 9 L5 6.6 L1 9 Z" fill="currentColor" /></svg>
                  Aircraft
                </span>
                <span className="k" style={{ color: T.phosphor }}><i style={{ borderRadius: 0 }} /> Footprint</span>
                <span className="k" style={{ color: T.person }}><i /> Person</span>
                <span className="k" style={{ color: T.crack }}><i /> Crack</span>
                <span className="k" style={{ color: T.chart }}><i /> Waypoint</span>
                <span style={{ marginLeft: 'auto', color: T.textFaint }}>
                  {waypointMode ? 'Click map to add waypoint' : 'Click a contact to select'}
                </span>
              </div>
            </section>
          </div>

          <section className="di-contacts">
            <div className="di-panel-head">
              <span className="di-panel-title">Contacts</span>
              <span className="di-panel-meta">
                Showing {filteredLog.length} of {log.length} · Filter ≥{confFilter}%
              </span>
            </div>
            <div className="di-table-wrap">
              <table className="di-table">
                <thead>
                  <tr><th>Time</th><th>Snap</th><th>Type</th><th>Conf</th><th>From home</th><th>Cell</th><th>ID</th></tr>
                </thead>
                <tbody>
                  {filteredLog.length === 0 ? (
                    <tr><td colSpan={7} className="di-empty">
                      Nothing found yet. Contacts appear here as the drone passes over them.
                    </td></tr>
                  ) : filteredLog.slice(0, 30).map(d => {
                    const col = d.type === "person" ? T.person : T.crack;
                    return (
                      <tr key={d.id} id={`log-${d.id}`}
                        className={`di-row ${selectedId === d.id ? 'sel' : ''}`}
                        onClick={() => setSelectedId(selectedId === d.id ? null : d.id)}>
                        <td>{d.timeStr}</td>
                        <td>{d.snapshot ? (
                          <img className="di-thumb" src={`${apiBase}/snapshot/${d.snapshot}`} alt="" />
                        ) : <div className="di-thumb" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.textFaint, fontSize: 8 }}>—</div>}</td>
                        <td><span className="di-type" style={{ color: col, background: col + "16" }}>
                          {CONFIG.models[d.type]?.label || d.type}
                        </span></td>
                        <td style={{ color: d.confidence > 85 ? T.person : d.confidence > 70 ? T.phosphor : T.crack }}>
                          {d.confidence}%
                        </td>
                        <td>{(() => {
                          const homeCol = cols / 2, homeRow = rows / 2;
                          const nM = Math.round((homeRow - d.grid.y) * M_PER_ROW);
                          const eM = Math.round((d.grid.x - homeCol) * M_PER_COL);
                          return `${nM >= 0 ? '+' : ''}${nM}m N, ${eM >= 0 ? '+' : ''}${eM}m E`;
                        })()}</td>
                        <td>{d.grid.x.toFixed(1)} / {d.grid.y.toFixed(1)}</td>
                        <td style={{ color: T.textFaint }}>{d.id}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {selectedContact && selectedContact.snapshot && (
            <div className="di-modal" onClick={() => setSelectedId(null)}>
              <div className="di-modal-body" onClick={e => e.stopPropagation()}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <div>
                    <div style={{ fontFamily: "'Saira Condensed',sans-serif", fontSize: 20, fontWeight: 700, color: selectedContact.type === 'person' ? T.person : T.crack }}>
                      {CONFIG.models[selectedContact.type]?.label} · {selectedContact.confidence}%
                    </div>
                    <div style={{ fontSize: 10, color: T.textDim, letterSpacing: '.1em', marginTop: 4 }}>
                      {selectedContact.timeStr} · {selectedContact.id}
                    </div>
                  </div>
                  <button className="di-icobtn" onClick={() => setSelectedId(null)}>✕ CLOSE</button>
                </div>
                <img src={`${apiBase}/snapshot/${selectedContact.snapshot}`} alt=""
                  style={{ width: '100%', borderRadius: 3, border: `1px solid ${T.rule}` }} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
                  <div>
                    <div style={{ fontSize: 9, color: T.textFaint, letterSpacing: '.15em', textTransform: 'uppercase' }}>North of home</div>
                    <div style={{ fontFamily: "'Saira Condensed',sans-serif", fontSize: 16 }}>
                      {(() => {
                        const homeRow = rows / 2;
                        const nM = Math.round((homeRow - selectedContact.grid.y) * M_PER_ROW);
                        return `${nM >= 0 ? '+' : ''}${nM} m`;
                      })()}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: T.textFaint, letterSpacing: '.15em', textTransform: 'uppercase' }}>East of home</div>
                    <div style={{ fontFamily: "'Saira Condensed',sans-serif", fontSize: 16 }}>
                      {(() => {
                        const homeCol = cols / 2;
                        const eM = Math.round((selectedContact.grid.x - homeCol) * M_PER_COL);
                        return `${eM >= 0 ? '+' : ''}${eM} m`;
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* CONFIG TAB */}
      {tab === "config" && (
        <div className="di-sheet">
          <div className="di-card">
            <div className="di-card-title">Aircraft</div>
            <div className="di-spec-grid">
              {[["Callsign", CONFIG.drone.id], ["Name", CONFIG.drone.name], ["Airframe", CONFIG.drone.model],
                ["Camera", CONFIG.drone.camera.model], ["Sensor", CONFIG.drone.camera.resolution],
                ["Field of view", CONFIG.drone.camera.fov + "°"], ["Frame rate", CONFIG.drone.camera.fps + " fps"],
                ["Onboard computer", CONFIG.drone.computer.model], ["Memory", CONFIG.drone.computer.ram]
              ].map(([k, v]) => (
                <div key={k}><div className="di-spec-k">{k}</div><div className="di-spec-v">{v}</div></div>
              ))}
            </div>
          </div>

          <div className="di-card">
            <div className="di-card-title">Survey area</div>
            <div className="di-spec-grid">
              {[["Site", CONFIG.area.name], ["Grid", `${cols} × ${rows} cells`],
                ["Cell size", `${M_PER_COL.toFixed(0)} × ${M_PER_ROW.toFixed(0)} m`],
                ["Coverage", `${Math.round(M_PER_COL * cols)} × ${Math.round(M_PER_ROW * rows)} m`],
              ].map(([k, v]) => (
                <div key={k}><div className="di-spec-k">{k}</div><div className="di-spec-v">{v}</div></div>
              ))}
            </div>
          </div>

          <div className="di-card">
            <div className="di-card-title">Ground link</div>
            <p className="di-hint">
              These come from <code>src/config/droneConfig.js</code>. Change them here for a quick test — reload to reset.
            </p>
            <div className="di-field">
              <label htmlFor="ws">Telemetry</label>
              <input id="ws" className="di-input" value={wsUrl} onChange={e => setWsUrl(e.target.value)} />
            </div>
            <div className="di-field">
              <label htmlFor="mj">Video</label>
              <input id="mj" className="di-input" value={mjpegUrl} onChange={e => setMjpegUrl(e.target.value)} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14 }}>
              <LinkLamp T={T} status={wsStatus} />
              <span style={{ color: T.textDim, fontSize: 11 }}>
                {wsStatus === "connected" ? "Receiving telemetry and detections."
                  : wsStatus === "connecting" ? "Reaching the aircraft…"
                  : "No telemetry. Check that main.py is running on the Pi."}
              </span>
            </div>
          </div>

          <div className="di-card">
            <div className="di-card-title">Recorded sessions</div>
            <p className="di-hint">
              Each recording saves telemetry every second plus every detection with its snapshot.
              Files live on the Pi at <code>pi-server/sessions/</code>. Click to download the JSON.
            </p>
            {sessionsList.length === 0 ? (
              <div style={{ color: T.textFaint, fontSize: 11 }}>No sessions recorded yet.</div>
            ) : (
              <div style={{ display: 'grid', gap: 4 }}>
                {sessionsList.map(sid => (
                  <button key={sid} className="di-preset" onClick={() => downloadSession(sid)}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{sid}</span>
                    <span style={{ color: T.phosphor }}>↓ Download JSON</span>
                  </button>
                ))}
              </div>
            )}
            <button className="di-icobtn" style={{ marginTop: 10 }} onClick={refreshSessions}>
              ↻ Refresh list
            </button>
          </div>
        </div>
      )}

      {/* INJECT TAB */}
      {tab === "inject" && (
        <div className="di-sheet" style={{ maxWidth: 560 }}>
          <div className="di-card">
            <div className="di-card-title">Add a test contact</div>
            <p className="di-hint">
              Places a contact on the chart and in the log exactly as a real detection would.
            </p>
            <div className="di-field">
              <label>Type</label>
              <div style={{ display: 'flex', gap: 6 }}>
                {["person", "crack"].map(t => (
                  <Seg T={T} key={t} active={injectType === t} onClick={() => setInjectType(t)}
                    tone={t === "person" ? T.person : T.crack}>
                    {CONFIG.models[t].label}
                  </Seg>
                ))}
              </div>
            </div>
            <div className="di-field">
              <label htmlFor="cf">Confidence</label>
              <input id="cf" className="di-range" type="range" min="30" max="100"
                value={injectConf} onChange={e => setInjectConf(+e.target.value)} />
              <span style={{ fontFamily: "'Saira Condensed',sans-serif", fontSize: 17, fontWeight: 600, color: T.phosphor, width: 40, textAlign: 'right' }}>
                {injectConf}%
              </span>
            </div>
            <div className="di-field">
              <label htmlFor="la">North of home (m)</label>
              <input id="la" className="di-input" value={injectNorth} onChange={e => setInjectNorth(e.target.value)} />
            </div>
            <div className="di-field">
              <label htmlFor="lo">East of home (m)</label>
              <input id="lo" className="di-input" value={injectEast} onChange={e => setInjectEast(e.target.value)} />
            </div>
            <button className="di-submit"
              onClick={() => {
                const homeCol = cols / 2, homeRow = rows / 2;
                const gx = homeCol + (parseFloat(injectEast) || 0) / M_PER_COL;
                const gy = homeRow - (parseFloat(injectNorth) || 0) / M_PER_ROW;
                const gps = gridToGps(gx, gy);
                injectDetection({ type: injectType, confidence: injectConf, gps, grid: { x: gx, y: gy } });
              }}>
              Place contact
            </button>
          </div>
        </div>
      )}

      <footer className="di-foot">
        <span>{CONFIG.drone.name} · Looking for {detectMode === "all" ? "person and crack" : detectMode}{sessionActive ? " · Recording" : ""}</span>
        <span>{ts()}</span>
      </footer>
    </div>
  );
}
