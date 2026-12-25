// Zero-server multiplayer over WebRTC (PeerJS public broker for the handshake only).
// Star topology: the room creator is the hub and relays every message, stamping the sender id.
// A 4-letter room code maps to the host's peer id, so a friend only needs the code (or ?room=CODE link).
//
// Message shape: { k: kind, id: senderId, ...payload }. Every kind is defined and checked in netGuard.js:
//   hello / welcome / state / scan / sonic / shatter / throw / take / relic / caught / fell / bye, and ping / full for the link itself.
// A guest is nobody until its hello: it gets nothing and passes nothing on. Only the host may send welcome.
// Every link speaks JSON. PeerJS's own packed format is refused before a link opens: the library unpacks a message
// before the game sees it, and five bytes of that format can claim four billion entries.
//
// Sign of life: a ping every 2 s (frames stop in a hidden tab, so 'state' will not do); 10 s of silence is a lost link.
// A guest that lost the host tries to get back in, without leaving the game; a host that said goodbye is gone.
//
// Add ?net=local to the URL to swap WebRTC for a BroadcastChannel — two tabs of the
// same browser can then test all sync logic with no internet at all.
import { tr } from './i18n.js';
import { clean, cleanId, Limiter } from './netGuard.js';
// Raise the number when the maze or the messages change: old and new versions must not meet in one room.
const PREFIX = 'aetheris-cd-v3-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_GUESTS = 3, MAX_WAITING = 4, HELLO_MS = 5000, PING_MS = 2000, SILENT_MS = 10000, RETRY_FOR = 30000, RETRY_MS = 3000, TRY_MS = 6000;
export const makeRoomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (v) => ALPHABET[v % ALPHABET.length]).join('');
export const cleanCode = (s) => (s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();

export class Net {
  constructor() {
    this.id = null; this.room = null; this.isHost = false; this.connected = false; this.retrying = false;
    this.conns = new Map();   // peer id ('host' on a guest) -> { conn, ok: said hello, seen }
    this.peer = null; this.chan = null; this.limit = new Limiter(); this._seen = new Map(); this._turn = 0; this._fail = null;
    this.hello = () => ({});   // what a guest says at the door: { c: colour, n: name }
    this.onMessage = () => {}; this.onClosed = () => {}; this.onLost = () => {}; this.onBack = () => {};   // onClosed('left' | 'lost')
    this.local = new URLSearchParams(location.search).get('net') === 'local';
    addEventListener('pagehide', () => this.send({ k: 'bye' }));
    this._last = now(); setInterval(() => this._tick(), PING_MS);
  }
  // Guests of the host that said hello; a guest only knows those it has heard from.
  get guests() { let n = 0; for (const c of this.conns.values()) if (c.ok) n++; return this.isHost && !this.local ? n : this._seen.size; }
  fromHost(id) { return this.local ? id.startsWith('host-') : id === 'host'; }

  async host(code) { this.close(); return this._open(code, true, 15000); }
  async join(code) { this.close(); return this._open(code, false, 15000); }

  // Raw data in, a checked and stamped message out (or null).
  _take(raw, id) {
    if (!cleanId(id) || !this.limit.allow(id, raw?.k, now())) return null;
    const d = clean(raw); if (!d) return null;
    d.id = id;
    if (d.k !== 'bye') this._seen.set(id, now()); else { this._seen.delete(id); this.limit.forget(id); }
    return d;
  }

  _open(code, host, ms) {
    this.room = code; this.isHost = host;
    if (this.local) {
      this.id = (host ? 'host-' : 'p-') + Math.random().toString(36).slice(2, 8);
      this.chan = new BroadcastChannel(PREFIX + code);
      this.chan.onmessage = ({ data }) => {
        if (data?.to && data.to !== this.id) return;
        const d = /^(host|p)-/.test(data?.id) && this._take(data, data.id); if (!d || d.k === 'ping' || d.k === 'full') return;
        if (d.k === 'bye' && this.fromHost(d.id) && !this.isHost) return this._closed('left');
        if (d.k === 'welcome' && (this.isHost || !this.fromHost(d.id))) return;
        this.onMessage(d);
      };
      this.connected = true;
      if (!host) this.send({ ...this.hello(), k: 'hello' });
      return Promise.resolve(code);
    }
    return new Promise((resolve, reject) => {
      if (!window.Peer) { this.room = null; return reject(new Error(tr('Nätverksbiblioteket kunde inte laddas.', 'The network library failed to load.'))); }
      let settled = false, answered = false;
      const peer = this.peer = host ? new window.Peer(PREFIX + code) : new window.Peer();
      const stale = () => this.peer !== peer;
      const fail = this._fail = (msg, more = {}) => {
        if (settled) return;
        settled = true; clearTimeout(timer); this._fail = null; this._drop();
        reject(Object.assign(new Error(msg), more));
      };
      const timer = setTimeout(() => fail(answered && !host
        ? tr('Rummet finns, men era datorer når inte varandra. Prova ett annat nätverk, till exempel mobilens.', 'The room is there, but your computers cannot reach each other. Try another network, for example a phone hotspot.')
        : tr('Fick inget svar från kopplingstjänsten. Kontrollera din uppkoppling.', 'No answer from the matchmaking service. Check your connection.')), ms);
      const done = () => { if (settled || stale()) return; settled = true; this._fail = null; clearTimeout(timer); this.connected = true; this._last = now(); resolve(code); };
      peer.on('error', (e) => {
        if (stale()) return;
        if (e.type === 'unavailable-id') fail(tr('Rumskoden används redan, försök igen.', 'That room code is already in use, try again.'), { inUse: true });
        else if (e.type === 'peer-unavailable') fail(tr(`Hittade inget rum ${code}. Har din vän rummet öppet, och samma version av spelet?`, `No room ${code} found. Is your friend still hosting, with the same version of the game?`));
        else fail(tr('Nätverksfel: ', 'Network error: ') + (e.type || e.message));
      });
      if (host) {
        this.id = 'host';
        peer.on('open', done);
        peer.on('connection', (conn) => { if (!stale()) this._welcomeIn(conn); });
        peer.on('disconnected', () => { if (!stale()) setTimeout(() => { if (!stale()) try { peer.reconnect(); } catch { /* broker gone; existing links stay up */ } }, 2000); });
      } else {
        peer.on('connection', (conn) => conn.close());   // only the host is called; a friend's id is no invitation
        peer.on('open', (id) => {
          if (stale()) return;
          this.id = id; answered = true;
          const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }), link = { conn, ok: true, seen: now() };
          this.conns.set('host', link);
          conn.on('open', () => { link.seen = now(); if (!stale()) conn.send({ ...this.hello(), k: 'hello' }); });
          conn.on('error', () => fail(tr('Rummet finns, men det gick inte att nå din vän.', 'The room is there, but your friend could not be reached.')));
          conn.on('data', (raw) => {
            if (stale()) return;
            link.seen = now();
            const d = this._take(raw, raw?.id ?? 'host'); if (!d || d.k === 'ping') return;
            if (d.k === 'full') return fail(tr('Rummet är fullt.', 'The room is full.'));
            if (d.k === 'bye' && d.id === 'host') return this._closed('left');
            if (d.k === 'welcome') { if (d.id !== 'host') return; done(); }   // in: the host has answered
            this.onMessage(d);
          });
          conn.on('close', () => { fail(tr('Rummet stängdes.', 'The room was closed.')); this._lost(peer); });
        });
      }
    });
  }
  // The host's door: a few guests at most, and only those that say hello.
  _welcomeIn(conn) {
    if (conn.serialization !== 'json') { conn.close(); return; }   // before it opens: nothing of it is ever unpacked
    const id = conn.peer;
    // The sender picks its own peer id: it may not call itself host, nor take over somebody else's place.
    const no = !cleanId(id) || id === 'host' || this.conns.has(id);
    if (no || this.guests >= MAX_GUESTS) { conn.on('open', () => { if (!no) conn.send({ k: 'full', id: 'host' }); setTimeout(() => conn.close(), 500); }); return; }
    // A place is taken by a hello, not by a knock. Of those who have not said it yet only a few are kept:
    // the one who has stood there longest goes when another comes.
    const waiting = [...this.conns].filter(([, w]) => !w.ok);
    if (waiting.length >= MAX_WAITING) this._gone(waiting[0][0]);
    const c = { conn, ok: false, seen: now() }, mine = () => this.conns.get(id) === c;
    this.conns.set(id, c);
    const quiet = (ms) => setTimeout(() => { if (mine() && !c.ok) this._gone(id); }, ms);
    quiet(20000); conn.on('open', () => { c.seen = now(); quiet(HELLO_MS); });
    conn.on('data', (raw) => {
      if (!mine()) return;
      c.seen = now();
      const d = this._take(raw, id); if (!d) return;
      if (d.k === 'bye') return this._gone(id);
      if (d.k === 'ping' || d.k === 'welcome' || d.k === 'full' || (!c.ok && d.k !== 'hello')) return;
      if (!c.ok && this.guests >= MAX_GUESTS) { conn.send({ k: 'full', id: 'host' }); return this._gone(id, 500); }   // the last place went while it stood at the door
      c.ok = true;
      this._relay(d, id); this.onMessage(d);
    });
    conn.on('close', () => { if (mine()) this._gone(id); }); conn.on('error', () => { if (mine()) this._gone(id); });
  }
  // after: ms before the link itself is shut, so that a last word gets out.
  _gone(id, after = 0) {
    const c = this.conns.get(id); if (!c) return;
    this.conns.delete(id); this._seen.delete(id); this.limit.forget(id);
    const shut = () => { try { c.conn.close(); } catch { /* already closed */ } };
    if (after) setTimeout(shut, after); else shut();
    if (c.ok) { const d = { k: 'bye', id }; this._relay(d); this.onMessage(d); }
  }
  // A guest without a host: try to get back in for half a minute while the game goes on.
  async _lost(peer) {
    if (!this.connected || this.peer !== peer) return;
    const code = this.room, turn = this._turn;
    this._drop(); this.room = code; this.retrying = true; this.onLost();
    // By time, not by count: a try that fails takes a moment or six seconds (the broker waits five before it says
    // that nobody is there). A page that slept through a try has not used that time up.
    for (let i = 0, left = RETRY_FOR; left > 0 && turn === this._turn; i++) {
      const t0 = now();
      await wait(i ? RETRY_MS : 1000);
      if (turn !== this._turn) return;
      try { await this._open(code, false, TRY_MS); this.retrying = false; this.onBack(); return; } catch { if (turn === this._turn) this.room = code; }   // a goodbye may have ended it meanwhile
      left -= Math.min(now() - t0, RETRY_MS + TRY_MS + 500);
    }
    if (turn === this._turn) this._closed('lost');
  }
  _closed(why) { this.close(); this.onClosed(why); }

  _tick() {
    const t = now(), slept = t - this._last > PING_MS * 3; this._last = t;
    if (!this.connected) return;
    this.send({ k: 'ping' });
    // Our own page stood still (a hidden tab, a locked phone): the silence was ours, so everyone gets a new chance.
    if (slept) { for (const c of this.conns.values()) c.seen = t; for (const id of this._seen.keys()) this._seen.set(id, t); return; }
    if (this.local) { for (const [id, s] of this._seen) if (t - s > SILENT_MS) { this._seen.delete(id); this.onMessage({ k: 'bye', id }); } return; }
    // Only a link that is open can be silent: one still on its way in has its own twenty seconds (_welcomeIn).
    for (const [id, c] of [...this.conns]) if (c.conn.open && t - c.seen > SILENT_MS) { if (this.isHost) this._gone(id); else this._lost(this.peer); }
  }

  _relay(d, except) { for (const [id, c] of this.conns) if (id !== except && c.ok && c.conn.open) c.conn.send(d); }
  send(d) {
    if (!this.connected) return;
    if (this.local) this.chan.postMessage({ ...d, id: this.id });
    else if (this.isHost) this._relay({ ...d, id: 'host' });
    else { const c = this.conns.get('host'); if (c && c.conn.open) c.conn.send(d); }
  }
  // Host only: to one guest.
  sendTo(id, d) {
    if (!this.connected) return;
    if (this.local) this.chan.postMessage({ ...d, id: this.id, to: id });
    else { const c = this.conns.get(id); if (c && c.conn.open) c.conn.send({ ...d, id: 'host' }); }
  }
  _drop() {
    this.connected = false; this.room = null;   // no room: the solo game can pause again
    const { chan, peer } = this;
    this.conns.clear(); this._seen.clear(); this.limit = new Limiter(); this.peer = null; this.chan = null;
    try { chan?.close(); peer?.destroy(); } catch { /* already closed */ }
  }
  // Also cancels a room that is still being opened or joined, and the tries to get back in.
  close() { this._turn++; this.retrying = false; const f = this._fail; if (f) f('', { cancelled: true }); this._drop(); }
}
