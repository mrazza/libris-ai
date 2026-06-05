<template>
  <div class="scanner-dashboard">
    <!-- Top Navigation Bar -->
    <header class="app-header">
      <div class="logo-area">
        <div class="logo-icon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="pulsing">
            <path d="M12 4v16m8-8H4"></path>
          </svg>
        </div>
        <div class="logo-text">
          <h1 class="app-title">Antigravity Book Scanner</h1>
          <span class="app-subtitle">Fluid Cataloging System</span>
        </div>
      </div>

      <div class="header-status">
        <span class="status-label">STATUS:</span>
        <span class="status-value" :class="{ 'online': isConnected, 'offline': !isConnected }">
          {{ isConnected ? 'ONLINE' : 'OFFLINE' }}
        </span>
      </div>
    </header>

    <!-- Main Content Layout -->
    <main class="dashboard-grid">
      <!-- Left Column: Camera, Session Controls -->
      <section class="left-panel">
        <!-- Session Settings Panel -->
        <div class="panel-card config-card">
          <h3 class="panel-section-title">Scan Configuration</h3>
          <div class="form-group">
            <label class="form-label">Session ID</label>
            <div class="input-action-group">
              <input 
                type="text" 
                v-model="sessionInput" 
                @change="updateSession"
                class="form-input font-mono"
                placeholder="Enter session identifier..."
              />
              <button @click="updateSession" class="btn-secondary">Apply</button>
            </div>
          </div>

          <!-- Motion Threshold Slider to filter noise -->
          <div class="form-group" style="margin-top: 0.85rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
              <label class="form-label">Motion Sensitivity Threshold</label>
              <span style="font-size: 0.65rem; color: #818cf8; font-weight: 700;">{{ motionThreshold }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="motionThreshold" 
              min="1.0" 
              max="10.0" 
              step="0.5"
              style="width: 100%; accent-color: #6366f1; cursor: pointer;"
            />
            <span style="font-size: 0.55rem; color: #475569; margin-top: 0.25rem; line-height: 1.3;">
              Increase if camera sensor noise triggers motion false-positives when empty.
            </span>
          </div>
        </div>

        <!-- Camera Viewport Widget -->
        <CameraPreview 
          :sessionId="activeSessionId" 
          :motionThreshold="motionThreshold"
          class="flex-grow-card" 
        />

        <!-- Control Action Panel -->
        <div class="panel-card action-card">
          <div class="action-row">
            <div class="action-info">
              <h4 class="action-title">Force Catalog Entry</h4>
              <p class="action-desc">Finalizes and streams the last scanned book immediately.</p>
            </div>
            <button 
              @click="manualFinalize" 
              :disabled="isFinalizing"
              class="btn-primary"
            >
              {{ isFinalizing ? 'Finalizing...' : 'Finalize Current Book' }}
            </button>
          </div>
        </div>
      </section>

      <!-- Right Column: Database Feed & Catalog Card Inspector -->
      <section class="right-panel">
        <!-- Book List Stream -->
        <div class="panel-card list-card">
          <BookList 
            :selectedBook="selectedBook" 
            @selectBook="selectBook" 
          />
        </div>

        <!-- Detail Inspector -->
        <div class="details-card">
          <BookDetails :book="selectedBook" />
        </div>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useWebSocket } from '~/composables/useWebSocket'

const { isConnected, connect, subscribe, activeSessionId } = useWebSocket()

const sessionInput = ref(activeSessionId.value)
const selectedBook = ref<any>(null)
const isFinalizing = ref(false)
const motionThreshold = ref(4.5) // Default threshold to ignore baseline camera sensor noise

const updateSession = () => {
  if (sessionInput.value.trim()) {
    subscribe(sessionInput.value.trim())
    selectedBook.value = null
  }
}

const selectBook = (book: any) => {
  selectedBook.value = book
}

const manualFinalize = async () => {
  if (isFinalizing.value) return
  isFinalizing.value = true
  
  try {
    const host = window.location.hostname
    const response = await fetch(`http://${host}:3000/api/session/finalize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sessionId: activeSessionId.value
      })
    })
    
    const data = await response.json()
    console.log('Manual finalize result:', data)
  } catch (err) {
    console.error('Failed to manually finalize session:', err)
  } finally {
    isFinalizing.value = false
  }
}

onMounted(() => {
  connect()
})
</script>

<style>
  @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&display=swap');
  
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  body {
    background-color: #090d16;
    color: #cbd5e1;
    font-family: 'Outfit', sans-serif;
  }

  /* Custom scrollbars */
  ::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  ::-webkit-scrollbar-track {
    background: rgba(255, 255, 255, 0.02);
    border-radius: 3px;
  }
  ::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.15);
    border-radius: 3px;
  }
  ::-webkit-scrollbar-thumb:hover {
    background: rgba(255, 255, 255, 0.25);
  }
</style>

<style scoped>
.scanner-dashboard {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background-color: rgba(6, 9, 17, 0.85);
  backdrop-filter: blur(12px);
  padding: 1rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  z-index: 50;
}

.logo-area {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.logo-icon {
  width: 2rem;
  height: 2rem;
  border-radius: 10px;
  background: linear-gradient(135deg, #6366f1, #8b5cf6);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px rgba(99, 102, 241, 0.25);
  color: white;
}

.logo-text {
  display: flex;
  flex-direction: column;
}

.app-title {
  font-family: 'Space Grotesk', sans-serif;
  font-size: 1.1rem;
  font-weight: 800;
  letter-spacing: -0.025em;
  background: linear-gradient(to right, #ffffff, #e2e8f0, #a5b4fc);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  line-height: 1.1;
}

.app-subtitle {
  font-size: 0.55rem;
  font-weight: 700;
  letter-spacing: 0.15em;
  color: #64748b;
  text-transform: uppercase;
  margin-top: 0.125rem;
}

.header-status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background-color: #0f172a;
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 8px;
  padding: 0.35rem 0.75rem;
  font-size: 0.65rem;
}

.status-label {
  font-weight: 700;
  color: #64748b;
}

.status-value {
  font-weight: 800;
}
.status-value.online {
  color: #10b981;
}
.status-value.offline {
  color: #f43f5e;
  animation: pulse 1.5s infinite;
}

.dashboard-grid {
  flex: 1;
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  padding: 1.5rem;
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
}

@media (min-width: 1024px) {
  .dashboard-grid {
    grid-template-columns: 5fr 7fr;
  }
}

.left-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.right-panel {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

@media (min-width: 768px) {
  .right-panel {
    grid-template-columns: 1fr 1fr;
  }
}

.panel-card {
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: rgba(15, 23, 42, 0.6);
  backdrop-filter: blur(16px);
  border-radius: 16px;
  padding: 1rem;
}

.config-card {
  display: flex;
  flex-direction: column;
}

.panel-section-title {
  font-size: 0.625rem;
  font-weight: 800;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin-bottom: 0.75rem;
}

.form-group {
  display: flex;
  flex-direction: column;
}

.form-label {
  font-size: 0.625rem;
  font-weight: 700;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.35rem;
}

.input-action-group {
  display: flex;
  gap: 0.5rem;
}

.form-input {
  flex: 1;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #030712;
  font-size: 0.75rem;
  color: white;
  font-weight: 600;
  outline: none;
  transition: border-color 0.2s;
}
.form-input:focus {
  border-color: #6366f1;
}

.btn-secondary {
  padding: 0.5rem 1rem;
  background-color: #1e293b;
  border: 1px solid rgba(255, 255, 255, 0.05);
  color: white;
  border-radius: 8px;
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.2s;
}
.btn-secondary:hover {
  background-color: #334155;
}

.flex-grow-card {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.action-card {
  display: flex;
  flex-direction: column;
}

.action-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.action-info {
  min-width: 0;
}

.action-title {
  font-size: 0.75rem;
  font-weight: 700;
  color: #f1f5f9;
}

.action-desc {
  font-size: 0.625rem;
  color: #64748b;
  margin-top: 0.125rem;
}

.btn-primary {
  padding: 0.65rem 1.25rem;
  background: linear-gradient(to right, #059669, #0d9488);
  border: none;
  color: white;
  border-radius: 10px;
  font-size: 0.7rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(16, 185, 129, 0.1);
  transition: opacity 0.2s, transform 0.2s;
}
.btn-primary:hover:not(:disabled) {
  opacity: 0.9;
  transform: translateY(-1px);
}
.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.list-card {
  display: flex;
  flex-direction: column;
  min-height: 400px;
}

.details-card {
  min-height: 400px;
}

.pulsing {
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
</style>
