import { FilesetResolver, FaceLandmarker } from "https://cdn.skypack.dev/@mediapipe/tasks-vision@0.10.3";

const video = document.getElementById("webcam");
const canvasElement = document.getElementById("output_canvas");
const canvasCtx = canvasElement.getContext("2d");
const startButton = document.getElementById("startButton");
const clearButton = document.getElementById("clearButton");
const downloadButton = document.getElementById("downloadButton");
const statusText = document.getElementById("status-text");
const dataStream = document.getElementById("data-stream");
const vibeStream = document.getElementById("vibe-stream");
const ambientAudio = document.getElementById("ambient-audio");

let faceLandmarker;
let runningMode = "VIDEO";
let webcamRunning = false;
let lastVideoTime = -1;
let animationId;

// Stencil State ("Connected Rooting")
let lastPoint = null;
const roots = []; // Store drawn paths
const MANIFESTO_WORDS = [
    "DISRUPT", "SYNTHESIZE", "VOID", "FORM", "AGENCY", 
    "AUTHORITY", "ROOT", "STRUCTURE", "UNBIND", "RECLAIM",
    "DECODE", "TRANSMIT", "PULSE", "OVERRIDE"
];
const FUNNY_WORDS = [
    "APPLE_PIE", "NEURAL_FLOP", "GLITCH_CAT", "DATA_DUST", 
    "ROBO_DANCE", "VOXEL_VOID", "BIP_BOP", "ERROR_418",
    "REBOOT_SOUL", "SYNTH_WAVE", "PULSE_CHECK", "DIGI_DREAMS"
];

// Apple Float Logic
const APPLE_RED = '#ff0000';
const APPLE_R = 4;
const APPLE_STEP = APPLE_R * 2 + 1;
const appleDots = [];
let animT = 0;

function initAppleDots() {
    for (let dy = -75; dy <= 55; dy += APPLE_STEP) {
        for (let dx = -55; dx <= 55; dx += APPLE_STEP) {
            // Apple body: two overlapping circles
            const bodyLeft  = (dx + 16) ** 2 + (dy + 5) ** 2 < 42 ** 2;
            const bodyRight = (dx - 16) ** 2 + (dy + 5) ** 2 < 42 ** 2;
            const notch = dx * dx + (dy + 52) ** 2 < 16 ** 2;
            const body = (bodyLeft || bodyRight) && !notch;
            const stem = Math.abs(dx - 3) < 5 && dy > -74 && dy < -54;
            const leaf = ((dx - 16) / 18) ** 2 + ((dy + 60) / 9) ** 2 < 1;
            if (body || stem || leaf) {
                appleDots.push({ dx, dy });
            }
        }
    }
}
initAppleDots();

// Blink detection vars
let lastBlinkTime = 0;
const BLINK_THRESHOLD = 0.22; // EAR threshold for blink
const BLINK_COOLDOWN = 500; // ms

// Screen dimensions
let vw = window.innerWidth;
let vh = window.innerHeight;

function resizeCanvas() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvasElement.width = vw;
    canvasElement.height = vh;
    // Redraw existing roots on resize
    drawRoots();
}
window.addEventListener('resize', resizeCanvas);


async function initFaceLandmarker() {
    statusText.innerText = "LOADING MEDIA_PIPE_CORE...";
    statusText.className = "status-warning";
    const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
    );
    faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
            delegate: "GPU"
        },
        outputFaceBlendshapes: false,
        runningMode,
        numFaces: 1
    });
    statusText.innerText = "SYSTEM READY // WAITING INPUT";
    statusText.className = "status-ok";
    startButton.disabled = false;
}

initFaceLandmarker();
resizeCanvas();

const hasGetUserMedia = () => !!navigator.mediaDevices?.getUserMedia;

if (hasGetUserMedia()) {
    startButton.addEventListener("click", enableCam);
    clearButton.addEventListener("click", purgeCanvas);
    downloadButton.addEventListener("click", downloadCanvas);
} else {
    console.warn("getUserMedia() is not supported by your browser");
    statusText.innerText = "ERROR // NO CAMERA DETECTED";
}

function enableCam() {
    if (!faceLandmarker) return;

    if (webcamRunning) {
        // Stop
        webcamRunning = false;
        startButton.innerText = "ACTIVATE SENSORS";
        statusText.innerText = "SYSTEM PAUSED";
        const stream = video.srcObject;
        if(stream) {
            const tracks = stream.getTracks();
            tracks.forEach(t => t.stop());
            video.srcObject = null;
        }
        
        // Pause Audio
        ambientAudio.pause();
        
        cancelAnimationFrame(animationId);
    } else {
        // Start
        webcamRunning = true;
        startButton.innerText = "DEACTIVATE SENSORS";
        statusText.innerText = "NEURAL LINK ESTABLISHED";
        statusText.className = "status-ok";
        clearButton.classList.remove("hidden");
        downloadButton.classList.remove("hidden");

        // Play audio
        ambientAudio.volume = 0.5;
        ambientAudio.play().catch(e => console.log("Audio autoplay blocked", e));

        navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } }).then((stream) => {
            video.srcObject = stream;
            video.addEventListener("loadeddata", predictWebcam);
        });
    }
}

function downloadCanvas() {
    // Create an anchor and trigger download of the current canvas state
    const link = document.createElement('a');
    link.download = 'ar-stencil-mark.png';
    link.href = canvasElement.toDataURL('image/png');
    link.click();
}

function purgeCanvas() {
    roots.length = 0;
    lastPoint = null;
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    // Remove injected word elements
    document.querySelectorAll('.manifesto-word').forEach(e => e.remove());
}

function updateDataStream(x, y, isBlink = false) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const prefix = isBlink ? ">> BLINK_COORD: " : "> TRK_COORD: ";
    const txt = `${prefix}[${rx}, ${ry}]`;
    const span = document.createElement("span");
    span.innerText = txt;
    dataStream.prepend(span);
    if(dataStream.children.length > 20) {
        dataStream.removeChild(dataStream.lastChild);
    }
}

function logInspiration(isBlink = false) {
    // Pick from either list
    const list = Math.random() < 0.5 ? MANIFESTO_WORDS : FUNNY_WORDS;
    const word = list[Math.floor(Math.random() * list.length)];
    const vibeSpan = document.createElement("span");
    const vibePrefix = isBlink ? ">> BLINK_VIBE: " : "> IDLE_VIBE: ";
    vibeSpan.innerText = `${vibePrefix}${word}`;
    vibeStream.prepend(vibeSpan);
    if(vibeStream.children.length > 20) {
        vibeStream.removeChild(vibeStream.lastChild);
    }
}

function calculateEAR(eye) {
    // MediaPipe exact landmarks for Eye Aspect Ratio 
    // eye input is an array of 3D landmarks
    // Vertical distance 1
    const v1 = Math.hypot(eye[1].x - eye[5].x, eye[1].y - eye[5].y);
    // Vertical distance 2
    const v2 = Math.hypot(eye[2].x - eye[4].x, eye[2].y - eye[4].y);
    // Horizontal distance
    const h = Math.hypot(eye[0].x - eye[3].x, eye[0].y - eye[3].y);
    return (v1 + v2) / (2.0 * h);
}

function drawRoots() {
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    
    // 1. Draw Apple Float Animation
    const appleCX = canvasElement.width / 2 + Math.sin(animT * 0.7) * 18 + Math.sin(animT * 0.3) * 10;
    const appleCY = canvasElement.height / 2 + Math.sin(animT * 1.1) * 22 + Math.cos(animT * 0.5) * 8;
    const angle = Math.sin(animT * 0.6) * 0.12 + Math.sin(animT * 0.9) * 0.05;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    canvasCtx.fillStyle = '#ff0000';
    for (const { dx, dy } of appleDots) {
        const rx = dx * cos - dy * sin;
        const ry = dx * sin + dy * cos;
        canvasCtx.beginPath();
        canvasCtx.arc(appleCX + rx, appleCY + ry, APPLE_R, 0, Math.PI * 2);
        canvasCtx.fill();
    }
    animT += 0.018;

    // 2. Draw all segments/dots (tracking trail)
    roots.forEach((item, i) => {
        if (item.type === 'break' || item.type === 'word') return;
        if(i === 0) return;
        const prev = roots[i-1];
        if(!prev || prev.type === 'break' || prev.type === 'word') return;
        const dist = Math.hypot(item.x - prev.x, item.y - prev.y);
        if(dist > 100) return; 

        // Constrained, tight, uniform data dot
        const dotRadius = 2.5;
        canvasCtx.beginPath();
        canvasCtx.arc(item.x, item.y, dotRadius, 0, 2 * Math.PI);
        canvasCtx.fillStyle = "#ff0000"; 
        canvasCtx.shadowBlur = 0; 
        canvasCtx.fill();
    });
}

async function predictWebcam() {
    const startTimeMs = performance.now();
    if (lastVideoTime !== video.currentTime) {
        lastVideoTime = video.currentTime;
        const results = faceLandmarker.detectForVideo(video, startTimeMs);

        if (results.faceLandmarks && results.faceLandmarks.length > 0) {
            const landmarks = results.faceLandmarks[0];
            
            // Nose tip cursor
            const noseTip = landmarks[1];
            const cx = noseTip.x * canvasElement.width;
            const cy = noseTip.y * canvasElement.height;

            updateDataStream(cx, cy);

            // Left eye landmarks (approximate indices for EAR calculation)
            // Points standard approach for MP: left=[33, 160, 158, 133, 153, 144]
            const leftEyeOutline = [landmarks[33], landmarks[160], landmarks[158], landmarks[133], landmarks[153], landmarks[144]];
            const rightEyeOutline = [landmarks[362], landmarks[385], landmarks[387], landmarks[263], landmarks[373], landmarks[380]];
            
            const leftEar = calculateEAR(leftEyeOutline);
            const rightEar = calculateEAR(rightEyeOutline);
            const avgEar = (leftEar + rightEar) / 2.0;

            const now = Date.now();
            if (avgEar < BLINK_THRESHOLD && (now - lastBlinkTime > BLINK_COOLDOWN)) {
                // Blink Detected -> BREAK the line, log to both
                lastBlinkTime = now;
                roots.push({ type: 'break' });
                updateDataStream(cx, cy, true);
                logInspiration(true);
                roots.push({ type: 'break' });
            } else {
                // Normal drawing
                roots.push({ type: 'coord', x: cx, y: cy });
                updateDataStream(cx, cy, false);

                // Occasional inspiration word (left)
                if(Math.random() < 0.02) {
                    logInspiration(false);
                }
            }

            // Keep array size manageable
            if(roots.length > 800) {
                roots.shift();
            }

            drawRoots();
        }
    }

    if (webcamRunning) {
        animationId = window.requestAnimationFrame(predictWebcam);
    }
}
