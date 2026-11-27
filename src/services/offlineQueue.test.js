import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { supabase } from "../supabaseClient.js";
import { enqueue, flushQueue, getQueueStatus } from "./offlineQueue.js";

const QUEUE_KEY = "fitlab-offline-queue";
const storage = new Map();
const listeners = new Map();

globalThis.localStorage = {
  getItem(key) {
    return storage.get(key) ?? null;
  },
  setItem(key, value) {
    storage.set(key, String(value));
  },
};

globalThis.window = {
  dispatchEvent() {},
  addEventListener(name, callback) {
    listeners.set(name, callback);
  },
  removeEventListener(name) {
    listeners.delete(name);
  },
  setTimeout() {
    return 1;
  },
  clearTimeout() {},
};

Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { onLine: true },
});

beforeEach(() => {
  storage.clear();
  supabase.auth.getSession = async () => ({
    data: { session: { user: { id: "user-1" } } },
    error: null,
  });
});

test("stores queued operations for the authenticated account", async () => {
  const operation = await enqueue({ type: "test", payload: { value: 1 } });
  const saved = JSON.parse(storage.get(QUEUE_KEY));

  assert.equal(operation.userId, "user-1");
  assert.equal(saved[0].userId, "user-1");
  assert.equal(getQueueStatus().count, 1);
});

test("preserves failures with retry details and removes them after success", async () => {
  const originalNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;

  try {
    await enqueue({ type: "save", payload: { value: 1 } });
    await flushQueue({ save: async () => { throw new Error("Temporary service failure"); } });

    const failed = getQueueStatus();
    assert.equal(failed.count, 1);
    assert.equal(failed.failedCount, 1);
    assert.equal(failed.lastError, "Temporary service failure");

    now += 2_000;
    await flushQueue({ save: async () => {} });
    assert.equal(getQueueStatus().count, 0);
  } finally {
    Date.now = originalNow;
  }
});

test("coalesces overlapping flushes and preserves operations enqueued during sync", async () => {
  await enqueue({ type: "save", payload: { value: 1 } });
  let releaseHandler;
  let startedHandler;
  const handlerStarted = new Promise((resolve) => { startedHandler = resolve; });
  const handlerGate = new Promise((resolve) => { releaseHandler = resolve; });
  let calls = 0;
  const handlers = {
    save: async () => {
      calls += 1;
      startedHandler();
      await handlerGate;
    },
  };

  const firstFlush = flushQueue(handlers);
  await handlerStarted;
  const overlappingFlush = flushQueue(handlers);
  const newOperation = await enqueue({ type: "save", payload: { value: 2 } });
  releaseHandler();
  await Promise.all([firstFlush, overlappingFlush]);

  const remaining = JSON.parse(storage.get(QUEUE_KEY));
  assert.equal(calls, 1);
  assert.deepEqual(remaining.map((operation) => operation.id), [newOperation.id]);
});

test("does not synchronize operations owned by another account", async () => {
  storage.set(QUEUE_KEY, JSON.stringify([{
    id: "other-account-op",
    userId: "user-2",
    type: "save",
    payload: {},
  }]));
  let calls = 0;

  await flushQueue({ save: async () => { calls += 1; } });

  assert.equal(calls, 0);
  assert.equal(getQueueStatus().count, 1);
});
