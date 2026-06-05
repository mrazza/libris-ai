import { spawn, execSync, ChildProcess } from 'child_process';
import path from 'path';
import net from 'net';

let serverProcess: ChildProcess | null = null;
const BACKEND_DIR = path.resolve(__dirname, '../../../backend');

function isPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer()
      .once('error', (err: any) => {
        if (err.code === 'EADDRINUSE') {
          resolve(true);
        } else {
          resolve(false);
        }
      })
      .once('listening', () => {
        server.close();
        resolve(false);
      })
      .listen(port);
  });
}

export async function startServerProcess(port: number = 3000): Promise<void> {
  console.log('Building backend...');
  execSync('npm run build', { cwd: BACKEND_DIR, stdio: 'ignore' });

  // If the port is already in use, wait briefly or report
  if (await isPortInUse(port)) {
    console.log(`Port ${port} is already in use. Stopping any active process.`);
    await stopServerProcess();
  }

  console.log(`Starting backend server on port ${port}...`);
  serverProcess = spawn('node', ['dist/index.js'], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      PORT: port.toString(),
      MOCK_MODE: 'true',
      NODE_ENV: 'test',
    },
    stdio: 'pipe',
  });

  // Wait for the server to start by checking the port
  let attempts = 0;
  const maxAttempts = 50; // 5 seconds
  while (attempts < maxAttempts) {
    if (await isPortInUse(port)) {
      console.log(`Backend server successfully started on port ${port}`);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    attempts++;
  }

  throw new Error(`Failed to start backend server on port ${port} within 5 seconds`);
}

export async function stopServerProcess(): Promise<void> {
  if (serverProcess) {
    console.log('Stopping backend server process...');
    serverProcess.kill('SIGTERM');
    
    const killTimeout = setTimeout(() => {
      if (serverProcess) {
        serverProcess.kill('SIGKILL');
      }
    }, 1000);

    await new Promise<void>((resolve) => {
      if (!serverProcess) return resolve();
      serverProcess.on('exit', () => {
        clearTimeout(killTimeout);
        serverProcess = null;
        resolve();
      });
    });
  }
}
