import { useEffect, useState } from "react";
import { getQueueStatus, subscribeQueue } from "../services/offlineQueue";

export default function SyncIndicator({ syncError = "" }) {
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [queue, setQueue] = useState(getQueueStatus);

  useEffect(() => {
    const update = () => {
      setOffline(!navigator.onLine);
      setQueue(getQueueStatus());
    };
    const unsubscribe = subscribeQueue(update);
    update();
    return unsubscribe;
  }, []);

  if (queue.storageError || syncError) {
    const error = queue.storageError || syncError;
    return <div className="sync-indicator" role="alert">Unable to synchronize pending changes: {error}</div>;
  }
  if (!offline && queue.count === 0) return null;

  return (
    <div className="sync-indicator" role="status" aria-live="polite">
      {offline
        ? `Offline - ${queue.count} change${queue.count === 1 ? "" : "s"} waiting to sync`
        : `${queue.count} change${queue.count === 1 ? "" : "s"} queued for sync`}
      {queue.unassignedCount > 0 && <span> Some older changes are not linked to an account and will not sync automatically.</span>}
      {queue.failedCount > 0 && <span> Last sync error: {queue.lastError || "The operation failed."} Retrying automatically.</span>}
    </div>
  );
}
