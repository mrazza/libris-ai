# Libris AI: Hands-Free Library Scanner & Cataloging System

Libris AI is a zero-touch, automated library cataloging system. It uses a camera feed (desktop or mobile) to scan book pages, automatically detects when the page is held steady (hands-free motion detection), sends high-resolution snapshots to the Google Gemini API for classification and metadata extraction, segment books automatically, and streams MARCXML and JSON records in real-time.

## System Architecture

```mermaid
graph TD
    A[Camera Feed / Mobile Device] -->|Local Frame Motion Analysis| B(Auto-Capture on Stability)
    B -->|Upload Image POST| C[Express Backend Server]
    C -->|Image Data| D[Google Gemini 3 Flash API]
    D -->|Classified Page Type & Metadata| E[Session & Segmentation Manager]
    E -->|On Cover / New ISBN| F(Finalize Previous Book)
    E -->|Real-time Events| G[WebSocket Stream]
    F -->|Generate MARCXML & JSON| G
    G -->|Updates / Records| H[Nuxt 3 Frontend Dashboard]
```

- **Frontend**: Nuxt.js (Vue 3, Vanilla CSS, Outfit/Space Grotesk typography) displaying a split-screen dashboard (camera preview on left, scanned stream/inspectors on right).
- **Backend**: Node.js/TypeScript (Express, WebSockets `ws`, Multer) to receive JPEG uploads, orchestrate book session states, and output standard catalog formats.
- **AI Integration**: Google Gemini 3 Flash Preview (`gemini-3-flash-preview`) API for layout-aware classification (Cover, Copyright, Title, Table of Contents, Back Cover, or Content) and bibliographic metadata extraction.
- **Export Formats**: Standard library MARCXML (conforming to Library of Congress guidelines) and structured JSON.

---

## Key Features

1. **Hands-Free Capture**: Uses a pixel variance (Mean Absolute Difference) motion detector algorithm in the browser. When the operator holds a book page steady under the camera for 1.5 seconds, a high-resolution snapshot is captured and uploaded automatically.
2. **Automated Segmentation**: Automatically detects when a new book starts (e.g. scanning a new `Cover` page, or when the extracted Title/ISBN changes) to finalize the active book, compile its MARCXML/JSON, and initiate a new session.
3. **Responsive Split-Screen Dashboard**: Shows a camera feed with stability indicator bars, alongside a streaming log of active scans and editable book details.
4. **Bypassing Secure Contexts**: Works smoothly on mobile devices on your local network using USB Port Forwarding to bypass `getUserMedia` HTTPS restrictions.

---

## Project Structure

```
book_scanner/
├── backend/          # Node.js + Express + WebSockets + Gemini API
│   ├── src/          # TypeScript source files
│   └── uploads/      # Temporary storage for captured files
├── frontend/         # Nuxt.js + Vue 3 client application
│   ├── components/   # Dashboard widgets (CameraPreview, BookDetails, BookList)
│   └── composables/  # Camera motion and WebSocket managers
└── e2e/              # Automated E2E integration test suite
```

---

## Setup & Running Guide

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)
- A Google Gemini API Key (Get one from [Google AI Studio](https://aistudio.google.com/))

### 2. Configure the Backend
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create or open the `.env` file:
   ```env
   PORT=3000
   GEMINI_API_KEY=your_actual_gemini_api_key_here
   GEMINI_MODEL=gemini-3-flash-preview
   ```
3. Install dependencies and build the server:
   ```bash
   npm install
   npm run build
   ```
4. Start the server:
   ```bash
   # Start in production mode
   npm start
   
   # Or run with hot reload for development
   npm run dev
   ```

### 3. Configure and Start the Frontend
1. Navigate to the frontend directory:
   ```bash
   cd ../frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
   The client will boot up and usually be accessible at `http://localhost:3001/`.

---

## Mobile Camera Usage (USB Port Forwarding)

Mobile browsers require a Secure Context (HTTPS or localhost) to access `getUserMedia` camera APIs. To use your phone's camera over a local network:
1. Connect your phone to your computer via USB with **USB Debugging** enabled.
2. Open Chrome on your desktop and go to `chrome://inspect`.
3. Configure Port Forwarding:
   - Map port `3001` to `localhost:3001` (frontend)
   - Map port `3000` to `localhost:3000` (backend)
4. Open `http://localhost:3001` in Chrome on your mobile device. The phone will treat the connection as `localhost`, allowing full access to the camera feed.
