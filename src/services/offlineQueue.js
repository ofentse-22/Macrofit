import { supabase } from "../supabaseClient.js";

const QUEUE_KEY = "fitlab-offline-queue";
const EVENT_NAME = "fitlab-offline-queue-changed";
const MAX_RETRY_DELAY_MS = 5 * 60 * 1000;

let activeFlush = null;
let retryTimer = null;

function readQueue() {
  let serialized;
  try {
    serialized = localStorage.getItem(QUEUE_KEY);
  } catch (error) {
    throw new Error(`Unable to read pending changes from browser storage: ${error.message}`, { cause: error });
  }
  if (!serialized) return [];

  let queue;
  try {
    queue = JSON.parse(serialized);
  } catch (error) {
    throw new Error(`Pending changes are unreadable and were preserved: ${error.message}`, { cause: error });
  }
  if (!Array.isArray(queue)) {
    throw new Error("Pending changes are invalid and were preserved.");
  }
  return queue;
}

function writeQueue(queue) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch (error) {
    throw new Error(`Unable to save pending changes to browser storage: ${error.message}`, { cause: error });
  }
  window.dispatchEvent(new Event(EVENT_NAME));
}

function withQueueLock(action) {
  if (navigator.locks?.request) {
    return navigator.locks.request(`${QUEUE_KEY}-lock`, action);
  }
  return action();
}

function scheduleRetry(handlers, retryAt) {
  if (typeof window === "undefined") return;
  if (retryTimer !== null) window.clearTimeout(retryTimer);
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    flushQueue(handlers).catch((error) => {
      console.error("Unable to retry pending changes:", error);
    });
  }, Math.max(0, retryAt - Date.now()));
}

export function getQueueStatus() {
  try {
    const queue = readQueue();
    let lastError = "";
    let lastAttemptAt = "";
    for (const operation of queue) {
      if (operation.lastError && operation.lastAttemptAt >= lastAttemptAt) {
        lastError = operation.lastError;
        lastAttemptAt = operation.lastAttemptAt;
      }
    }

    return {
      count: queue.length,
      failedCount: queue.filter((operation) => operation.lastError).length,
      unassignedCount: queue.filter((operation) => !operation.userId).length,
      lastError,
      storageError: "",
    };
  } catch (error) {
    return {
      count: 0,
      failedCount: 0,
      unassignedCount: 0,
      lastError: "",
      storageError: error.message,
    };
  }
}

export function getQueueSize() {
  return readQueue().length;
}

export async function enqueue(operation) {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(`Cannot queue changes without an active account session: ${error.message}`);
  const userId = data.session?.user?.id;
  if (!userId) throw new Error("Sign in before queuing changes for synchronization.");

  const queuedOperation = {
    ...operation,
    id: operation.id || crypto.randomUUID(),
    clientId: operation.clientId || operation.payload?.id || crypto.randomUUID(),
    userId,
    attempts: 0,
    nextAttemptAt: 0,
    lastError: "",
    createdAt: new Date().toISOString(),
  };

  await withQueueLock(async () => {
    writeQueue([...readQueue(), queuedOperation]);
  });
  return queuedOperation;
}

function findQueuedCreate(queue, clientId) {
  return queue.findIndex((operation) => (
    operation.clientId === clientId
    && (operation.type === "nutritionLog" || operation.type === "weightLog")
  ));
}

export function updateQueuedCreate(clientId, updates) {
  const queue = readQueue();
  const index = findQueuedCreate(queue, clientId);
  if (index < 0) return false;
  queue[index] = {
    ...queue[index],
    payload: { ...queue[index].payload, ...updates },
    lastError: "",
    nextAttemptAt: 0,
  };
  writeQueue(queue);
  return true;
}

export function cancelQueuedCreate(clientId) {
  const queue = readQueue();
  const index = findQueuedCreate(queue, clientId);
  if (index < 0) return false;
  queue.splice(index, 1);
  writeQueue(queue);
  return true;
}

export function flushQueue(handlers) {
  if (!navigator.onLine) return Promise.resolve(getQueueStatus());
  if (activeFlush) return activeFlush;

  activeFlush = withQueueLock(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error(`Unable to check the active account before syncing: ${error.message}`);
    const userId = data.session?.user?.id;
    if (!userId) return { ...getQueueStatus(), blocked: true };

    const queue = readQueue();
    const now = Date.now();
    const ready = queue.filter((operation) => (
      operation.userId === userId
      && (!Number.isFinite(operation.nextAttemptAt) || operation.nextAttemptAt <= now)
    ));
    if (!ready.length) {
      const nextRetryAt = queue
        .filter((operation) => operation.userId === userId && operation.lastError && operation.nextAttemptAt > now)
        .reduce((earliest, operation) => Math.min(earliest, operation.nextAttemptAt), Infinity);
      if (Number.isFinite(nextRetryAt)) scheduleRetry(handlers, nextRetryAt);
      return getQueueStatus();
    }

    const succeededIds = new Set();
    const failedById = new Map();
    for (const operation of ready) {
      try {
        const handler = handlers[operation.type];
        if (typeof handler !== "function") {
          throw new Error(`No synchronization handler is registered for "${operation.type}".`);
        }
        await handler(operation.payload);
        succeededIds.add(operation.id);
      } catch (error) {
        const attempts = (Number(operation.attempts) || 0) + 1;
        const retryDelay = Math.min(1000 * (2 ** Math.min(attempts - 1, 8)), MAX_RETRY_DELAY_MS);
        failedById.set(operation.id, {
          ...operation,
          attempts,
          lastAttemptAt: new Date().toISOString(),
          nextAttemptAt: Date.now() + retryDelay,
          lastError: (error?.message || String(error)).slice(0, 240),
        });
      }
    }

    const latestQueue = readQueue();
    const remaining = latestQueue
      .filter((operation) => !succeededIds.has(operation.id))
      .map((operation) => failedById.get(operation.id) || operation);
    writeQueue(remaining);

    const nextRetryAt = remaining
      .filter((operation) => operation.userId === userId && operation.lastError)
      .reduce((earliest, operation) => Math.min(earliest, operation.nextAttemptAt), Infinity);
    if (Number.isFinite(nextRetryAt)) scheduleRetry(handlers, nextRetryAt);
    return getQueueStatus();
  }).finally(() => {
    activeFlush = null;
  });

  return activeFlush;
}

export function subscribeQueue(callback) {
  const update = () => callback(getQueueStatus());
  window.addEventListener(EVENT_NAME, update);
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(EVENT_NAME, update);
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
    window.removeEventListener("storage", update);
  };
}
