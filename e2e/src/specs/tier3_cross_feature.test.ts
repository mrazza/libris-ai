import path from 'path';
import fs from 'fs';
import { MotionDetectorSim, ClientWebSocketSim, uploadFixtureImage } from '../harness/clientSim';
import { startServerProcess, stopServerProcess } from '../harness/serverControl';

const PORT = 3003;
const FIXTURE_DIR = path.resolve(__dirname, '../../fixtures');

describe('Tier 3: Cross-Feature Combination Tests', () => {
  beforeAll(async () => {
    await startServerProcess(PORT);
  });

  afterAll(async () => {
    await stopServerProcess();
  });

  test('T3.1: Multi-book scanning lifecycle (Book A -> Book B -> trigger finalization)', async () => {
    const ws = new ClientWebSocketSim(PORT);
    await ws.connect();
    ws.subscribe('session-t3-1');

    const sessionId = 'session-t3-1';

    // Scan Book 1
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_title.png'), { sessionId });
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_page1.png'), { sessionId });

    // Start Book 2 - this finalizes Book 1
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });
    const finalEvent1 = await ws.waitForEvent('session_finalized');
    expect(finalEvent1.book.title).toBe('The Pragmatic Programmer');
    expect(finalEvent1.book.isbn).toBe('978-0135957059');

    // Scan more of Book 2
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_copyright.png'), { sessionId });
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_title.png'), { sessionId });

    // Start Book 1 cover again - this finalizes Book 2
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
    const finalEvent2 = await ws.waitForEvent('session_finalized');
    expect(finalEvent2.book.title).toBe('Clean Code');
    expect(finalEvent2.book.isbn).toBe('978-0132350884');

    ws.close();
  });

  test('T3.2: Concurrent scan sessions with distinct sessionIds', async () => {
    const wsA = new ClientWebSocketSim(PORT);
    const wsB = new ClientWebSocketSim(PORT);
    await wsA.connect();
    await wsB.connect();
    wsA.subscribe('session-t3-2a');
    wsB.subscribe('session-t3-2b');

    // Session A scans Book 1
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId: 'session-t3-2a' });
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId: 'session-t3-2a' });

    // Session B scans Book 2
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId: 'session-t3-2b' });
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_copyright.png'), { sessionId: 'session-t3-2b' });

    // Finalize Session A
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId: 'session-t3-2a' });
    const finalA = await wsA.waitForEvent('session_finalized');
    expect(finalA.book.title).toBe('The Pragmatic Programmer');

    // Finalize Session B
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId: 'session-t3-2b' });
    const finalB = await wsB.waitForEvent('session_finalized');
    expect(finalB.book.title).toBe('Clean Code');

    wsA.close();
    wsB.close();
  });

  test('T3.3: Mid-session WebSocket subscription collects accumulated metadata on finalization', async () => {
    const sessionId = 'session-t3-3';
    
    // Upload initial pages without active WebSocket connection
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });

    // Now connect WebSocket and subscribe mid-session
    const ws = new ClientWebSocketSim(PORT);
    await ws.connect();
    ws.subscribe(sessionId);
    await ws.waitForEvent('subscribed');

    // Upload remaining pages and finalize
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_title.png'), { sessionId });
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });

    // Expect the finalization event to contain metadata gathered before subscribing
    const finalEvent = await ws.waitForEvent('session_finalized');
    expect(finalEvent.book.title).toBe('The Pragmatic Programmer');
    expect(finalEvent.book.isbn).toBe('978-0135957059');

    ws.close();
  });

  test('T3.4: Complete camera motion trigger to HTTP upload pipeline simulation', async () => {
    const detector = new MotionDetectorSim(5, 3);
    const ws = new ClientWebSocketSim(PORT);
    await ws.connect();
    ws.subscribe('session-t3-4');

    // 1. Simulate camera moving
    detector.addFrame(15);
    detector.addFrame(12);
    expect(detector.state).toBe('moving');

    // 2. Simulate stabilization
    detector.addFrame(2);
    detector.addFrame(1);
    const stableTriggered = detector.addFrame(1);
    expect(stableTriggered).toBe(true);
    expect(detector.state).toBe('stable');

    // 3. Trigger image capture and upload
    if (stableTriggered) {
      const uploadRes = await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), {
        sessionId: 'session-t3-4'
      });
      expect(uploadRes.success).toBe(true);
    }

    const event = await ws.waitForEvent('page_scanned');
    expect(event.metadata.pageType).toBe('Cover');
    ws.close();
  });

  test('T3.5: WebSocket disconnection and reconnection recovery mid-session', async () => {
    const sessionId = 'session-t3-5';
    let ws = new ClientWebSocketSim(PORT);
    await ws.connect();
    ws.subscribe(sessionId);
    await ws.waitForEvent('subscribed');

    // Upload cover while connected
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_cover.png'), { sessionId });
    await ws.waitForEvent('page_scanned');

    // WS Disconnects
    ws.close();

    // Upload copyright while disconnected
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_1_copyright.png'), { sessionId });

    // WS Reconnects
    ws = new ClientWebSocketSim(PORT);
    await ws.connect();
    ws.subscribe(sessionId);
    await ws.waitForEvent('subscribed');

    // Upload Book 2 Cover to finalize Book 1
    await uploadFixtureImage(PORT, path.join(FIXTURE_DIR, 'book_2_cover.png'), { sessionId });
    
    // Check if finalized event is received and has all accumulated data
    const finalEvent = await ws.waitForEvent('session_finalized');
    expect(finalEvent.book.title).toBe('The Pragmatic Programmer');
    expect(finalEvent.book.isbn).toBe('978-0135957059');

    ws.close();
  });
});
