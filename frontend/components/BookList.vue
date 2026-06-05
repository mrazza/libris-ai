<template>
  <div class="book-list-container">
    <!-- Header -->
    <div class="list-header">
      <h2 class="header-title">Scanned Archive</h2>
      <span class="badge-count">{{ scannedBooks.length }} Books</span>
    </div>

    <!-- Scrollable Stream -->
    <div class="list-scroll">
      <!-- Active Scanning Session (Draft) -->
      <div 
        v-if="currentBook && currentBook.pages && currentBook.pages.length > 0" 
        class="draft-card"
      >
        <div class="draft-cover">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spinner-icon">
            <path d="M12 4v1m0 14v1m8-9h-1m-10 0H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M16.243 17.657l.707.707M6.343 6.343l.707-.707"></path>
          </svg>
          <span class="draft-tag">Draft</span>
        </div>
        <div class="draft-details">
          <div class="draft-indicator-text">Active Scan Session</div>
          <h4 class="draft-title">
            {{ currentBook.draftMetadata.title || 'Detecting book details...' }}
          </h4>
          <p class="draft-author">
            {{ currentBook.draftMetadata.author || 'Awaiting pages...' }}
          </p>
          <div class="draft-badge-row">
            <span class="draft-badge">
              {{ currentBook.pages.length }} page(s) scanned
            </span>
          </div>
        </div>
      </div>

      <!-- Empty State -->
      <div v-if="scannedBooks.length === 0 && (!currentBook || !currentBook.pages || currentBook.pages.length === 0)" class="empty-state">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="empty-icon">
          <path d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path>
        </svg>
        <div class="empty-title">No books scanned yet</div>
        <p class="empty-desc">Start scanning pages via webcam or click "Scan Mock Page" to begin the automation pipeline.</p>
      </div>

      <!-- Finalized Books List -->
      <div 
        v-for="(book, index) in scannedBooks" 
        :key="book.isbn + '-' + index"
        @click="$emit('selectBook', book)"
        class="book-card"
        :class="{ 'selected-card': selectedBook && selectedBook.isbn === book.isbn }"
      >
        <!-- Mock Book Cover (CSS generated unique color scheme) -->
        <div 
          class="book-cover"
          :style="{ background: getBookCoverBackground(book.title) }"
        >
          <div class="book-cover-title">{{ book.title }}</div>
          <div class="book-cover-author">{{ book.author }}</div>
        </div>

        <!-- Book Details -->
        <div class="book-details">
          <div class="book-details-header">
            <h4 class="book-title">
              {{ book.title }}
            </h4>
            <p class="book-author-text">
              {{ book.author }}
            </p>
          </div>
          <div class="book-footer">
            <span class="book-isbn">ISBN: {{ book.isbn }}</span>
            <span class="book-year">
              {{ book.year }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useWebSocket } from '~/composables/useWebSocket'

defineProps({
  selectedBook: {
    type: Object,
    default: null
  }
})

defineEmits(['selectBook'])

const { scannedBooks, currentBook } = useWebSocket()

// Generate unique, clean linear gradient backgrounds based on book title hash
const getBookCoverBackground = (title: string) => {
  if (!title) return 'linear-gradient(135deg, #3b82f6, #1e3a8a)'
  
  let hash = 0
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash)
  }
  
  const colors = [
    ['#6366f1', '#312e81'], // Indigo
    ['#10b981', '#064e3b'], // Emerald
    ['#ef4444', '#7f1d1d'], // Red
    ['#f59e0b', '#78350f'], // Amber
    ['#ec4899', '#701a75'], // Pink
    ['#8b5cf6', '#4c1d95'], // Purple
    ['#3b82f6', '#1e3a8a']  // Blue
  ]
  
  const index = Math.abs(hash) % colors.length
  return `linear-gradient(135deg, ${colors[index][0]}, ${colors[index][1]})`
}
</script>

<style scoped>
.book-list-container {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.list-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.header-title {
  font-size: 0.75rem;
  font-weight: 800;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.1em;
}

.badge-count {
  padding: 0.15rem 0.5rem;
  border-radius: 9999px;
  background-color: rgba(99, 102, 241, 0.1);
  border: 1px solid rgba(99, 102, 241, 0.2);
  font-size: 0.625rem;
  font-weight: 700;
  color: #818cf8;
}

.list-scroll {
  flex: 1;
  overflow-y: auto;
  padding-right: 0.25rem;
}

.list-scroll > * + * {
  margin-top: 0.75rem;
}

.draft-card {
  border: 1px solid rgba(245, 158, 11, 0.3);
  background-color: rgba(245, 158, 11, 0.05);
  border-radius: 12px;
  padding: 0.75rem;
  display: flex;
  gap: 0.75rem;
  position: relative;
  overflow: hidden;
  animation: pulse 2s infinite;
}

.draft-cover {
  width: 3rem;
  height: 4rem;
  border-radius: 6px;
  background-color: rgba(245, 158, 11, 0.15);
  border: 1px dashed rgba(245, 158, 11, 0.3);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #f59e0b;
  flex-shrink: 0;
}

.spinner-icon {
  animation: spin 1s linear infinite;
}

.draft-tag {
  font-size: 0.5rem;
  font-weight: 800;
  text-transform: uppercase;
  margin-top: 0.35rem;
  letter-spacing: 0.05em;
}

.draft-details {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.draft-indicator-text {
  font-size: 0.55rem;
  font-weight: 800;
  color: #f59e0b;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.draft-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: #f1f5f9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 0.125rem;
}

.draft-author {
  font-size: 0.65rem;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.draft-badge-row {
  margin-top: 0.35rem;
}

.draft-badge {
  font-size: 0.55rem;
  font-weight: 600;
  padding: 0.15rem 0.35rem;
  border-radius: 4px;
  background-color: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.2);
  color: #f59e0b;
}

.empty-state {
  height: 200px;
  border: 1px dashed rgba(255, 255, 255, 0.05);
  background-color: rgba(3, 7, 18, 0.2);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  text-align: center;
}

.empty-icon {
  color: #334155;
  margin-bottom: 0.5rem;
}

.empty-title {
  font-size: 0.7rem;
  font-weight: 700;
  color: #64748b;
}

.empty-desc {
  font-size: 0.6rem;
  color: #475569;
  margin-top: 0.25rem;
  max-width: 260px;
  line-height: 1.4;
}

.book-card {
  border: 1px solid rgba(255, 255, 255, 0.05);
  background-color: rgba(15, 23, 42, 0.4);
  border-radius: 12px;
  padding: 0.75rem;
  display: flex;
  gap: 0.75rem;
  cursor: pointer;
  transition: transform 0.2s, border-color 0.2s, background-color 0.2s;
}
.book-card:hover {
  transform: translateY(-1px);
  border-color: rgba(255, 255, 255, 0.1);
  background-color: rgba(15, 23, 42, 0.7);
}

.selected-card {
  border-color: rgba(99, 102, 241, 0.4) !important;
  background-color: rgba(99, 102, 241, 0.08) !important;
  box-shadow: 0 4px 12px rgba(99, 102, 241, 0.15);
}

.book-cover {
  width: 3rem;
  height: 4rem;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  padding: 0.25rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.3);
  flex-shrink: 0;
  overflow: hidden;
}

.book-cover-title {
  font-size: 0.35rem;
  font-weight: 800;
  color: rgba(255, 255, 255, 0.9);
  line-height: 1.1;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-all;
}

.book-cover-author {
  font-size: 0.3rem;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.6);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-details {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.book-details-header {
  min-width: 0;
}

.book-title {
  font-size: 0.75rem;
  font-weight: 700;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-author-text {
  font-size: 0.65rem;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 0.125rem;
}

.book-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.6rem;
  color: #475569;
  margin-top: 0.5rem;
}

.book-isbn {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding-right: 0.5rem;
}

.book-year {
  flex-shrink: 0;
  font-weight: 600;
  padding: 0.1rem 0.3rem;
  border-radius: 4px;
  background-color: rgba(255, 255, 255, 0.04);
  color: #64748b;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
</style>
