// WebSocket connection: hello, reconnect with backoff, server clock and round-trip estimation.
import { createDecoder } from '../../shared/snapshot.js';

const TOKEN_KEY = 'bgn.token';
const PING_FAST = 700, PING_SLOW = 2500;
const STALL_MS = 1000, SILENCE_MS = 12000; // building a map keeps a slow server busy for up to 5 s
const CONNECT_MS = 10000; // give up on a connection attempt that hangs

function store(value) {
  try {
    if (value === undefined) return sessionStorage.getItem(TOKEN_KEY);
    if (value === null) sessionStorage.removeItem(TOKEN_KEY); else sessionStorage.setItem(TOKEN_KEY, value);
  } catch { /* storage may be blocked; the token then lasts as long as the page */ }
  return value ?? null;
}

/** handlers: {[messageType]: fn(msg), open, lost, fatal} */
export function createNet(handlers) {
  let ws = null, wanted = null, tries = 0, retryTimer = 0, token = store(), room = null;
  let nextPing = 0, pings = 0, lastMessage = 0, lastTick = 0;
  const decoder = createDecoder();
  const samples = []; // {rtt, offset}, newest last

  const net = {
    id: null, room: null, ping: 0, offset: Date.now() - performance.now(), connected: false,
    /** Estimated server time in milliseconds. */
    now: () => performance.now() + net.offset,
    connect(name, roomCode) {
      net.leave();
      wanted = { name }; room = roomCode; tries = 0;
      open();
    },
    leave() {
      wanted = null;
      clearTimeout(retryTimer);
      if (ws) { const old = ws; ws = null; old.close(1000); }
      net.connected = false; net.id = null; net.room = null;
    },
    /** Forget the seat in the room, so the next hello makes a new player. */
    forget() { token = null; store(null); },
    send(msg) { if (net.connected && ws.readyState === 1) ws.send(JSON.stringify(msg)); },
    /** Drop outgoing state updates while the socket is congested. */
    congested: () => ws !== null && ws.bufferedAmount > 20000,
    tick() {
      if (!net.connected) return;
      const t = performance.now();
      if (t >= nextPing) {
        nextPing = t + (pings++ < 6 ? PING_FAST : PING_SLOW);
        net.send({ t: 'ping', c: t });
      }
      // A page that was busy (loading a map) or asleep has not read its messages yet: that says nothing about the connection.
      if (t - lastTick > STALL_MS) lastMessage = t;
      lastTick = t;
      if (t - lastMessage > SILENCE_MS) ws.close(); // half-open connection
    },
    samples,
  };

  function open() {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${scheme}://${location.host}/ws`);
    ws = socket;
    socket.binaryType = 'arraybuffer';
    decoder.reset();
    setTimeout(() => { if (socket.readyState === 0) socket.close(); }, CONNECT_MS);
    socket.onopen = () => {
      if (ws !== socket) return;
      net.connected = true; nextPing = 0; pings = 0; samples.length = 0; lastMessage = performance.now();
      net.send({ t: 'hello', name: wanted.name, room, token, ...handlers.hello?.() });
    };
    socket.onmessage = (e) => {
      if (ws !== socket) return;
      lastMessage = performance.now();
      let msg;
      try { msg = decoder.decode(e.data); } catch { return; }
      if (msg) receive(msg);
    };
    socket.onclose = () => {
      if (ws !== socket) return;
      const was = net.connected;
      net.connected = false; ws = null;
      if (!wanted) return;
      handlers.lost?.(was, tries);
      retryTimer = setTimeout(open, Math.min(5000, 400 * 1.7 ** tries++));
    };
  }

  function receive(msg) {
    if (msg.t === 'welcome') {
      const again = net.id !== null;
      tries = 0;
      net.id = msg.id; net.room = room = msg.room;
      token = store(msg.token);
      if (!samples.length) net.offset = msg.now - performance.now();
      handlers.welcome?.(msg, again);
    } else if (msg.t === 'pong') {
      const t = performance.now(), rtt = t - msg.c;
      samples.push({ rtt, offset: msg.now + rtt / 2 - t });
      if (samples.length > 12) samples.shift();
      // The fastest round trip has the least queueing error.
      let best = samples[0];
      for (const s of samples) if (s.rtt < best.rtt) best = s;
      const jump = best.offset - net.offset;
      net.offset += Math.abs(jump) > 150 || samples.length < 4 ? jump : jump * 0.3;
      net.ping = net.ping ? net.ping + (rtt - net.ping) * 0.3 : rtt;
    } else if (msg.t === 'err' && msg.fatal) {
      net.leave();
      net.forget();
      handlers.err?.(msg);
    } else handlers[msg.t]?.(msg);
  }
  return net;
}
