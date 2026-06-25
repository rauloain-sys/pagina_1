import * as faceapi from '@vladmandic/face-api';

// Error debugging overlay
window.addEventListener('error', (event) => {
  const errDiv = document.createElement('div');
  errDiv.style.position = 'fixed';
  errDiv.style.top = '0';
  errDiv.style.left = '0';
  errDiv.style.width = '100%';
  errDiv.style.backgroundColor = 'rgba(239, 68, 68, 0.95)';
  errDiv.style.color = 'white';
  errDiv.style.padding = '15px';
  errDiv.style.zIndex = '9999';
  errDiv.style.fontFamily = 'monospace';
  errDiv.style.fontSize = '14px';
  errDiv.style.whiteSpace = 'pre-wrap';
  errDiv.style.boxShadow = '0 4px 10px rgba(0,0,0,0.5)';
  errDiv.innerHTML = `<strong>Error en la página:</strong><br>${event.message} en ${event.filename}:${event.lineno}:${event.colno}`;
  document.body.appendChild(errDiv);
});

window.addEventListener('unhandledrejection', (event) => {
  const errDiv = document.createElement('div');
  errDiv.style.position = 'fixed';
  errDiv.style.top = '0';
  errDiv.style.left = '0';
  errDiv.style.width = '100%';
  errDiv.style.backgroundColor = 'rgba(239, 68, 68, 0.95)';
  errDiv.style.color = 'white';
  errDiv.style.padding = '15px';
  errDiv.style.zIndex = '9999';
  errDiv.style.fontFamily = 'monospace';
  errDiv.style.fontSize = '14px';
  errDiv.style.whiteSpace = 'pre-wrap';
  errDiv.style.boxShadow = '0 4px 10px rgba(0,0,0,0.5)';
  errDiv.innerHTML = `<strong>Rechazo de Promesa no manejado:</strong><br>${event.reason}`;
  document.body.appendChild(errDiv);
});

// Initialize Lucide Icons
lucide.createIcons();

// DOM Elements
const video = document.getElementById('video');
const canvas = document.getElementById('overlay');
const mainStatus = document.getElementById('mainStatus');
const loadingOverlay = document.getElementById('loadingOverlay');
const smileToast = document.getElementById('smileToast');
const flashEffect = document.getElementById('flashEffect');
const smileProbability = document.getElementById('smileProbability').querySelector('.metric-value');
const toggleCamBtn = document.getElementById('toggleCamBtn');
const manualCaptureBtn = document.getElementById('manualCaptureBtn');
const galleryGrid = document.getElementById('galleryGrid');
const galleryCount = document.getElementById('galleryCount');
const emptyState = document.getElementById('emptyState');
const faceDetectionValue = document.getElementById('faceDetectionValue');

// Nickname Modal Elements
const usernameModal = document.getElementById('usernameModal');
const usernameForm = document.getElementById('usernameForm');
const usernameInput = document.getElementById('usernameInput');

// State Variables
let isCamOn = false;
let modelsLoaded = false;
let detectInterval = null;
let lastCaptureTime = 0;
const CAPTURE_COOLDOWN_MS = 5000; // 5 seconds cooldown between automatic captures
const SMILE_THRESHOLD = 0.85; // 85% probability
let galleryPhotos = [];
let currentUsername = localStorage.getItem('smile_capture_username') || '';

// User Initializer
function initUser() {
  if (currentUsername) {
    usernameModal.classList.add('hidden');
  } else {
    usernameModal.classList.remove('hidden');
  }
}

usernameForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const inputVal = usernameInput.value.trim();
  if (inputVal) {
    currentUsername = inputVal;
    localStorage.setItem('smile_capture_username', inputVal);
    usernameModal.classList.add('hidden');
    // Start camera if models are already loaded and user registers
    if (modelsLoaded && !isCamOn) {
      startCamera();
    }
  }
});

// Load Gallery from Server
async function loadGallery() {
  try {
    const response = await fetch('/api/photos');
    if (!response.ok) throw new Error('Network error loading photos');
    galleryPhotos = await response.json();
    renderGallery();
  } catch (err) {
    console.error("Error loading gallery:", err);
  }
}

// Render Gallery Elements
function renderGallery() {
  // Clear grid of photo cards
  const cards = galleryGrid.querySelectorAll('.photo-card');
  cards.forEach(card => card.remove());

  galleryCount.textContent = `${galleryPhotos.length} ${galleryPhotos.length === 1 ? 'persona' : 'personas'}`;

  if (galleryPhotos.length === 0) {
    emptyState.style.display = 'flex';
    return;
  }

  emptyState.style.display = 'none';

  galleryPhotos.forEach((photo) => {
    const card = document.createElement('div');
    card.className = 'photo-card';

    const img = document.createElement('img');
    img.src = photo.data_url || photo.dataUrl;
    img.alt = `Rostro sonriente de ${photo.username}`;

    const meta = document.createElement('div');
    meta.className = 'photo-meta';

    const dateObj = photo.created_at ? new Date(photo.created_at) : new Date();
    const timeString = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const timeSpan = document.createElement('span');
    timeSpan.className = 'photo-time';
    timeSpan.textContent = timeString;

    meta.appendChild(timeSpan);
    card.appendChild(img);
    card.appendChild(meta);

    // Display who took the picture (Polaroid label)
    const userLabel = document.createElement('span');
    userLabel.className = 'photo-user';
    userLabel.textContent = `Por: ${photo.username}`;
    card.appendChild(userLabel);

    // Insert at the beginning of the grid (newest first)
    galleryGrid.insertBefore(card, galleryGrid.firstChild);
  });

  lucide.createIcons();
}

// Add Photo to Server Gallery
async function addPhotoToGallery(dataUrl) {
  if (!currentUsername) return;

  try {
    const response = await fetch('/api/photos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        username: currentUsername,
        dataUrl: dataUrl
      })
    });

    if (response.ok) {
      // Reload gallery immediately
      await loadGallery();
    } else {
      console.error("Error submitting photo to server");
    }
  } catch (err) {
    console.error("Failed to post photo:", err);
  }
}

// Web Audio API synth sound effect for camera shutter
function playCameraSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    
    // Low frequency click
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(800, ctx.currentTime);
    osc1.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.1);
    gain1.gain.setValueAtTime(0.3, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    
    // High frequency hiss / shutter release
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(3000, ctx.currentTime);
    osc2.frequency.setValueAtTime(1500, ctx.currentTime + 0.05);
    gain2.gain.setValueAtTime(0.1, ctx.currentTime);
    gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    
    osc1.start();
    osc2.start();
    osc1.stop(ctx.currentTime + 0.1);
    osc2.stop(ctx.currentTime + 0.15);
  } catch (err) {
    console.error("Audio play failed", err);
  }
}

// Trigger Capture Effects & Process image
function captureFace(detection) {
  const now = Date.now();
  if (now - lastCaptureTime < CAPTURE_COOLDOWN_MS) return;
  lastCaptureTime = now;

  // Flash UI effect
  flashEffect.classList.add('flash');
  setTimeout(() => flashEffect.classList.remove('flash'), 150);

  // Play sound
  playCameraSound();

  // Show Toast
  smileToast.classList.remove('hidden');
  setTimeout(() => smileToast.classList.add('hidden'), 2500);

  // Crop face box or full video frame
  const captureCanvas = document.createElement('canvas');
  const ctx = captureCanvas.getContext('2d');

  if (detection && detection.detection && detection.detection.box) {
    // Crop only the face box with some padding
    const box = detection.detection.box;
    const padding = Math.max(box.width, box.height) * 0.25; // 25% padding
    
    // Source coordinates
    const sx = Math.max(0, box.x - padding);
    const sy = Math.max(0, box.y - padding);
    const sWidth = Math.min(video.videoWidth - sx, box.width + padding * 2);
    const sHeight = Math.min(video.videoHeight - sy, box.height + padding * 2);

    captureCanvas.width = 400;
    captureCanvas.height = 400;

    // Draw the cropped mirrored image
    ctx.translate(400, 0);
    ctx.scale(-1, 1); // Mirror it back to normal human orientation
    
    ctx.drawImage(
      video,
      sx, sy, sWidth, sHeight,
      0, 0, 400, 400
    );
  } else {
    // Fallback: Full frame
    captureCanvas.width = 640;
    captureCanvas.height = 480;
    ctx.translate(640, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, 640, 480);
  }

  const dataUrl = captureCanvas.toDataURL('image/jpeg', 0.9);
  addPhotoToGallery(dataUrl);
}

// Load Face API Models
async function initModels() {
  const MODEL_URL = '/model/';
  try {
    await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL);
    await faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL);
    
    modelsLoaded = true;
    loadingOverlay.classList.add('hidden');
    
    // Update main status badge
    mainStatus.querySelector('.status-dot').className = 'status-dot';
    mainStatus.querySelector('.status-text').textContent = 'Modelos listos. Iniciando cámara...';
    
    toggleCamBtn.disabled = false;
    
    // Auto-start camera after models load
    await startCamera();
  } catch (error) {
    console.error("Error cargando modelos de face-api:", error);
    mainStatus.querySelector('.status-dot').className = 'status-dot error';
    mainStatus.querySelector('.status-text').textContent = 'Error cargando modelos.';
    loadingOverlay.innerHTML = `
      <p style="color: var(--accent-danger)">Error al cargar los modelos de IA.</p>
      <pre style="color: var(--accent-danger); font-family: monospace; font-size: 0.85rem; margin-top: 0.5rem; text-align: left; background: rgba(0,0,0,0.4); padding: 0.5rem; border-radius: 0.5rem; max-width: 90%; overflow-x: auto;">Detalles: ${error.stack || error.message || error}</pre>
    `;
  }
}

// Toggle Camera Function
async function toggleCamera() {
  if (isCamOn) {
    stopCamera();
  } else {
    await startCamera();
  }
}

// Start Video Stream
async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { 
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: 'user' 
      },
      audio: false
    });
    
    video.srcObject = stream;
    isCamOn = true;
    
    // Button styling
    toggleCamBtn.classList.remove('btn-primary');
    toggleCamBtn.classList.add('btn-secondary');
    toggleCamBtn.querySelector('span').textContent = 'Apagar Cámara';
    toggleCamBtn.querySelector('[data-lucide]').setAttribute('data-lucide', 'video-off');
    manualCaptureBtn.disabled = false;
    
    mainStatus.querySelector('.status-dot').className = 'status-dot active';
    mainStatus.querySelector('.status-text').textContent = 'Cámara Activa (Buscando Rostro)';
    lucide.createIcons();

    // Start detection loop when metadata is loaded
    video.onloadedmetadata = () => {
      adjustCanvasSize();
      startDetection();
    };
  } catch (err) {
    console.error("Error al abrir la cámara: ", err);
    mainStatus.querySelector('.status-dot').className = 'status-dot error';
    mainStatus.querySelector('.status-text').textContent = 'Permiso de cámara denegado.';
    // Enable the button so they can retry manually after giving permissions
    toggleCamBtn.classList.remove('btn-secondary');
    toggleCamBtn.classList.add('btn-primary');
    toggleCamBtn.querySelector('span').textContent = 'Activar Cámara';
    toggleCamBtn.querySelector('[data-lucide]').setAttribute('data-lucide', 'video');
  }
}

// Stop Video Stream
function stopCamera() {
  if (video.srcObject) {
    const tracks = video.srcObject.getTracks();
    tracks.forEach(track => track.stop());
    video.srcObject = null;
  }
  
  isCamOn = false;
  clearInterval(detectInterval);
  
  // Clear canvas overlay
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Button styling
  toggleCamBtn.classList.remove('btn-secondary');
  toggleCamBtn.classList.add('btn-primary');
  toggleCamBtn.querySelector('span').textContent = 'Activar Cámara';
  toggleCamBtn.querySelector('[data-lucide]').setAttribute('data-lucide', 'video');
  manualCaptureBtn.disabled = true;
  
  mainStatus.querySelector('.status-dot').className = 'status-dot';
  mainStatus.querySelector('.status-text').textContent = 'Cámara desactivada.';
  smileProbability.textContent = '0%';
  smileProbability.style.color = 'var(--text-secondary)';
  
  lucide.createIcons();
}

// Match Canvas to Video Size
function adjustCanvasSize() {
  if (video.videoWidth) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
}

// Main Recognition Loop
function startDetection() {
  if (detectInterval) clearInterval(detectInterval);

  detectInterval = setInterval(async () => {
    if (!isCamOn || video.paused || video.ended) return;

    // Detect faces & expressions using SSD Mobilenetv1
    const detection = await faceapi
      .detectSingleFace(video, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 }))
      .withFaceExpressions();

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (detection) {
      const box = detection.detection.box;
      
      // Get smile / happy expression level
      const smileVal = detection.expressions.happy || 0;
      const smilePct = Math.round(smileVal * 100);
      
      smileProbability.textContent = `${smilePct}%`;

      // Draw custom bounding box
      let strokeColor = 'rgba(59, 130, 246, 0.6)'; // Blue default
      
      if (smileVal >= SMILE_THRESHOLD) {
        strokeColor = 'rgba(16, 185, 129, 0.9)'; // Green smiling
        smileProbability.style.color = 'var(--accent-success)';
        mainStatus.querySelector('.status-text').textContent = '¡Sonrisa detectada! Capturando...';
        
        // Auto trigger capture!
        captureFace(detection);
      } else {
        smileProbability.style.color = 'rgba(59, 130, 246, 1)';
        mainStatus.querySelector('.status-text').textContent = 'Rostro detectado (Buscando sonrisa)';
      }

      // Draw custom styled rectangle around the face
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      
      // Draw corners only for a premium indicator style
      const x = box.x;
      const y = box.y;
      const w = box.width;
      const h = box.height;
      const r = 15; // corner length
      
      // Top Left Corner
      ctx.beginPath();
      ctx.moveTo(x, y + r);
      ctx.lineTo(x, y);
      ctx.lineTo(x + r, y);
      ctx.stroke();

      // Top Right Corner
      ctx.beginPath();
      ctx.moveTo(x + w - r, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + r);
      ctx.stroke();

      // Bottom Left Corner
      ctx.beginPath();
      ctx.moveTo(x, y + h - r);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.stroke();

      // Bottom Right Corner
      ctx.beginPath();
      ctx.moveTo(x + w - r, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w, y + h - r);
      ctx.stroke();

      // Add a clean label with state
      ctx.fillStyle = strokeColor;
      ctx.font = '16px Outfit';
      const labelText = smileVal >= SMILE_THRESHOLD ? '¡Sonriendo!' : 'Rostro Detectado';
      ctx.fillText(labelText, x + 5, y - 10);
      // Update Face Detection status badge
      faceDetectionValue.textContent = 'Detectado';
      faceDetectionValue.style.color = 'var(--accent-blue)';
    } else {
      smileProbability.textContent = '0%';
      smileProbability.style.color = 'var(--text-secondary)';
      mainStatus.querySelector('.status-text').textContent = 'Buscando Rostro...';
      
      // Update Face Detection status badge
      faceDetectionValue.textContent = 'No Detectado';
      faceDetectionValue.style.color = 'var(--accent-danger)';
    }
  }, 150); // Run detection roughly every 150ms
}

// Window resize handling
window.addEventListener('resize', adjustCanvasSize);

// Button Click Event Listeners
toggleCamBtn.addEventListener('click', toggleCamera);
manualCaptureBtn.addEventListener('click', () => {
  // Capture whatever is currently on screen
  captureFace(null);
});

// Initialize App
initUser();
loadGallery();
initModels();

// Poll for new photos every 3 seconds to keep it synced in real-time
setInterval(loadGallery, 3000);

// --- Cute Floating Background Animation ---
function initBackgroundAnimation() {
  const bgCanvas = document.getElementById('bg-canvas');
  if (!bgCanvas) return;
  const ctx = bgCanvas.getContext('2d');
  let particles = [];
  const emojis = ['😊', '❤️', '✨', '🌸', '🎈', '⭐️', '🥰'];

  function resizeBgCanvas() {
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeBgCanvas);
  resizeBgCanvas();

  class FloatingParticle {
    constructor() {
      this.reset(true);
    }

    reset(initial = false) {
      this.x = Math.random() * bgCanvas.width;
      this.y = initial ? Math.random() * bgCanvas.height : bgCanvas.height + 40;
      this.size = Math.random() * 20 + 15;
      this.speedY = -(Math.random() * 1.0 + 0.5);
      this.speedX = Math.sin(Math.random() * Math.PI * 2) * 0.3;
      this.emoji = emojis[Math.floor(Math.random() * emojis.length)];
      this.opacity = Math.random() * 0.15 + 0.05; // soft opacity
      this.angle = Math.random() * 360;
      this.spinSpeed = (Math.random() - 0.5) * 0.5;
    }

    update() {
      this.y += this.speedY;
      this.x += this.speedX;
      this.angle += this.spinSpeed;

      // Reset when particle goes off screen
      if (this.y < -40 || this.x < -40 || this.x > bgCanvas.width + 40) {
        this.reset();
      }
    }

    draw() {
      ctx.save();
      ctx.globalAlpha = this.opacity;
      ctx.font = `${this.size}px Fredoka`;
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle * Math.PI / 180);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.emoji, 0, 0);
      ctx.restore();
    }
  }

  // Create particles
  const particleCount = Math.min(40, Math.floor(window.innerWidth / 40));
  for (let i = 0; i < particleCount; i++) {
    particles.push(new FloatingParticle());
  }

  // Animation loop
  function animate() {
    // Clear screen with a soft tint
    ctx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    
    // Draw animated pastel radial gradient on background
    const time = Date.now() * 0.0005;
    const gX = bgCanvas.width / 2 + Math.sin(time) * 100;
    const gY = bgCanvas.height / 2 + Math.cos(time * 0.8) * 100;
    const grad = ctx.createRadialGradient(gX, gY, 10, gX, gY, bgCanvas.width * 0.8);
    grad.addColorStop(0, '#fff3f3');
    grad.addColorStop(0.5, '#fffaf0');
    grad.addColorStop(1, '#f0f5ff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);

    // Update and draw particles
    particles.forEach(p => {
      p.update();
      p.draw();
    });
    
    requestAnimationFrame(animate);
  }
  
  animate();
}

initBackgroundAnimation();

