import path from 'path';
import fs from 'fs';
import axios from 'axios';
import { ClientWebSocketSim, uploadFixtureImage } from '../harness/clientSim';
import { startServerProcess, stopServerProcess } from '../harness/serverControl';

const PORT = 3004;
const FIXTURE_DIR = path.resolve(__dirname, '../../fixtures');

describe('Tier 4: Real-World Workloads & Performance', () => {
  beforeAll(async () => {
    await startServerProcess(PORT);
  });

  afterAll(async () => {
    await stopServerProcess();
  });

  test('T4.1: Sustained rapid uploads (simulating fast-scanning operator)', async () => {
    const sessionId = 'session-t4-1';
    const uploadPromises = [];
    
    // Upload 10 page images in rapid succession
    for (let i = 0; i < 10; i++) {
      const pageFile = i === 0 ? 'book_1_cover.png' : 'book_1_page1.png';
      uploadPromises.push(
        uploadFixtureImage(PORT, path.join(FIXTURE_DIR, pageFile), { sessionId })
      );
    }

    const results = await Promise.all(uploadPromises);
    for (const res of results) {
      expect(res.success).toBe(true);
      expect(res.pageId).toBeDefined();
    }
  });

  test('T4.2: Large document scanning (50+ content pages in a single session)', async () => {
    const ws = new ClientWebSocketSim(PORT);
    await ws.connect();
    ws.subscribe('session-t4-2');

    const sessionId = 'session-t4-2';

    // 1. Upload Cover
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });

    // 2. Upload 50 content pages
    const contentUploads = [];
    for (let i = 0; i < 50; i++) {
      contentUploads.push(
        uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_page1.png'), { sessionId })
      );
    }
    await Promise.all(contentUploads);

    // 3. Finalize with a new Cover
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });

    const finalEvent = await ws.waitForEvent('session_finalized', 5000);
    expect(finalEvent.book.title).toBe('The Pragmatic Programmer');
    expect(ws.pageScannedEvents.length).toBe(52); // Cover + 50 content + Cover2
    ws.close();
  });

  test('T4.3: Concurrency of multiple mock clients uploading and streaming simultaneously', async () => {
    const numClients = 5;
    const wsClients: ClientWebSocketSim[] = [];
    const connectPromises = [];

    for (let i = 0; i < numClients; i++) {
      const ws = new ClientWebSocketSim(PORT);
      wsClients.push(ws);
      connectPromises.push((async () => {
        await ws.connect();
        ws.subscribe(`session-t4-3-${i}`);
      })());
    }
    await Promise.all(connectPromises);

    // Upload pages in parallel for all clients
    const uploadPromises = [];
    for (let i = 0; i < numClients; i++) {
      const sessionId = `session-t4-3-${i}`;
      uploadPromises.push((async () => {
        // Upload Book 1 Cover
        await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
        // Upload Copyright
        await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });
        // Finalize by uploading Book 2 Cover
        await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });
      })());
    }
    await Promise.all(uploadPromises);

    // Verify all clients receive their respective session_finalized event
    const eventPromises = wsClients.map(ws => ws.waitForEvent('session_finalized'));
    const finalEvents = await Promise.all(eventPromises);

    for (const event of finalEvents) {
      expect(event.book.title).toBe('The Pragmatic Programmer');
      expect(event.book.isbn).toBe('978-0135957059');
    }

    for (const ws of wsClients) {
      ws.close();
    }
  });

  test('T4.4: Payload stress: upload multiple large mock files concurrently without server exhaust', async () => {
    const sessionId = 'session-t4-4';
    const numUploads = 5;
    const boundary = '----WebKitFormBoundaryStress';
    
    // Construct 3MB buffer payload to simulate larger files
    const largeBuffer = Buffer.alloc(3 * 1024 * 1024);
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="stress.png"\r\nContent-Type: image/png\r\n\r\n`),
      largeBuffer,
      Buffer.from(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="sessionId"\r\n\r\n${sessionId}\r\n--${boundary}--\r\n`)
    ]);

    const uploadPromises = [];
    for (let i = 0; i < numUploads; i++) {
      uploadPromises.push(
        axios.post(`http://localhost:${PORT}/api/upload`, body, {
          headers: {
            'Content-Type': `multipart/form-data; boundary=${boundary}`,
            'Content-Length': body.length
          },
          maxContentLength: Infinity,
          maxBodyLength: Infinity
        })
      );
    }

    const responses = await Promise.all(uploadPromises);
    for (const res of responses) {
      expect(res.data.success).toBe(true);
    }
  });

  test('T4.5: High frequency rapid WebSocket connections and subscriptions lifecycle', async () => {
    const numConns = 15;
    const conns: ClientWebSocketSim[] = [];
    
    // Connect 15 WebSocket clients concurrently
    const connPromises = [];
    for (let i = 0; i < numConns; i++) {
      const ws = new ClientWebSocketSim(PORT);
      conns.push(ws);
      connPromises.push(ws.connect().then(() => ws.subscribe(`session-t4-5-${i}`)));
    }
    await Promise.all(connPromises);

    // Disconnect them in parallel
    for (const ws of conns) {
      ws.close();
    }

    // Verify a final fresh client can still connect and work perfectly
    const finalWs = new ClientWebSocketSim(PORT);
    await finalWs.connect();
    finalWs.subscribe('session-t4-5-final');
    const subEvent = await finalWs.waitForEvent('subscribed');
    expect(subEvent.sessionId).toBe('session-t4-5-final');
    finalWs.close();
  });
});
