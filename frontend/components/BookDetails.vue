<template>
  <div class="book-details-panel">
    <!-- Active selection state -->
    <div v-if="!book" class="no-selection-card">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="no-selection-icon">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
      </svg>
      <h3 class="no-selection-title">No Record Selected</h3>
      <p class="no-selection-desc">Select a book from the scanned archive to inspect its metadata and MARCXML records.</p>
    </div>

    <div v-else class="details-content">
      <!-- Title Header -->
      <div class="details-header">
        <div class="header-metadata">
          <span class="header-sub">Library Catalog Record</span>
          <h3 class="header-title">{{ book.title }}</h3>
          <p class="header-author">{{ book.author }}</p>
        </div>
        <div class="header-actions">
          <!-- Copy button -->
          <button 
            @click="copyRecord" 
            class="btn-action"
            title="Copy to clipboard"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m-5 4h5m-5 4h5m1-6h.01M18 16h.01"></path>
            </svg>
            <span class="btn-text">{{ copyStatus }}</span>
          </button>
          <!-- Download button -->
          <button 
            @click="downloadRecord" 
            class="btn-action-primary"
            title="Download MARCXML"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
            </svg>
            <span class="btn-text">Export</span>
          </button>
        </div>
      </div>

      <!-- Tabs Navigation -->
      <div class="tabs-nav">
        <button 
          v-for="tab in ['details', 'json', 'marcxml']" 
          :key="tab"
          @click="activeTab = tab"
          class="tab-btn"
          :class="{ 'tab-btn-active': activeTab === tab }"
        >
          {{ tab === 'details' ? 'Details' : tab === 'json' ? 'JSON' : 'MARCXML' }}
        </button>
      </div>

      <!-- Tab Content area -->
      <div class="tab-content">
        <!-- Details View -->
        <div v-if="activeTab === 'details'" class="details-tab-layout">
          <!-- Main Details -->
          <div class="details-grid">
            <div class="detail-group">
              <div class="group-label">Book Title</div>
              <div class="group-value">{{ book.title }}</div>
            </div>
            <div class="detail-group">
              <div class="group-label">Author / Creator</div>
              <div class="group-value">{{ book.author }}</div>
            </div>
            <div class="detail-group">
              <div class="group-label">Publisher</div>
              <div class="group-value">{{ book.publisher }}</div>
            </div>
            <div class="detail-group">
              <div class="group-label">Year of Publication</div>
              <div class="group-value">{{ book.year }}</div>
            </div>
            <div class="detail-group group-fullwidth">
              <div class="group-label">ISBN (International Standard Book Number)</div>
              <div class="group-value group-value-isbn select-all">{{ book.isbn }}</div>
            </div>
          </div>

          <!-- Catalog Metadata Fields Summary -->
          <div class="fields-summary">
            <h4 class="summary-title">MARC Field Breakdown</h4>
            <table class="summary-table">
              <thead>
                <tr class="table-head">
                  <th class="th-tag">Tag</th>
                  <th class="th-ind">Ind</th>
                  <th class="th-value">Value</th>
                </tr>
              </thead>
              <tbody>
                <tr class="table-row">
                  <td class="table-tag">020</td>
                  <td class="table-ind">_ _</td>
                  <td class="table-subfield">
                    <span class="subfield-code">$$a</span> <span class="subfield-val">{{ book.isbn }}</span>
                  </td>
                </tr>
                <tr class="table-row">
                  <td class="table-tag">100</td>
                  <td class="table-ind">1 _</td>
                  <td class="table-subfield">
                    <span class="subfield-code">$$a</span> <span class="subfield-val">{{ book.author }}</span>
                  </td>
                </tr>
                <tr class="table-row">
                  <td class="table-tag">245</td>
                  <td class="table-ind">1 0</td>
                  <td class="table-subfield">
                    <span class="subfield-code">$$a</span> <span class="subfield-val">{{ book.title }}</span>
                  </td>
                </tr>
                <tr class="table-row">
                  <td class="table-tag">264</td>
                  <td class="table-ind">_ 1</td>
                  <td class="table-subfield">
                    <span class="subfield-code">$$b</span> <span class="subfield-val">{{ book.publisher }}</span>
                    <span class="subfield-code spacing-left">$$c</span> <span class="subfield-val">{{ book.year }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Raw JSON View -->
        <div v-else-if="activeTab === 'json'" class="code-viewport-container">
          <pre class="raw-code select-all">{{ typeof book.json === 'string' ? book.json : JSON.stringify(book, null, 2) }}</pre>
        </div>

        <!-- MARCXML View -->
        <div v-else-if="activeTab === 'marcxml'" class="code-viewport-container">
          <pre class="raw-code select-all">{{ formatXml(book.marcxml) }}</pre>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps({
  book: {
    type: Object,
    default: null
  }
})

const activeTab = ref('details')
const copyStatus = ref('Copy')

watch(() => props.book, () => {
  activeTab.value = 'details'
  copyStatus.value = 'Copy'
})

const formatXml = (xmlStr: string) => {
  if (!xmlStr) return ''
  let formatted = '';
  let reg = /(>)(<)(\/*)/g;
  xmlStr = xmlStr.replace(reg, '$1\r\n$2$3');
  let pad = 0;
  xmlStr.split('\r\n').forEach((node) => {
    let indent = 0;
    if (node.match(/.+<\/\w[^>]*>$/)) {
      indent = 0;
    } else if (node.match(/^<\/\w/)) {
      if (pad !== 0) {
        pad -= 1;
      }
    } else if (node.match(/^<\w[^>]*[^\/]>.*$/)) {
      indent = 1;
    } else {
      indent = 0;
    }

    let padding = '';
    for (let i = 0; i < pad; i++) {
      padding += '  ';
    }
    formatted += padding + node + '\r\n';
    pad += indent;
  });
  return formatted.trim();
}

const copyRecord = async () => {
  if (!props.book) return
  
  const textToCopy = activeTab.value === 'json' 
    ? (typeof props.book.json === 'string' ? props.book.json : JSON.stringify(props.book, null, 2))
    : activeTab.value === 'marcxml' 
      ? formatXml(props.book.marcxml)
      : `Title: ${props.book.title}\nAuthor: ${props.book.author}\nPublisher: ${props.book.publisher}\nYear: ${props.book.year}\nISBN: ${props.book.isbn}`

  try {
    await navigator.clipboard.writeText(textToCopy)
    copyStatus.value = 'Copied!'
    setTimeout(() => {
      copyStatus.value = 'Copy'
    }, 2000)
  } catch (err) {
    console.error('Failed to copy to clipboard:', err)
  }
}

const downloadRecord = () => {
  if (!props.book) return
  
  const isXml = activeTab.value === 'marcxml' || activeTab.value === 'details'
  const text = isXml ? formatXml(props.book.marcxml) : (typeof props.book.json === 'string' ? props.book.json : JSON.stringify(props.book, null, 2))
  const filename = `${props.book.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_marc.${isXml ? 'xml' : 'json'}`
  const mime = isXml ? 'application/xml' : 'application/json'

  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.book-details-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: rgba(15, 23, 42, 0.6);
  backdrop-filter: blur(16px);
  padding: 1rem;
  overflow: hidden;
}

.no-selection-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 1.5rem;
}

.no-selection-icon {
  color: #334155;
  margin-bottom: 0.75rem;
}

.no-selection-title {
  font-size: 0.75rem;
  font-weight: 700;
  color: #64748b;
}

.no-selection-desc {
  font-size: 0.65rem;
  color: #475569;
  max-width: 250px;
  margin-top: 0.25rem;
  line-height: 1.4;
}

.details-content {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.details-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  padding-bottom: 0.75rem;
  margin-bottom: 0.75rem;
  flex-shrink: 0;
}

.header-metadata {
  min-width: 0;
  flex: 1;
  padding-right: 0.5rem;
}

.header-sub {
  font-size: 0.55rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #818cf8;
}

.header-title {
  font-size: 0.85rem;
  font-weight: 800;
  color: white;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 0.125rem;
}

.header-author {
  font-size: 0.7rem;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 0.125rem;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
}

.btn-action, .btn-action-primary {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.4rem 0.65rem;
  border-radius: 8px;
  font-size: 0.625rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-action {
  background-color: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #cbd5e1;
}
.btn-action:hover {
  background-color: rgba(255, 255, 255, 0.08);
  color: white;
}

.btn-action-primary {
  background-color: #4f46e5;
  border: 1px solid #6366f1;
  color: white;
}
.btn-action-primary:hover {
  background-color: #4338ca;
}

.btn-text {
  padding: 0 0.1rem;
}

.tabs-nav {
  display: flex;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  margin-bottom: 0.75rem;
  flex-shrink: 0;
}

.tab-btn {
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  padding: 0.5rem 1rem;
  font-size: 0.65rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #64748b;
  cursor: pointer;
  transition: all 0.2s;
}
.tab-btn:hover {
  color: #cbd5e1;
}
.tab-btn-active {
  border-bottom-color: #6366f1;
  color: #818cf8 !important;
}

.tab-content {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.details-tab-layout {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.details-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
}

@media (min-width: 640px) {
  .details-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.detail-group {
  padding: 0.6rem 0.75rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.04);
  background-color: rgba(3, 7, 18, 0.2);
}

.group-fullwidth {
  grid-column: 1 / -1;
}

.group-label {
  font-size: 0.55rem;
  font-weight: 800;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.group-value {
  font-size: 0.7rem;
  font-weight: 600;
  color: #e2e8f0;
  margin-top: 0.25rem;
}

.group-value-isbn {
  color: #a5b4fc;
  font-family: monospace;
}

.fields-summary {
  padding: 0.75rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.04);
  background-color: rgba(3, 7, 18, 0.1);
}

.summary-title {
  font-size: 0.6rem;
  font-weight: 800;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin-bottom: 0.5rem;
}

.summary-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.65rem;
}

.table-head {
  text-align: left;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.table-head th {
  padding-bottom: 0.4rem;
  font-size: 0.55rem;
  font-weight: 700;
  color: #475569;
  text-transform: uppercase;
}

.th-tag { width: 40px; }
.th-ind { width: 40px; }

.table-row {
  border-bottom: 1px solid rgba(255, 255, 255, 0.03);
}
.table-row:hover {
  background-color: rgba(255, 255, 255, 0.01);
}

.table-tag {
  padding: 0.4rem 0;
  font-family: monospace;
  font-weight: 700;
  color: #818cf8;
}

.table-ind {
  padding: 0.4rem 0;
  font-family: monospace;
  color: #475569;
}

.table-subfield {
  padding: 0.4rem 0;
  color: #e2e8f0;
}

.subfield-code {
  color: #64748b;
  font-weight: 700;
}

.subfield-val {
  font-weight: 500;
}

.spacing-left {
  margin-left: 0.5rem;
}

.code-viewport-container {
  height: 100%;
  display: flex;
}

.raw-code {
  flex: 1;
  width: 100%;
  background-color: #030712;
  padding: 0.75rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  color: #cbd5e1;
  font-family: monospace;
  font-size: 0.65rem;
  line-height: 1.5;
  overflow: auto;
  white-space: pre-wrap;
}

.raw-code::-webkit-scrollbar {
  width: 5px;
  height: 5px;
}
.raw-code::-webkit-scrollbar-track {
  background: transparent;
}
.raw-code::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
}
</style>
