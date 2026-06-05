import fs from 'fs';
import path from 'path';
import axios from 'axios';
import WebSocket from 'ws';

// Intercept Axios errors to strip circular structures, preventing Jest serialization crashes
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error && error.isAxiosError) {
      const cleanError = new Error(error.message);
      cleanError.name = 'AxiosError';
      (cleanError as any).status = error.response?.status;
      (cleanError as any).data = error.response?.data;
      return Promise.reject(cleanError);
    }
    return Promise.reject(error);
  }
);

// Camera Motion Detector State Machine / Simulation
export type MotionState = 'idle' | 'moving' | 'stabilizing' | 'stable';

export class MotionDetectorSim {
  public state: MotionState = 'idle';
  private movementHistory: number[] = [];

  constructor(
    public threshold: number = 5,
    public windowSize: number = 3
  ) {}

  // Adds a movement score. Returns true if stabilization was achieved on this frame (transition to 'stable')
  addFrame(movementScore: number): boolean {
    this.movementHistory.push(movementScore);
    if (this.movementHistory.length > this.windowSize) {
      this.movementHistory.shift();
    }

    const previousState = this.state;

    if (movementScore > this.threshold) {
      this.state = 'moving';
    } else {
      const isFull = this.movementHistory.length === this.windowSize;
      const allBelow = isFull && this.movementHistory.every(score => score <= this.threshold);
      if (allBelow) {
        this.state = 'stable';
      } else {
        this.state = 'stabilizing';
      }
    }

    return previousState !== 'stable' && this.state === 'stable';
  }

  reset(): void {
    this.state = 'idle';
    this.movementHistory = [];
  }
}

// HTTP multipart form uploader helper (zero-dependency construction of multipart/form-data)
export async function uploadFixtureImage(
  port: number,
  imagePath: string,
  options: { sessionId?: string; fixtureName?: string; mockMetadata?: any } = {}
): Promise<any> {
  if (!fs.existsSync(imagePath)) {
    throw new Error(`Fixture image not found at ${imagePath}`);
  }
  const fileBuffer = fs.readFileSync(imagePath);
  const boundary = '----WebKitFormBoundaryE2ETest';
  const filename = path.basename(imagePath);
  
  const parts: Buffer[] = [];
  
  // Add file
  parts.push(Buffer.from(`--${boundary}\r\n`));
  parts.push(Buffer.from(`Content-Disposition: form-data; name="image"; filename="${filename}"\r\n`));
  parts.push(Buffer.from(`Content-Type: image/png\r\n\r\n`));
  parts.push(fileBuffer);
  parts.push(Buffer.from(`\r\n`));

  // Add sessionId
  if (options.sessionId) {
    parts.push(Buffer.from(`--${boundary}\r\n`));
    parts.push(Buffer.from(`Content-Disposition: form-data; name="sessionId"\r\n\r\n`));
    parts.push(Buffer.from(`${options.sessionId}\r\n`));
  }

  // Add fixtureName
  if (options.fixtureName) {
    parts.push(Buffer.from(`--${boundary}\r\n`));
    parts.push(Buffer.from(`Content-Disposition: form-data; name="fixtureName"\r\n\r\n`));
    parts.push(Buffer.from(`${options.fixtureName}\r\n`));
  }

  // Add mockMetadata
  if (options.mockMetadata) {
    parts.push(Buffer.from(`--${boundary}\r\n`));
    parts.push(Buffer.from(`Content-Disposition: form-data; name="mockMetadata"\r\n\r\n`));
    parts.push(Buffer.from(`${JSON.stringify(options.mockMetadata)}\r\n`));
  }

  parts.push(Buffer.from(`--${boundary}--\r\n`));
  const bodyBuffer = Buffer.concat(parts);

  const response = await axios.post(`http://localhost:${port}/api/upload`, bodyBuffer, {
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': bodyBuffer.length,
    },
  });

  return response.data;
}

// Client WebSocket stream subscription helper
export class ClientWebSocketSim {
  private ws: WebSocket | null = null;
  public events: any[] = [];
  public pageScannedEvents: any[] = [];
  public sessionFinalizedEvents: any[] = [];
  public subscribedEvents: any[] = [];
  private onMessageCallbacks: ((data: any) => void)[] = [];

  constructor(private port: number) {}

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`ws://localhost:${this.port}/api/stream`);
      
      this.ws.on('open', () => {
        resolve();
      });

      this.ws.on('error', (err) => {
        reject(err);
      });

      this.ws.on('message', (message: any) => {
        try {
          const data = JSON.parse(message.toString());
          this.events.push(data);
          if (data.type === 'page_scanned') {
            this.pageScannedEvents.push(data);
          } else if (data.type === 'session_finalized') {
            this.sessionFinalizedEvents.push(data);
          } else if (data.type === 'subscribed') {
            this.subscribedEvents.push(data);
          }
          
          for (const cb of this.onMessageCallbacks) {
            cb(data);
          }
        } catch (e) {
          // Ignore parse errors or binary events
        }
      });
    });
  }

  subscribe(sessionId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket is not open');
    }
    this.ws.send(JSON.stringify({ type: 'subscribe', sessionId }));
  }

  waitForEvent(type: string, timeoutMs: number = 3000): Promise<any> {
    return new Promise((resolve, reject) => {
      const index = this.events.findIndex(e => e.type === type);
      if (index !== -1) {
        const existing = this.events[index];
        this.events.splice(index, 1);
        return resolve(existing);
      }

      const timer = setTimeout(() => {
        this.onMessageCallbacks = this.onMessageCallbacks.filter(c => c !== cb);
        reject(new Error(`Timeout waiting for WebSocket event of type "${type}"`));
      }, timeoutMs);

      const cb = (data: any) => {
        if (data.type === type) {
          clearTimeout(timer);
          this.onMessageCallbacks = this.onMessageCallbacks.filter(c => c !== cb);
          
          const idx = this.events.indexOf(data);
          if (idx !== -1) {
            this.events.splice(idx, 1);
          }
          
          resolve(data);
        }
      };

      this.onMessageCallbacks.push(cb);
    });
  }

  close(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  get isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}
