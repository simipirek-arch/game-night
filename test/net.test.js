// The client's connection: when is it given up?
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNet } from '../client/game/net.js';

test('client: a page that was busy keeps its connection, a silent server does not', () => {
  let clock = 1000, socket = null;
  const old = [globalThis.WebSocket, globalThis.location, performance.now];
  globalThis.WebSocket = class { constructor() { socket = this; this.readyState = 1; this.bufferedAmount = 0; this.closed = 0; } send() {} close() { this.closed++; } };
  globalThis.location = { protocol: 'http:', host: 'x' };
  performance.now = () => clock;
  try {
    const net = createNet({});
    net.connect('A', null);
    socket.onopen();
    const run = (ms) => { for (const end = clock + ms; clock < end;) { clock += 100; net.tick(); } };
    run(2000);
    clock += 25000; // the page builds a map
    net.tick(); run(1000);
    assert.equal(socket.closed, 0);
    run(12000);
    assert.ok(socket.closed > 0);
  } finally { [globalThis.WebSocket, globalThis.location, performance.now] = old; }
});
