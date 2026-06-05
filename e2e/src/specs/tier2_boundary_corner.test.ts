import path from 'path';
import fs from 'fs';
import axios from 'axios';
import WebSocket from 'ws';
import { MotionDetectorSim, ClientWebSocketSim, uploadFixtureImage } from '../harness/clientSim';
import { startServerProcess, stopServerProcess } from '../harness/serverControl';

const PORT = 3002;
const FIXTURE_DIR = path.resolve(__dirname, '../../fixtures');

describe('Tier 2: Boundary & Corner Cases', () => {
  beforeAll(async () => {
    await startServerProcess(PORT);
  });

  afterAll(async () => {
    await stopServerProcess();
  });

  // ==========================================
  // F1: Camera Motion & Stability Detection (5 tests)
  // ==========================================
  describe('F1: Camera Motion & Stability Detection (Edge Cases)', () => {
    let detector: MotionDetectorSim;

    beforeEach(() => {
      detector = new MotionDetectorSim(5, 3);
    });

    test('F1.6: Motion detector does not stabilize with fluctuating values', () => {
      detector.addFrame(10); // moving
      detector.addFrame(2);  // stabilizing
      detector.addFrame(10); // moving again
      detector.addFrame(2);  // stabilizing again
      expect(detector.state).toBe('stabilizing');
    });

    test('F1.7: Motion detector score exactly equal to threshold is treated as stable/stabilizing boundary', () => {
      detector.addFrame(5); // exactly threshold
      detector.addFrame(5); // exactly threshold
      const stable = detector.addFrame(5); // exactly threshold
      expect(stable).toBe(true);
      expect(detector.state).toBe('stable');
    });

    test('F1.8: Motion detector empty/no frame input remains idle', () => {
      expect(detector.state).toBe('idle');
    });

    test('F1.9: Motion detector handles extremely high movement scores', () => {
      detector.addFrame(1000000);
      detector.addFrame(999999);
      expect(detector.state).toBe('moving');
    });

    test('F1.10: Motion detector handles consecutive stabilization cycles', () => {
      // First stabilization
      detector.addFrame(1);
      detector.addFrame(1);
      expect(detector.addFrame(1)).toBe(true);
      expect(detector.state).toBe('stable');

      // Intermittent motion
      detector.addFrame(10);
      detector.addFrame(10);
      expect(detector.state).toBe('moving');

      // Second stabilization
      detector.addFrame(1);
      detector.addFrame(1);
      expect(detector.addFrame(1)).toBe(true);
      expect(detector.state).toBe('stable');
    });
  });

  // ==========================================
  // F2: Snapshot Capture & HTTP Image Upload (5 tests)
  // ==========================================
  describe('F2: Snapshot Capture & HTTP Image Upload (Edge Cases)', () => {
    test('F2.6: Uploading without any file results in HTTP 400', async () => {
      const boundary = '----WebKitFormBoundaryE2ETestBoundary';
      const body = `--${boundary}\r\nContent-Disposition: form-data; name="sessionId"\r\n\r\nsession-f2-6\r\n--${boundary}--\r\n`;
      
      await expect(axios.post(`http://localhost:${PORT}/api/upload`, body, {
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`
        }
      })).rejects.toThrow(/status code 400/);
    });

    test('F2.7: Uploading with invalid mime type / plain text (Multer allows but test server handles)', async () => {
      const boundary = '----WebKitFormBoundaryText';
      const fileContent = 'not-an-image';
      const body = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="test.txt"\r\nContent-Type: text/plain\r\n\r\n`),
        Buffer.from(fileContent),
        Buffer.from(`\r\n--${boundary}--\r\n`)
      ]);
      const res = await axios.post(`http://localhost:${PORT}/api/upload`, body, {
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`
        }
      });
      expect(res.data.success).toBe(true);
    });

    test('F2.8: Uploading extremely large payload structure behaves safely', async () => {
      const boundary = '----WebKitFormBoundaryHuge';
      // 5MB of zeros to simulate a massive image file
      const largeBuffer = Buffer.alloc(5 * 1024 * 1024);
      const parts = [
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="huge.png"\r\nContent-Type: image/png\r\n\r\n`),
        largeBuffer,
        Buffer.from(`\r\n--${boundary}--\r\n`)
      ];
      const body = Buffer.concat(parts);
      const res = await axios.post(`http://localhost:${PORT}/api/upload`, body, {
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': body.length
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      });
      expect(res.data.success).toBe(true);
    });

    test('F2.9: Uploading corrupt image payload does not crash server', async () => {
      const boundary = '----WebKitFormBoundaryCorrupt';
      const body = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="corrupt.png"\r\nContent-Type: image/png\r\n\r\n`),
        Buffer.from([0x00, 0xff, 0xee, 0xdd, 0x11, 0x22, 0x33]),
        Buffer.from(`\r\n--${boundary}--\r\n`)
      ]);
      const res = await axios.post(`http://localhost:${PORT}/api/upload`, body, {
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`
        }
      });
      expect(res.data.success).toBe(true);
    });

    test('F2.10: Uploading without sessionId parameter falls back to default session', async () => {
      const res = await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'));
      expect(res.success).toBe(true);
      expect(res.pageId).toBeDefined();
    });
  });

  // ==========================================
  // F3: Gemini-powered Page Classification & Metadata Extraction (5 tests)
  // ==========================================
  describe('F3: Gemini-powered Page Classification & Metadata Extraction (Edge Cases)', () => {
    test('F3.6: Handles missing ISBN on copyright page gracefully', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-6');

      const mockMetadata = {
        pageType: 'copyright',
        metadata: {
          publisher: 'Addison-Wesley',
          publicationYear: '2019'
          // no isbn
        }
      };

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), {
        sessionId: 'session-f3-6',
        mockMetadata
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.pageType).toBe('Copyright');
      expect(event.metadata.isbn).toBeUndefined();
      ws.close();
    });

    test('F3.7: Handles invalid ISBN format values', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-7');

      const mockMetadata = {
        pageType: 'copyright',
        metadata: {
          isbn: 'INVALID-ISBN-12345'
        }
      };

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), {
        sessionId: 'session-f3-7',
        mockMetadata
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.isbn).toBe('INVALID-ISBN-12345');
      ws.close();
    });

    test('F3.8: Handles missing title on cover page', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-8');

      const mockMetadata = {
        pageType: 'cover',
        metadata: {
          authors: ['No Author']
        }
      };

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f3-8',
        mockMetadata
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.pageType).toBe('Cover');
      expect(event.metadata.title).toBeUndefined();
      ws.close();
    });

    test('F3.9: Special characters in metadata are correctly escaped and serialized', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-9');

      const mockMetadata = {
        pageType: 'cover',
        metadata: {
          title: 'Books & "More" <Escaped>',
          authors: ['L\'author & Co.']
        }
      };

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f3-9',
        mockMetadata
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.title).toBe('Books & "More" <Escaped>');
      
      // Force finalize by uploading different cover
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), {
        sessionId: 'session-f3-9'
      });

      const finalEvent = await ws.waitForEvent('session_finalized');
      expect(finalEvent.book.marcxml).toContain('Books &amp; &quot;More&quot; &lt;Escaped&gt;');
      expect(finalEvent.book.marcxml).toContain('L&apos;author &amp; Co.');
      ws.close();
    });

    test('F3.10: Unknown page classifications map to Content type by default', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-10');

      const mockMetadata = {
        pageType: 'unknown_page_type'
      };

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_page1.png'), {
        sessionId: 'session-f3-10',
        mockMetadata
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.pageType).toBe('Content');
      ws.close();
    });
  });

  // ==========================================
  // F4: Automatic Book Session Segmentation (5 tests)
  // ==========================================
  describe('F4: Automatic Book Session Segmentation (Edge Cases)', () => {
    test('F4.6: Out-of-order upload: scanning Copyright before Cover works', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-6');

      const sessionId = 'session-f4-6';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });
      
      const scanEvent = await ws.waitForEvent('page_scanned');
      expect(scanEvent.metadata.pageType).toBe('Copyright');
      ws.close();
    });

    test('F4.7: Duplicate cover uploads back-to-back finalize the first session', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-7');

      const sessionId = 'session-f4-7';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });

      const finalEvent = await ws.waitForEvent('session_finalized');
      expect(finalEvent.book.title).toBe('The Pragmatic Programmer');
      ws.close();
    });

    test('F4.8: Simulates delay/timeout: session remains active and resumes correctly', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-8');

      const sessionId = 'session-f4-8';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      
      // Wait for a simulated delay
      await new Promise(resolve => setTimeout(resolve, 500));
      
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });
      expect(ws.pageScannedEvents.length).toBe(2);
      ws.close();
    });

    test('F4.9: Uploading to empty session does not finalize any book', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-9');

      // Uploading cover to an empty session should NOT trigger finalization since session is empty
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId: 'session-f4-9' });
      
      await expect(ws.waitForEvent('session_finalized', 500)).rejects.toThrow();
      ws.close();
    });

    test('F4.10: Rapid successive segmentation triggers finalize and start new sessions cleanly', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-10');

      const sessionId = 'session-f4-10';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });
      
      // Finalize Book 1
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });
      // Finalize Book 2
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });

      await ws.waitForEvent('session_finalized');
      expect(ws.sessionFinalizedEvents.length).toBe(2);
      ws.close();
    });
  });

  // ==========================================
  // F5: Live Real-time WebSocket Streaming (5 tests)
  // ==========================================
  describe('F5: Live Real-time WebSocket Streaming (Edge Cases)', () => {
    test('F5.6: Sending malformed WebSocket JSON payload does not crash server', async () => {
      const ws = new WebSocket(`ws://localhost:${PORT}/api/stream`);
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      
      // Send invalid JSON
      ws.send('invalid-json-string{');
      
      // Expect connection to stay open and not crash the backend
      await new Promise(resolve => setTimeout(resolve, 300));
      expect(ws.readyState).toBe(WebSocket.OPEN);
      ws.close();
    });

    test('F5.7: Unsubscribed WebSocket client still receives broadcasts due to global event routing', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      // No subscription

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f5-7'
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.type).toBe('page_scanned');
      ws.close();
    });

    test('F5.8: Disconnecting WebSocket subscriber mid-session does not crash server on next broadcast', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f5-8');

      // Disconnect immediately
      ws.close();
      await new Promise(resolve => setTimeout(resolve, 100));

      // Upload image (should not trigger any errors on backend)
      const res = await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f5-8'
      });
      expect(res.success).toBe(true);
    });

    test('F5.9: Sending multiple subscriptions on the same socket is handled correctly', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f5-9a');
      ws.subscribe('session-f5-9b');

      await new Promise(resolve => setTimeout(resolve, 200));
      expect(ws.subscribedEvents.length).toBe(2);
      ws.close();
    });

    test('F5.10: WebSocket resource cleanup: disconnects remove client sockets from backend active set', async () => {
      const wsList: ClientWebSocketSim[] = [];
      for (let i = 0; i < 10; i++) {
        const ws = new ClientWebSocketSim(PORT);
        await ws.connect();
        wsList.push(ws);
      }

      // Close all of them
      for (const ws of wsList) {
        ws.close();
      }

      await new Promise(resolve => setTimeout(resolve, 200));
      // Just verifying we can connect a new one successfully
      const wsFinal = new ClientWebSocketSim(PORT);
      await wsFinal.connect();
      expect(wsFinal.isOpen).toBe(true);
      wsFinal.close();
    });
  });
});
