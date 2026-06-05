import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import cors from 'cors';
import multer from 'multer';
import dotenv from 'dotenv';
import fs from 'fs';
import { analyzePageImage } from './gemini';
import { processPageMetadata, finalizeSession } from './segmentation';
import { generateMARCXML, generateJSON } from './marc';

dotenv.config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

app.use(cors());
app.use(express.json());
app.use(express.raw({ type: 'image/*', limit: '10mb' }));

const upload = multer({ dest: 'uploads/' });

// In-memory session task queues to prevent race conditions on concurrent uploads
const sessionQueues = new Map<string, Promise<any>>();

function queueRequest(sessionId: string, fn: () => Promise<any>): Promise<any> {
  const currentPromise = sessionQueues.get(sessionId) || Promise.resolve();
  const nextPromise = currentPromise.then(fn).catch(err => {
    console.error(`Error in queue execution for session ${sessionId}:`, err);
  });
  sessionQueues.set(sessionId, nextPromise);
  return nextPromise;
}

// Track subscribers grouped by active sessionId
const sessionSubscribers = new Map<string, Set<WebSocket>>();

app.post('/api/upload', upload.single('image'), async (req, res) => {
  let file = req.file;
  if (!file && Buffer.isBuffer(req.body) && req.headers['content-type']?.startsWith('image/')) {
    const filename = `raw-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    const tempFilePath = `uploads/${filename}`;
    if (!fs.existsSync('uploads')) {
      fs.mkdirSync('uploads');
    }
    fs.writeFileSync(tempFilePath, req.body);
    file = {
      fieldname: 'image',
      originalname: 'image.png',
      encoding: '7bit',
      mimetype: req.headers['content-type'],
      destination: 'uploads/',
      filename: filename,
      path: tempFilePath,
      size: req.body.length
    } as any;
  }

  if (!file) {
    res.status(400).json({ success: false, error: 'No image uploaded' });
    return;
  }

  console.log(`Received page image upload: ${file.filename}`);
  
  const sessionId = (req.body.sessionId as string) || 'default-session';

  await queueRequest(sessionId, async () => {
    try {
      const imageBuffer = fs.readFileSync(file.path);
      const pageMeta = await analyzePageImage(
        imageBuffer,
        req.body.fixtureName,
        req.body.mockMetadata,
        file.originalname
      );
      
      const { session, finalizedBook } = await processPageMetadata(sessionId, pageMeta);
      
      broadcastEvent(sessionId, {
        type: 'page_scanned',
        metadata: pageMeta
      });

      if (finalizedBook) {
        const marcxml = generateMARCXML(finalizedBook);
        const json = generateJSON(finalizedBook);
        broadcastEvent(sessionId, {
          type: 'session_finalized',
          book: {
            ...finalizedBook,
            marcxml,
            json
          }
        });
      }
    } catch (err) {
      console.error('Error handling page upload pipeline:', err);
    } finally {
      // Clean up temporary file always
      fs.unlink(file.path, (err) => {
        if (err) console.error('Error deleting temporary upload file:', err);
      });
    }
  });

  res.status(200).json({ success: true, pageId: file.filename });
});

// Explicit session finalization endpoint to handle the last scanned book
app.post('/api/session/finalize', async (req, res) => {
  const sessionId = (req.body.sessionId as string) || 'default-session';
  try {
    const finalizedBook = await finalizeSession(sessionId);
    if (finalizedBook) {
      const marcxml = generateMARCXML(finalizedBook);
      const json = generateJSON(finalizedBook);
      broadcastEvent(sessionId, {
        type: 'session_finalized',
        book: {
          ...finalizedBook,
          marcxml,
          json
        }
      });
      res.status(200).json({ success: true, finalized: true });
    } else {
      res.status(200).json({ success: true, finalized: false, message: 'No active pages to finalize' });
    }
  } catch (err) {
    console.error('Error finalising session:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

server.on('upgrade', (request, socket, head) => {
  if (request.url?.startsWith('/api/stream')) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

wss.on('connection', (ws: WebSocket) => {
  console.log('Client connected to WebSocket stream');
  let currentSessionId: string | null = null;

  // Use raw data as input to avoid compilation type mismatch with different ws typings
  ws.on('message', (data: any) => {
    try {
      const message = data.toString();
      const parsed = JSON.parse(message);
      if (parsed.type === 'subscribe') {
        const newSessionId = parsed.sessionId;
        
        // Remove from old session subscription if any
        if (currentSessionId) {
          sessionSubscribers.get(currentSessionId)?.delete(ws);
        }
        
        currentSessionId = newSessionId;
        if (!sessionSubscribers.has(newSessionId)) {
          sessionSubscribers.set(newSessionId, newSet());
        }
        sessionSubscribers.get(newSessionId)!.add(ws);
        
        ws.send(JSON.stringify({ type: 'subscribed', sessionId: newSessionId }));
      }
    } catch (err) {
      console.error('Failed to parse incoming WebSocket frame:', err);
    }
  });

  ws.on('close', () => {
    if (currentSessionId) {
      sessionSubscribers.get(currentSessionId)?.delete(ws);
    }
    console.log('Client disconnected from stream');
  });
});

function newSet(): Set<WebSocket> {
  return new Set<WebSocket>();
}

function broadcastEvent(sessionId: string, event: any) {
  const payload = JSON.stringify(event);
  const subscribers = sessionSubscribers.get(sessionId) || new Set<WebSocket>();

  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      // Check if this client has any active session subscription
      let hasSubscription = false;
      for (const clients of sessionSubscribers.values()) {
        if (clients.has(client)) {
          hasSubscription = true;
          break;
        }
      }

      if (subscribers.has(client) || !hasSubscription) {
        client.send(payload);
      }
    }
  }
}

export function startServer() {
  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}
