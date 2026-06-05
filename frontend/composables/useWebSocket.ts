import { ref } from 'vue'

const isConnected = ref(false)
const scannedBooks = ref<any[]>([])
const currentBook = ref<any>({
  pages: [],
  draftMetadata: {}
})
const activeSessionId = ref('default-session')
let socket: WebSocket | null = null

export function useWebSocket() {
  const connect = (url: string = '') => {
    // Determine default WebSocket URL if none provided
    if (!url) {
      const isSecure = window.location.protocol === 'https:'
      url = `${isSecure ? 'wss:' : 'ws:'}//${window.location.hostname}:3000/api/stream`
    }

    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      return
    }

    try {
      socket = new WebSocket(url)

      socket.onopen = () => {
        isConnected.value = true
        console.log('Connected to book scanner WebSocket stream:', url)
        subscribe(activeSessionId.value)
      }

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          console.log('Received WebSocket message:', data)
          
          if (data.type === 'subscribed') {
            console.log(`Subscribed successfully to session: ${data.sessionId}`)
          } else if (data.type === 'page_scanned') {
            const page = data.metadata
            currentBook.value.pages.push(page)
            // Merge draft metadata as pages are scanned
            currentBook.value.draftMetadata = {
              ...currentBook.value.draftMetadata,
              ...page
            }
          } else if (data.type === 'session_finalized') {
            const book = data.book
            // Add to history
            scannedBooks.value.unshift(book)
            // Clear current book session draft
            currentBook.value = {
              pages: [],
              draftMetadata: {}
            }
          }
        } catch (err) {
          console.error('Error processing WebSocket message:', err)
        }
      }

      socket.onclose = () => {
        isConnected.value = false
        console.log('Disconnected from book scanner WebSocket stream')
        // Auto-reconnect after 3 seconds
        setTimeout(() => connect(url), 3000)
      }

      socket.onerror = (err) => {
        console.error('WebSocket error:', err)
      }
    } catch (e) {
      console.error('WebSocket connection failed:', e)
    }
  }

  const subscribe = (sessionId: string) => {
    activeSessionId.value = sessionId
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'subscribe', sessionId }))
    }
  }

  const clearScannedBooks = () => {
    scannedBooks.value = []
  }

  return {
    isConnected,
    scannedBooks,
    currentBook,
    activeSessionId,
    connect,
    subscribe,
    clearScannedBooks
  }
}
