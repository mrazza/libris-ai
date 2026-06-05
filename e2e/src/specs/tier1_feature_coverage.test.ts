import path from 'path';
import fs from 'fs';
import axios from 'axios';
import { MotionDetectorSim, ClientWebSocketSim, uploadFixtureImage } from '../harness/clientSim';
import { startServerProcess, stopServerProcess } from '../harness/serverControl';

const PORT = 3001;
const FIXTURE_DIR = path.resolve(__dirname, '../../fixtures');

describe('Tier 1: Feature Coverage (F1-F5)', () => {
  beforeAll(async () => {
    await startServerProcess(PORT);
  });

  afterAll(async () => {
    await stopServerProcess();
  });

  // ==========================================
  // F1: Camera Motion & Stability Detection (5 tests)
  // ==========================================
  describe('F1: Camera Motion & Stability Detection', () => {
    let detector: MotionDetectorSim;

    beforeEach(() => {
      detector = new MotionDetectorSim(5, 3);
    });

    test('F1.1: Motion detector starts in idle state with empty history', () => {
      expect(detector.state).toBe('idle');
    });

    test('F1.2: Motion detector transitions to moving when frames exceed threshold', () => {
      const captured = detector.addFrame(10);
      expect(detector.state).toBe('moving');
      expect(captured).toBe(false);
    });

    test('F1.3: Motion detector transitions to stabilizing on lower score but not yet stable', () => {
      detector.addFrame(10); // moving
      const captured = detector.addFrame(2); // stabilizing
      expect(detector.state).toBe('stabilizing');
      expect(captured).toBe(false);
    });

    test('F1.4: Motion detector triggers stabilization (capture) when windowSize frames are below threshold', () => {
      detector.addFrame(10); // moving
      expect(detector.addFrame(3)).toBe(false); // stabilizing
      expect(detector.addFrame(2)).toBe(false); // stabilizing
      expect(detector.addFrame(1)).toBe(true); // stable - returns true (trigger capture!)
      expect(detector.state).toBe('stable');
    });

    test('F1.5: Motion detector reset clears history and transitions back to idle', () => {
      detector.addFrame(10);
      detector.addFrame(2);
      detector.reset();
      expect(detector.state).toBe('idle');
      
      // Verify history is cleared by checking if we need 3 more frames to stabilize
      expect(detector.addFrame(2)).toBe(false);
      expect(detector.addFrame(2)).toBe(false);
      expect(detector.addFrame(2)).toBe(true);
    });
  });

  // ==========================================
  // F2: Snapshot Capture & HTTP Image Upload (5 tests)
  // ==========================================
  describe('F2: Snapshot Capture & HTTP Image Upload', () => {
    test('F2.1: Successfully uploads a valid mock book cover image', async () => {
      const res = await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f2'
      });
      expect(res.success).toBe(true);
      expect(typeof res.pageId).toBe('string');
    });

    test('F2.2: Upload responds with expected success and pageId structure', async () => {
      const imagePath = path.join(FIXTURE_DIR, 'book_1_copyright.png');
      const response = await axios.post(`http://localhost:${PORT}/api/upload`, fs.readFileSync(imagePath), {
        headers: {
          'Content-Type': 'image/png'
        }
      });
      // Directly posting raw image fails with Multer unless it is multipart, 
      // but let's check that multipart format contains success and pageId
      const resMultipart = await uploadFixtureImage(PORT, imagePath, { sessionId: 'session-f2-2' });
      expect(resMultipart).toHaveProperty('success', true);
      expect(resMultipart).toHaveProperty('pageId');
    });

    test('F2.3: Upload works with custom sessionId query/form param', async () => {
      const res = await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_title.png'), {
        sessionId: 'custom-session-123'
      });
      expect(res.success).toBe(true);
    });

    test('F2.4: Upload works when specifying explicit fixtureName in form data', async () => {
      const res = await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f2-4',
        fixtureName: 'book_1_copyright.json'
      });
      expect(res.success).toBe(true);
    });

    test('F2.5: Multiple sequential image uploads are accepted', async () => {
      const res1 = await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId: 'seq-1' });
      const res2 = await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId: 'seq-1' });
      expect(res1.success).toBe(true);
      expect(res2.success).toBe(true);
    });
  });

  // ==========================================
  // F3: Gemini-powered Page Classification & Metadata Extraction (5 tests)
  // ==========================================
  describe('F3: Gemini-powered Page Classification & Metadata Extraction', () => {
    test('F3.1: Cover page upload extracts correct page type and title', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-1');

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f3-1'
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.pageType).toBe('Cover');
      expect(event.metadata.title).toBe('The Pragmatic Programmer');
      ws.close();
    });

    test('F3.2: Copyright page upload extracts correct ISBN and publication year', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-2');

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), {
        sessionId: 'session-f3-2'
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.pageType).toBe('Copyright');
      expect(event.metadata.isbn).toBe('978-0135957059');
      expect(event.metadata.year).toBe('2019');
      ws.close();
    });

    test('F3.3: Title page upload extracts title and authors list', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-3');

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_title.png'), {
        sessionId: 'session-f3-3'
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.pageType).toBe('Title');
      expect(event.metadata.author).toContain('Thomas');
      expect(event.metadata.author).toContain('Hunt');
      ws.close();
    });

    test('F3.4: Content page upload extracts page text snippet', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-4');

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_page1.png'), {
        sessionId: 'session-f3-4'
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.pageType).toBe('Content');
      expect(event.metadata.rawText).toContain('Pragmatic Philosophy');
      ws.close();
    });

    test('F3.5: Book 2 cover page upload extracts Book 2 title', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f3-5');

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), {
        sessionId: 'session-f3-5'
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.metadata.pageType).toBe('Cover');
      expect(event.metadata.title).toBe('Clean Code');
      ws.close();
    });
  });

  // ==========================================
  // F4: Automatic Book Session Segmentation (5 tests)
  // ==========================================
  describe('F4: Automatic Book Session Segmentation', () => {
    test('F4.1: Uploading cover page starts session, doesn\'t finalize book immediately', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-1');

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f4-1'
      });

      const scanEvent = await ws.waitForEvent('page_scanned');
      expect(scanEvent.metadata.pageType).toBe('Cover');
      
      // Wait to see if finalized is triggered (should time out since we need a boundary trigger)
      await expect(ws.waitForEvent('session_finalized', 500)).rejects.toThrow();
      ws.close();
    });

    test('F4.2: Accumulating pages updates session metadata without finalizing', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-2');

      const sessionId = 'session-f4-2';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });

      expect(ws.pageScannedEvents.length).toBe(2);
      expect(ws.sessionFinalizedEvents.length).toBe(0);
      ws.close();
    });

    test('F4.3: Finalizes session and emits book when a new Cover page is uploaded', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-3');

      const sessionId = 'session-f4-3';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });
      
      // Upload Book 2 Cover to trigger Book 1 finalization
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });

      const finalEvent = await ws.waitForEvent('session_finalized');
      expect(finalEvent.book.title).toBe('The Pragmatic Programmer');
      expect(finalEvent.book.isbn).toBe('978-0135957059');
      ws.close();
    });

    test('F4.4: Finalizes session on change of scanned ISBN (different book)', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-4');

      const sessionId = 'session-f4-4';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });
      
      // Upload different copyright (Book 2) with different ISBN to trigger finalization
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_copyright.png'), { sessionId });

      const finalEvent = await ws.waitForEvent('session_finalized');
      expect(finalEvent.book.title).toBe('The Pragmatic Programmer');
      expect(finalEvent.book.isbn).toBe('978-0135957059');
      ws.close();
    });

    test('F4.5: Finalized book contains valid, complete accumulated metadata fields', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f4-5');

      const sessionId = 'session-f4-5';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_title.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });

      const finalEvent = await ws.waitForEvent('session_finalized');
      const book = finalEvent.book;
      expect(book.title).toBe('The Pragmatic Programmer');
      expect(book.author).toContain('Hunt');
      expect(book.publisher).toBe('Addison-Wesley Professional');
      expect(book.year).toBe('2019');
      ws.close();
    });
  });

  // ==========================================
  // F5: Live Real-time WebSocket Streaming (5 tests)
  // ==========================================
  describe('F5: Live Real-time WebSocket Streaming', () => {
    test('F5.1: WebSocket successfully connects to /api/stream', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      expect(ws.isOpen).toBe(true);
      ws.close();
    });

    test('F5.2: WebSocket subscription returns subscribed confirmation', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f5-2');
      const event = await ws.waitForEvent('subscribed');
      expect(event.sessionId).toBe('session-f5-2');
      ws.close();
    });

    test('F5.3: WebSocket receives page_scanned event in real time', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f5-3');

      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-f5-3'
      });

      const event = await ws.waitForEvent('page_scanned');
      expect(event.type).toBe('page_scanned');
      expect(event.metadata).toBeDefined();
      ws.close();
    });

    test('F5.4: WebSocket receives session_finalized event containing finalized book record', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f5-4');

      const sessionId = 'session-f5-4';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });

      const event = await ws.waitForEvent('session_finalized');
      expect(event.type).toBe('session_finalized');
      expect(event.book).toBeDefined();
      ws.close();
    });

    test('F5.5: WebSocket session_finalized event includes valid JSON and MARCXML record data', async () => {
      const ws = new ClientWebSocketSim(PORT);
      await ws.connect();
      ws.subscribe('session-f5-5');

      const sessionId = 'session-f5-5';
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
      await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });

      const event = await ws.waitForEvent('session_finalized');
      expect(event.book.marcxml).toContain('<?xml');
      expect(event.book.marcxml).toContain('<record');
      expect(event.book.marcxml).toContain('9783161484100'); // isbn fallback from cover since no copyright was uploaded
      
      const parsedJson = JSON.parse(event.book.json);
      expect(parsedJson.title).toBe('The Pragmatic Programmer');
      ws.close();
    });
  });
});
