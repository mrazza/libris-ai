<template>
  <div class="camera-preview-panel">
    <!-- Camera Viewport Header -->
    <div class="panel-header">
      <div class="status-indicator">
        <div class="status-dot" :class="{ 'connected': isConnected }"></div>
        <span class="status-text">
          {{ isConnected ? 'Server Online' : 'Connecting...' }}
        </span>
      </div>
      <div class="session-tag">
        SESSION: <span class="session-id">{{ sessionId }}</span>
      </div>
    </div>

    <!-- Video Area with target guidelines -->
    <div class="video-viewport">
      <!-- Live Video -->
      <video
        ref="videoRef"
        autoplay
        playsinline
        muted
        class="video-element"
        :class="{ 'dimmed': !cameraActive }"
      ></video>

      <!-- Target Grid Overlay -->
      <div class="viewport-borders">
        <!-- Target Box -->
        <div 
          class="target-box"
          :class="[
            isMoving ? 'moving' : 
            stabilityProgress > 0 ? 'stabilizing' : 
            'idle'
          ]"
        >
          <!-- Corner Accents -->
          <div class="corner corner-tl" :class="accentClass"></div>
          <div class="corner corner-tr" :class="accentClass"></div>
          <div class="corner corner-bl" :class="accentClass"></div>
          <div class="corner corner-br" :class="accentClass"></div>
        </div>
      </div>

      <!-- Shutter Flash Overlay -->
      <div 
        class="shutter-flash"
        :class="{ 'flash-active': flashActive }"
      ></div>

      <!-- Camera Inactive / Error States -->
      <div v-if="!cameraActive" class="camera-fallback">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="fallback-icon">
          <path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
        </svg>
        <h3 class="fallback-title">Live Camera Inactive</h3>
        <p class="fallback-desc" v-if="cameraError" style="color: #f43f5e; font-weight: 600; padding: 0.25rem 0.5rem; background-color: rgba(244, 63, 94, 0.1); border-radius: 6px; border: 1px solid rgba(244, 63, 94, 0.2); max-width: 80%; line-height: 1.3;">
          Error: {{ cameraError }}
        </p>
        <p class="fallback-desc" v-else>
          Please allow camera permissions, or select a mock scan fixture below to test.
        </p>
        <button @click="initCamera" class="btn-activate">
          Start Camera
        </button>
      </div>

      <!-- Status HUD overlay -->
      <div class="hud-overlay">
        <div class="hud-left">
          <span class="hud-label">Scanner:</span>
          <span class="hud-value">{{ statusText }}</span>
        </div>
        <div class="hud-right">
          <span class="hud-label">Delta:</span>
          <span class="hud-value-metric" :class="{ 'hud-metric-moving': isMoving }">
            {{ motionScore }}
          </span>
        </div>
      </div>

      <!-- Progress bar for stability -->
      <div 
        v-if="stabilityProgress > 0" 
        class="stability-progress-bar" 
        :style="{ width: `${stabilityProgress}%` }"
      ></div>

      <!-- Uploading spinner -->
      <div v-if="isUploading" class="upload-overlay">
        <div class="spinner"></div>
        <span class="upload-text">Analyzing Page...</span>
      </div>
    </div>

    <!-- Mock Scan Fixtures Selector -->
    <div class="simulator-panel">
      <div class="simulator-title">Live Demo Simulator</div>
      <div class="simulator-controls">
        <select 
          v-model="selectedFixture" 
          class="select-mock"
        >
          <option value="">Select mock page to test...</option>
          <optgroup label="Book 1: Clean Scan sequence">
            <option value="book1_cover.json">1. Book 1: Cover Page (Title: Antigravity)</option>
            <option value="book1_title.json">2. Book 1: Title Page</option>
            <option value="book1_copyright.json">3. Book 1: Copyright Page (ISBN: 9781234567890)</option>
            <option value="book1_toc.json">4. Book 1: Table of Contents</option>
            <option value="book1_back.json">5. Book 1: Back Cover (End Segment)</option>
          </optgroup>
          <optgroup label="Book 2: Next Book Scan">
            <option value="book2_cover.json">1. Book 2: Cover Page (New Book - Auto finalise Book 1)</option>
            <option value="book2_copyright.json">2. Book 2: Copyright Page (Missing ISBN Edge Case)</option>
          </optgroup>
        </select>
        <button 
          @click="scanMockPage" 
          :disabled="!selectedFixture || isUploading"
          class="btn-scan"
        >
          Scan
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'

const props = defineProps({
  sessionId: {
    type: String,
    required: true
  },
  motionThreshold: {
    type: Number,
    default: 4.5
  }
})

const videoRef = ref<HTMLVideoElement | null>(null)
const cameraActive = ref(false)
const flashActive = ref(false)
const isUploading = ref(false)
const selectedFixture = ref('')
const cameraError = ref('')

let mediaStream: MediaStream | null = null

const { isMoving, motionScore, stabilityProgress, startDetection, stopDetection } = useMotionDetector()
const { isConnected } = useWebSocket()

// Dynamic status messaging
const statusText = computed(() => {
  if (isUploading.value) return 'Analyzing image...'
  if (isMoving.value) return 'Motion detected... Hold steady'
  if (stabilityProgress.value > 0) return `Stabilizing page (${stabilityProgress.value}%)`
  if (!cameraActive.value) return 'Offline'
  return 'Awaiting book page...'
})

// Dynamic class configurations
const accentClass = computed(() => {
  if (isMoving.value) return 'accent-moving'
  if (stabilityProgress.value > 0) return 'accent-stabilizing'
  return 'accent-idle'
})

// Watch sensitivity threshold and update frame processor config
watch(() => props.motionThreshold, (newVal) => {
  if (cameraActive.value && videoRef.value) {
    startDetection(videoRef.value, {
      threshold: newVal,
      stabilityMs: 1500,
      cooldownMs: 3500,
      onStable: () => captureFrame(),
      onMotionDetected: () => {}
    })
  }
})

const initCamera = async () => {
  cameraError.value = ''
  try {
    stopCamera()
    
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access APIs are not available. Secure context (HTTPS or localhost) is required.')
    }
    
    const constraints = {
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    }
    
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia(constraints)
    } catch (err) {
      console.warn('Failed to obtain camera with ideal environment constraints, falling back to default video stream...', err)
      mediaStream = await navigator.mediaDevices.getUserMedia({ video: true })
    }
    
    if (videoRef.value) {
      videoRef.value.srcObject = mediaStream
      cameraActive.value = true
      
      videoRef.value.onloadedmetadata = async () => {
        try {
          if (videoRef.value) {
            await videoRef.value.play()
            startDetection(videoRef.value, {
              threshold: props.motionThreshold,
              stabilityMs: 1500,
              cooldownMs: 3500,
              onStable: () => captureFrame(),
              onMotionDetected: () => {}
            })
          }
        } catch (playErr: any) {
          console.error('Failed to autoplay video stream:', playErr)
          cameraError.value = `Playback failed: ${playErr.message || playErr}`
        }
      }
    }
  } catch (e: any) {
    console.error('Failed to access webcam completely:', e)
    cameraError.value = e.message || String(e)
    cameraActive.value = false
  }
}

const stopCamera = () => {
  stopDetection()
  if (mediaStream) {
    mediaStream.getTracks().forEach(track => track.stop())
    mediaStream = null
  }
  cameraActive.value = false
}

const captureFrame = async () => {
  if (!videoRef.value || isUploading.value) return

  flashActive.value = true
  setTimeout(() => {
    flashActive.value = false
  }, 120)

  const canvas = document.createElement('canvas')
  canvas.width = videoRef.value.videoWidth || 640
  canvas.height = videoRef.value.videoHeight || 480
  const ctx = canvas.getContext('2d')
  
  if (ctx) {
    ctx.drawImage(videoRef.value, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => {
      if (blob) {
        uploadImage(blob, 'captured_page.jpg')
      }
    }, 'image/jpeg', 0.85)
  }
}

const scanMockPage = async () => {
  if (!selectedFixture.value || isUploading.value) return
  isUploading.value = true

  flashActive.value = true
  setTimeout(() => {
    flashActive.value = false
  }, 120)

  try {
    const formData = new FormData()
    formData.append('sessionId', props.sessionId)
    formData.append('fixtureName', selectedFixture.value)
    
    const dummyBlob = new Blob(['dummy'], { type: 'image/jpeg' })
    formData.append('image', dummyBlob, 'mock_image.jpg')

    const host = window.location.hostname
    const response = await fetch(`http://${host}:3000/api/upload`, {
      method: 'POST',
      body: formData
    })

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.statusText}`)
    }
  } catch (err) {
    console.error('Mock scan failed:', err)
  } finally {
    isUploading.value = false
  }
}

const uploadImage = async (blob: Blob, filename: string) => {
  isUploading.value = true
  try {
    const formData = new FormData()
    formData.append('sessionId', props.sessionId)
    formData.append('image', blob, filename)

    const host = window.location.hostname
    const response = await fetch(`http://${host}:3000/api/upload`, {
      method: 'POST',
      body: formData
    })

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.statusText}`)
    }
  } catch (err) {
    console.error('Image upload failed:', err)
  } finally {
    isUploading.value = false
  }
}

onMounted(() => {
  initCamera()
})

onBeforeUnmount(() => {
  stopCamera()
})
</script>

<style scoped>
.camera-preview-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 1rem;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: rgba(15, 23, 42, 0.6);
  backdrop-filter: blur(16px);
  position: relative;
  overflow: hidden;
}

.panel-header {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
  padding: 0 0.25rem;
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.status-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background-color: #ef4444; /* rose-500 */
}
.status-dot.connected {
  background-color: #10b981; /* emerald-500 */
  box-shadow: 0 0 8px #10b981;
}

.status-text {
  font-size: 0.625rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #94a3b8;
}

.session-tag {
  font-size: 0.625rem;
  font-weight: 700;
  color: #94a3b8;
}

.session-id {
  color: #818cf8;
  font-weight: 800;
}

.video-viewport {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.05);
  background-color: #030712;
  display: flex;
  align-items: center;
  justify-content: center;
}

.video-element {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: opacity 0.3s;
}
.video-element.dimmed {
  opacity: 0.4;
}

.viewport-borders {
  position: absolute;
  inset: 0;
  pointer-events: none;
  border: 16px solid rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
}

.target-box {
  width: 90%;
  height: 85%;
  border: 1px dashed rgba(255, 255, 255, 0.15);
  border-radius: 8px;
  position: relative;
  transition: all 0.3s;
}
.target-box.moving {
  border-color: #f59e0b;
  background-color: rgba(245, 158, 11, 0.04);
  transform: scale(1.02);
}
.target-box.stabilizing {
  border-color: #6366f1;
  background-color: rgba(99, 102, 241, 0.04);
}

.corner {
  position: absolute;
  width: 0.75rem;
  height: 0.75rem;
  transition: border-color 0.3s;
}
.corner-tl {
  top: -1px;
  left: -1px;
  border-top: 2px solid;
  border-left: 2px solid;
}
.corner-tr {
  top: -1px;
  right: -1px;
  border-top: 2px solid;
  border-right: 2px solid;
}
.corner-bl {
  bottom: -1px;
  left: -1px;
  border-bottom: 2px solid;
  border-left: 2px solid;
}
.corner-br {
  bottom: -1px;
  right: -1px;
  border-bottom: 2px solid;
  border-right: 2px solid;
}

.accent-idle {
  border-color: #64748b; /* slate-500 */
}
.accent-moving {
  border-color: #f59e0b; /* amber-500 */
}
.accent-stabilizing {
  border-color: #6366f1; /* indigo-500 */
}

.shutter-flash {
  position: absolute;
  inset: 0;
  background-color: white;
  opacity: 0;
  transition: opacity 0.075s;
  pointer-events: none;
}
.shutter-flash.flash-active {
  opacity: 1;
  transition: none;
}

.camera-fallback {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background-color: #030712;
  padding: 1rem;
  text-align: center;
}

.fallback-icon {
  color: #475569;
  margin-bottom: 0.75rem;
}

.fallback-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: #d1d5db;
}

.fallback-desc {
  font-size: 0.625rem;
  color: #64748b;
  max-width: 250px;
  margin-top: 0.25rem;
}

.btn-activate {
  margin-top: 0.75rem;
  padding: 0.4rem 1rem;
  background-color: #6366f1;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 0.625rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: background-color 0.2s;
}
.btn-activate:hover {
  background-color: #4f46e5;
}

.hud-overlay {
  position: absolute;
  bottom: 0.75rem;
  left: 0.75rem;
  right: 0.75rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: rgba(3, 7, 18, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 8px;
  padding: 0.4rem 0.75rem;
  pointer-events: none;
}

.hud-left, .hud-right {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.hud-label {
  font-size: 0.55rem;
  font-weight: 700;
  color: #94a3b8;
  text-transform: uppercase;
}

.hud-value {
  font-size: 0.65rem;
  font-weight: 600;
  color: white;
}

.hud-value-metric {
  font-size: 0.65rem;
  font-weight: 700;
  color: #10b981; /* green */
}
.hud-value-metric.hud-metric-moving {
  color: #f59e0b;
}

.stability-progress-bar {
  position: absolute;
  top: 0;
  left: 0;
  height: 3px;
  background-color: #6366f1;
  transition: width 0.1s linear;
}

.upload-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background-color: rgba(0, 0, 0, 0.65);
}

.spinner {
  width: 1.5rem;
  height: 1.5rem;
  border: 2px solid #6366f1;
  border-top-color: transparent;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  margin-bottom: 0.5rem;
}

.upload-text {
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #a5b4fc;
}

.simulator-panel {
  width: 100%;
  margin-top: 0.75rem;
  padding: 0.75rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  background-color: rgba(3, 7, 18, 0.4);
}

.simulator-title {
  font-size: 0.55rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #64748b;
  margin-bottom: 0.5rem;
}

.simulator-controls {
  display: flex;
  gap: 0.5rem;
}

.select-mock {
  flex: 1;
  padding: 0.4rem 0.6rem;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #0f172a;
  font-size: 0.7rem;
  color: #e2e8f0;
  outline: none;
}
.select-mock:focus {
  border-color: #6366f1;
}

.btn-scan {
  padding: 0.4rem 1rem;
  background-color: #6366f1;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 0.7rem;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.2s;
}
.btn-scan:hover:not(:disabled) {
  background-color: #4f46e5;
}
.btn-scan:disabled {
  background-color: #1e293b;
  color: #64748b;
  cursor: not-allowed;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
