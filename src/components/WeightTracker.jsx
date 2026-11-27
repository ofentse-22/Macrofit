import { useState, useEffect, useCallback } from "react";
import "./WeightTracker.css";
import { goalsService, weightService } from "../services/supabaseService";
import { cancelQueuedCreate, enqueue, updateQueuedCreate } from "../services/offlineQueue";
import { getLocalDate } from "../services/dateUtils";

function WeightCard({ label, value, unit, color }) {
  return (
    <div className="weight-card" style={{ borderLeftColor: color }}>
      <span className="weight-label">{label}</span>
      <div className="weight-value">
        {value}
        <span className="weight-unit">{unit}</span>
      </div>
    </div>
  );
}

function ProgressChart({ data, valueKey, labelKey, color = "#60a5fa" }) {
  const normalizedData = (Array.isArray(data) ? data : [])
    .map((entry) => ({
      ...entry,
      [valueKey]: Number.isFinite(Number(entry?.[valueKey])) ? Number(entry[valueKey]) : 0,
    }));
  const safeData = normalizedData.length > 0 ? normalizedData : [{ [labelKey]: "No data", [valueKey]: 0 }];
  const values = safeData.map((entry) => entry[valueKey]);
  const min = Math.min(...values) - 0.5;
  const max = Math.max(...values) + 0.5;

  const points = values.map((value, index) => {
    const x = 8 + (index * 84) / Math.max(values.length - 1, 1);
    const y = 88 - ((value - min) / (max - min || 1)) * 72;
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="progress-chart">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <line x1="8" y1="16" x2="92" y2="16" className="chart-grid" />
        <line x1="8" y1="52" x2="92" y2="52" className="chart-grid" />
        <line x1="8" y1="88" x2="92" y2="88" className="chart-grid" />
        <polyline points={points} className="chart-line" style={{ stroke: color }} />
        {points.split(" ").map((point, i) => {
          const [cx, cy] = point.split(",");
          return <circle key={i} cx={cx} cy={cy} r="2" className="chart-dot" style={{ fill: color }} />;
        })}
      </svg>
      <div className="chart-labels">
        {safeData.map((entry, index) => (
          <span key={index}>{entry[labelKey]}</span>
        ))}
      </div>
    </div>
  );
}

export default function WeightTracker({ autoOpen = false }) {
  const [weightHistory, setWeightHistory] = useState([]);
  // Weight goals now come exclusively from Supabase; the localStorage migration is complete.
  const [weightGoals, setWeightGoals] = useState({});

  const [showWeightForm, setShowWeightForm] = useState(autoOpen);
  const [newWeight, setNewWeight] = useState("");
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalForm, setGoalForm] = useState(weightGoals);
  const [offlineMessage, setOfflineMessage] = useState("");

  useEffect(() => {
    goalsService.getGoal().then((goal) => {
      if (!goal) return;
      const savedGoals = { startingWeight: goal.current_weight_kg || "", goalWeight: goal.target_weight_kg || "" };
      setWeightGoals(savedGoals);
      setGoalForm(savedGoals);
    }).catch(() => {});
  }, []);

  const loadWeightHistory = useCallback(async () => {
    const logs = await weightService.getLogsForRange("2000-01-01", getLocalDate());
    return logs.slice().reverse().map((log) => ({
      id: log.id,
      date: log.weight_date,
      weight: Number(log.weight_kg),
      addedAt: log.created_at,
    }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(async () => {
      if (cancelled) return;
      const logs = await loadWeightHistory();
      if (!cancelled) {
        setWeightHistory(logs);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [loadWeightHistory]);

  const today = getLocalDate();
  const todayEntry = weightHistory.find((entry) => entry.date === today);

  // Calculate weekly average
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoDate = getLocalDate(weekAgo);

  const weekHistory = weightHistory.filter((entry) => entry.date >= weekAgoDate);
  const weeklyAverage = weekHistory.length > 0
    ? (weekHistory.reduce((sum, entry) => sum + entry.weight, 0) / weekHistory.length).toFixed(1)
    : "N/A";

  const currentWeight = todayEntry ? todayEntry.weight : null;
  const previousWeight = weightHistory.length > 1 ? weightHistory[1].weight : null;
  const startingWeight = Number(weightGoals.startingWeight) || null;
  const goalWeight = Number(weightGoals.goalWeight) || null;

  const weightChange = previousWeight && currentWeight 
    ? (currentWeight - previousWeight).toFixed(1)
    : null;

  const totalChange = startingWeight && currentWeight
    ? (currentWeight - startingWeight).toFixed(1)
    : null;

  const remainingKg = goalWeight && currentWeight
    ? Math.max(0, (goalWeight - currentWeight).toFixed(1))
    : null;

  // Estimate days to goal
  let estimatedDays = null;
  if (weightHistory.length >= 7) {
    const recentHistory = weightHistory.slice(0, 7);
    const avgWeeklyChange = (
      (recentHistory[0].weight - recentHistory[6].weight) / 7
    ).toFixed(3);

    if (goalWeight && currentWeight && avgWeeklyChange !== "0.000") {
      const daysNeeded = Math.abs((goalWeight - currentWeight) / (avgWeeklyChange / 7));
      estimatedDays = Math.round(daysNeeded);
    }
  }

  const addWeight = async (e) => {
    e.preventDefault();
    if (!newWeight) return;

    try {
      if (!navigator.onLine) {
        const clientId = crypto.randomUUID();
        await enqueue({ type: "weightLog", clientId, payload: { weight: Number(newWeight), date: today } });
        setWeightHistory((current) => [{ id: clientId, date: today, weight: Number(newWeight), addedAt: new Date().toISOString() }, ...current]);
      } else {
        await weightService.addLog(Number(newWeight), today);
      }
      await loadWeightHistory();
      setNewWeight("");
      setShowWeightForm(false);
    } catch (error) { alert(error.message || "Unable to save weight. Please try again."); }
  };

  const saveWeightGoals = async (e) => {
    e.preventDefault();
    const newGoals = {
      startingWeight: Number(goalForm.startingWeight) || null,
      goalWeight: Number(goalForm.goalWeight) || null,
    };
    try {
      await goalsService.upsertGoal({ goal_type: "weight_loss", current_weight_kg: newGoals.startingWeight, target_weight_kg: newGoals.goalWeight });
      setWeightGoals(newGoals);
      setShowGoalForm(false);
    } catch {
      alert("Unable to save weight goals. Please try again.");
    }
  };

  const deleteEntry = async (id) => {
    if (!window.confirm("Delete this weight entry?")) return;
    try {
      if (cancelQueuedCreate(id)) {
        setWeightHistory((current) => current.filter((entry) => entry.id !== id));
        setOfflineMessage("Weight deletion queued and will sync when you are online.");
      } else if (!navigator.onLine) {
        await enqueue({ type: "weightLogDelete", payload: { id } });
        setWeightHistory((current) => current.filter((entry) => entry.id !== id));
        setOfflineMessage("Weight deletion queued and will sync when you are online.");
      } else if (navigator.onLine) {
        await weightService.deleteLog(id);
        await loadWeightHistory();
      }
    } catch (error) { alert(error.message || "Unable to delete weight entry. Please try again."); }
  };

  const editEntry = async (entry) => {
    const value = window.prompt("Weight (kg)", entry.weight);
    if (value === null || !value.trim() || Number.isNaN(Number(value))) return;
    const weight = Number(value);
    const updates = { weight_kg: weight };
    try {
      if (updateQueuedCreate(entry.id, { weight: weight })) {
        setWeightHistory((current) => current.map((item) => item.id === entry.id ? { ...item, weight } : item));
        setOfflineMessage("Weight edit queued and will sync when you are online.");
      } else if (!navigator.onLine) {
        await enqueue({ type: "weightLogUpdate", payload: { id: entry.id, updates } });
        setWeightHistory((current) => current.map((item) => item.id === entry.id ? { ...item, weight } : item));
        setOfflineMessage("Weight edit queued and will sync when you are online.");
      } else if (navigator.onLine) {
        await weightService.updateLog(entry.id, updates);
        await loadWeightHistory();
      }
    } catch (error) { alert(error.message || "Unable to edit weight entry. Please try again."); }
  };

  const clearAll = async () => {
    if (!window.confirm("Clear all weight history? This cannot be undone.")) return;
    try {
      if (!navigator.onLine) {
        await Promise.all(weightHistory.map(async (entry) => {
          if (!cancelQueuedCreate(entry.id)) {
            await enqueue({ type: "weightLogDelete", payload: { id: entry.id } });
          }
        }));
        setOfflineMessage("Weight history clearing queued and will sync when you are online.");
      } else {
        await weightService.deleteAll();
      }
      setWeightHistory([]);
    } catch (error) { alert(error.message || "Unable to clear weight history. Please try again."); }
  };

  const recentTrendData = weightHistory.slice(0, 10).reverse();

  return (
    <div className="weight-tracker-container">
      {offlineMessage && <p className="offline-notice" role="status">{offlineMessage}</p>}
      <div className="weight-header">
        <h2>Weight Tracker</h2>
        <div className="weight-header-buttons">
          <button onClick={() => setShowGoalForm(!showGoalForm)} className="btn-secondary">
            {showGoalForm ? "Cancel" : "Set Goals"}
          </button>
          <button onClick={clearAll} className="btn-danger">
            Clear All
          </button>
        </div>
      </div>

      {showGoalForm && (
        <form onSubmit={saveWeightGoals} className="weight-goals-form">
          <h3>Weight Goals</h3>
          <div className="form-grid">
            <div className="form-group">
              <label>Starting Weight (kg)</label>
              <input
                type="number"
                value={goalForm.startingWeight || ""}
                onChange={(e) => setGoalForm({ ...goalForm, startingWeight: e.target.value })}
                min="30"
                max="300"
                step="0.1"
                placeholder="0.0"
              />
            </div>
            <div className="form-group">
              <label>Goal Weight (kg)</label>
              <input
                type="number"
                value={goalForm.goalWeight || ""}
                onChange={(e) => setGoalForm({ ...goalForm, goalWeight: e.target.value })}
                min="30"
                max="300"
                step="0.1"
                placeholder="0.0"
              />
            </div>
          </div>
          <button type="submit" className="btn-primary">Save Goals</button>
        </form>
      )}

      <div className="weight-summary">
        <div className="summary-row">
          <div className="summary-section">
            <h3>Current Status</h3>
            <div className="cards-grid">
              <WeightCard
                label="Today's Weight"
                value={currentWeight !== null ? currentWeight.toFixed(1) : "--"}
                unit="kg"
                color="#3b82f6"
              />
              <WeightCard
                label="Previous Weight"
                value={previousWeight !== null ? previousWeight.toFixed(1) : "--"}
                unit="kg"
                color="#8b5cf6"
              />
              <WeightCard
                label="Weekly Average"
                value={weeklyAverage !== "N/A" ? weeklyAverage : "N/A"}
                unit="kg"
                color="#06b6d4"
              />
              <WeightCard
                label="Weight Change"
                value={weightChange !== null ? (weightChange > 0 ? "+" : "") + weightChange : "--"}
                unit="kg"
                color={weightChange > 0 ? "#f87171" : "#4ade80"}
              />
            </div>
          </div>

          {(startingWeight || goalWeight) && (
            <div className="summary-section goals-section">
              <h3>Goal Progress</h3>
              <div className="cards-grid">
                {startingWeight && (
                  <WeightCard
                    label="Starting Weight"
                    value={startingWeight.toFixed(1)}
                    unit="kg"
                    color="#f59e0b"
                  />
                )}
                {goalWeight && (
                  <WeightCard
                    label="Goal Weight"
                    value={goalWeight.toFixed(1)}
                    unit="kg"
                    color="#10b981"
                  />
                )}
                {totalChange !== null && startingWeight && (
                  <WeightCard
                    label="Total Change"
                    value={(totalChange > 0 ? "+" : "") + totalChange}
                    unit="kg"
                    color={totalChange > 0 ? "#f87171" : "#4ade80"}
                  />
                )}
                {remainingKg !== null && (
                  <WeightCard
                    label="Remaining"
                    value={remainingKg}
                    unit="kg"
                    color="#ec4899"
                  />
                )}
              </div>
              {estimatedDays !== null && (
                <div className="estimated-goal">
                  <p>
                    <strong>Estimated goal date:</strong> {new Date(new Date().getTime() + estimatedDays * 24 * 60 * 60 * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  <p className="small">Based on {weightHistory.length >= 7 ? "recent trends" : "limited data"}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {recentTrendData.length > 0 && (
        <div className="weight-chart-section">
          <h3>Weight Trend</h3>
          <ProgressChart
            data={recentTrendData}
            valueKey="weight"
            labelKey="date"
            color="#3b82f6"
          />
        </div>
      )}

      <div className="weight-entry-section">
        <div className="entry-header">
          <h3>📝 Weight Log</h3>
          <button onClick={() => setShowWeightForm(!showWeightForm)} className="btn-primary">
            {showWeightForm ? "Cancel" : "Add Weight"}
          </button>
        </div>

        {showWeightForm && (
          <form onSubmit={addWeight} className="weight-entry-form">
            <div className="form-group">
              <label>Weight (kg)</label>
              <input
                type="number"
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                min="30"
                max="300"
                step="0.1"
                placeholder="Enter weight"
                autoFocus
              />
            </div>
            <button type="submit" className="btn-primary">Log Weight</button>
          </form>
        )}

        <div className="weight-history">
          {weightHistory.length === 0 ? (
            <p className="no-entries">No weight entries yet. Add your first weight entry!</p>
          ) : (
            <div className="history-table">
              <div className="table-header">
                <span className="col-date">Date</span>
                <span className="col-weight">Weight</span>
                <span className="col-change">Change</span>
                <span className="col-action">Action</span>
              </div>
              {weightHistory.map((entry, index) => {
                const prevEntry = weightHistory[index + 1];
                const change = prevEntry ? (entry.weight - prevEntry.weight).toFixed(1) : null;

                return (
                  <div key={entry.id} className="table-row">
                    <span className="col-date">
                      {new Date(`${entry.date}T00:00:00`).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    <span className="col-weight">{entry.weight.toFixed(1)} kg</span>
                    <span className="col-change">
                      {change !== null ? (
                        <span className={change > 0 ? "positive" : "negative"}>
                          {change > 0 ? "+" : ""}{change} kg
                        </span>
                      ) : (
                        "—"
                      )}
                    </span>
                    <span className="col-action">
                      <button onClick={() => editEntry(entry)} className="btn-secondary" type="button">Edit</button>
                      <button
                        onClick={() => deleteEntry(entry.id)}
                        className="btn-remove"
                        aria-label="Delete entry"
                      >
                        ✕
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
