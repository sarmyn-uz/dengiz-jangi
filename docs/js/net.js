import { CONFIG } from './config.js';

// Uzilsa o'zi qayta ulanadigan WebSocket.
export class Net {
  constructor({ onOpen, onMessage, onStatus }) {
    Object.assign(this, { onOpen, onMessage, onStatus });
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    this.url = (!local && CONFIG.SERVER_URL) || location.origin.replace(/^http/, 'ws');
    this.tries = 0;
    this.heard = 0;
    document.addEventListener('visibilitychange', () => !document.hidden && this.check());
    addEventListener('online', () => this.check());
    setInterval(() => !document.hidden && this.check(), 20_000);
    this.connect();
  }

  get open() {
    return this.ws?.readyState === 1;
  }

  connect() {
    clearTimeout(this.retry);
    this.drop();
    const ws = (this.ws = new WebSocket(this.url));
    // Bepul server uxlab qolgan bo'lsa, birinchi ulanish uzoq cho'zilishi mumkin.
    this.slow ??= setTimeout(() => this.onStatus(false), 1500);
    this.limit = setTimeout(() => ws === this.ws && this.again(), 25_000);
    ws.onopen = () => {
      clearTimeout(this.slow);
      clearTimeout(this.limit);
      this.slow = null;
      this.tries = 0;
      this.onStatus(true);
      this.onOpen();
    };
    ws.onmessage = (e) => {
      this.heard = Date.now();
      const m = JSON.parse(e.data);
      if (m.t !== 'pong') this.onMessage(m);
    };
    ws.onclose = () => ws === this.ws && this.again();
  }

  drop() {
    clearTimeout(this.limit);
    clearTimeout(this.probe);
    const old = this.ws;
    this.ws = null;
    old?.close();
  }

  again() {
    this.drop();
    this.slow ??= setTimeout(() => this.onStatus(false), 1500);
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.connect(), Math.min(5000, 400 * 2 ** this.tries++));
  }

  // Telefon fondan qaytganda soket "ochiq" ko'rinsa ham o'lik bo'lishi mumkin.
  check() {
    if (!this.ws) return this.connect();
    if (!this.open) return;
    const sent = Date.now();
    this.send({ t: 'ping' });
    clearTimeout(this.probe);
    this.probe = setTimeout(() => this.heard < sent && this.again(), 5000);
  }

  send(m) {
    if (!this.open) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }
}
