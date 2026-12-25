// Zero-server multiplayer over WebRTC (PeerJS public broker for the handshake only).
// Star topology: the room creator is the hub and relays every message, stamping the sender id.
// A 4-letter room code maps to the host's peer id, so a friend only needs the code (or ?room=CODE link).
//
// Message shape: { k: kind, id: senderId, ...payload }
//   hello / welcome / state / scan / sonic / shatter / take / relic / bye
//
// Add ?net=local to the URL to swap WebRTC for a BroadcastChannel — two tabs of the
// same browser can then test all sync logic with no internet at all.
import { tr } from './i18n.js';
const PREFIX = 'aetheris-cd-v1-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const makeRoomCode = () => Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
export const cleanCode = (s) => (s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

export class Net {
  constructor() {
    this.id = null; this.room = null; this.isHost = false; this.connected = false;
    this.conns = new Map(); this.peer = null; this.chan = null;
    this.onMessage = () => {}; this.onClosed = () => {};
    this.local = new URLSearchParams(location.search).get('net') === 'local';
  }
  get peerCount() { return this.local ? this._seen.size : (this.isHost ? this.conns.size : this.connected ? this._known.size : 0); }

  host(code) { return this._open(code, true); }
  join(code) { return this._open(code, false); }

  _open(code, host) {
    this.room = code; this.isHost = host; this._known = new Set(); this._seen = new Set();
    const got = (d) => { if (!d || !d.k) return; (this.local ? this._seen : this._known)[d.k === 'bye' ? 'delete' : 'add'](d.id); this.onMessage(d); };
    if (this.local) {
      this.id = (host ? 'host-' : 'p-') + Math.random().toString(36).slice(2, 8);
      this.chan = new BroadcastChannel(PREFIX + code);
      this.chan.onmessage = (e) => got(e.data);
      addEventListener('pagehide', () => this.send({ k: 'bye' }));
      this.connected = true;
      return Promise.resolve(code);
    }
    return new Promise((resolve, reject) => {
      if (!window.Peer) { this.room = null; return reject(new Error(tr('Nätverksbiblioteket kunde inte laddas.', 'The network library failed to load.'))); }
      let settled = false;
      const fail = (msg, inUse = false) => { if (!settled) { settled = true; this.close(); const err = new Error(msg); err.inUse = inUse; reject(err); } };
      const timer = setTimeout(() => fail(tr('Fick inget svar från kopplingstjänsten. Kontrollera din uppkoppling.', 'No answer from the matchmaking service. Check your connection.')), 15000);
      const done = () => { if (!settled) { settled = true; clearTimeout(timer); this.connected = true; resolve(code); } };
      const peer = this.peer = host ? new window.Peer(PREFIX + code) : new window.Peer();
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id') fail(tr('Rumskoden används redan, försök igen.', 'That room code is already in use, try again.'), true);
        else if (e.type === 'peer-unavailable') fail(tr(`Hittade inget rum ${code}. Har din vän fortfarande rummet öppet?`, `No room ${code} found. Is your friend still hosting?`));
        else if (!settled) fail(tr('Nätverksfel: ', 'Network error: ') + (e.type || e.message));
      });
      if (host) {
        this.id = 'host';
        peer.on('open', done);
        peer.on('connection', (conn) => {
          conn.on('open', () => this.conns.set(conn.peer, conn));
          conn.on('data', (d) => { d.id = conn.peer; got(d); this._relay(d, conn.peer); });
          const bye = () => { if (this.conns.delete(conn.peer)) { const d = { k: 'bye', id: conn.peer }; got(d); this._relay(d); } };
          conn.on('close', bye); conn.on('error', bye);
        });
        peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* broker gone; existing links stay up */ } });
      } else {
        peer.on('open', (id) => {
          this.id = id;
          const conn = peer.connect(PREFIX + code, { reliable: true });
          this.conns.set('host', conn);
          conn.on('open', done);
          conn.on('data', got);
          conn.on('close', () => { if (!this.connected) return; this.connected = false; this.room = null; this.onClosed(); });
        });
      }
    });
  }
  _relay(d, except) { for (const [pid, c] of this.conns) if (pid !== except && c.open) c.send(d); }

  send(d) {
    if (!this.connected) return;
    if (this.local) { d.id = this.id; this.chan.postMessage(d); return; }
    if (this.isHost) { d.id = 'host'; this._relay(d); }
    else { const c = this.conns.get('host'); if (c && c.open) c.send(d); }
  }
  close() {
    this.connected = false; this.room = null;   // no room: the solo game can pause again
    try { this.chan && this.chan.close(); this.peer && this.peer.destroy(); } catch { /* already closed */ }
    this.conns.clear(); this.peer = null; this.chan = null;
  }
}
