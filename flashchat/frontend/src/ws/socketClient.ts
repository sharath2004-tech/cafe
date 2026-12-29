/** Resilient WebSocket client with 15s heartbeat + exponential backoff with jitter. */
export type ConnectionState = 'connecting' | 'online' | 'offline';
type FrameHandler = (frame: Record<string, any>) => void;
type StateHandler = (state: ConnectionState) => void;

export class ResilientSocketClient {
  private ws: WebSocket | null = null;
  private token = '';
  private stopped = false;
  private attempt = 0;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private onFrame: FrameHandler;
  private onState: StateHandler;

  constructor(onFrame: FrameHandler, onState: StateHandler) {
    this.onFrame = onFrame;
    this.onState = onState;
  }

  connect(token: string) {
    this.token = token;
    this.stopped = false;
    this.attempt = 0;
    this.openSocket();
  }

  disconnect() {
    this.stopped = true;
    this.clearTimers();
    this.ws?.close(1000, 'client logout');
    this.ws = null;
    this.onState('offline');
  }

  isOpen(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  send(payload: Record<string, unknown>): boolean {
    if (!this.isOpen()) return false;
    try {
      this.ws!.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  private openSocket() {
    if (this.stopped || !this.token) return;
    this.clearTimers();
    this.onState('connecting');

    const base = (import.meta.env.VITE_WS_URL as string | undefined) ||
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`;
    const url = `${base}?token=${encodeURIComponent(this.token)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.attempt = 0;
      this.onState('online');
      // 15-second Redis presence heartbeat
      this.heartbeatTimer = window.setInterval(() => {
        this.send({ type: 'ping' });
      }, 15_000);
    };

    ws.onmessage = (ev) => {
      try {
        const frame = JSON.parse(ev.data);
        this.onFrame(frame);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = (ev) => {
      this.clearTimers();
      this.ws = null;
      this.onState('offline');
      if (this.stopped || ev.code === 4401) return;
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  private scheduleReconnect() {
    this.attempt += 1;
    const baseMs = Math.min(30_000, 1000 * Math.pow(2, Math.min(this.attempt, 5)));
    const jitter = Math.floor(Math.random() * 500);
    this.reconnectTimer = window.setTimeout(() => this.openSocket(), baseMs + jitter);
  }

  private clearTimers() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
