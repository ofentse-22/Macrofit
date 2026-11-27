import { useEffect, useMemo, useState } from "react";
import "./WorkoutTracker.css";
import exerciseLibrary from "../data/exercises";
import { getRemoteExercises, mergeExerciseCatalog, normalizeExerciseName } from "../services/exerciseCatalogService";
import RestTimer from "./RestTimer";
import ExerciseImage from "./ExerciseImage";
import { enqueue } from '../services/offlineQueue';
import { workoutService } from '../services/supabaseService';

function getExerciseImage(exercise, catalog) {
  const normalizedName = normalizeExerciseName(exercise.name);
  const libraryExercise = catalog.find((item) => normalizeExerciseName(item.name) === normalizedName);
  return libraryExercise?.image || exercise.image_url || null;
}

function getExerciseBaseName(name) {
  return String(name || "").replace(/\s*(?:[-:]\s*)?variation\s*\d+\s*$/i, "").trim();
}

export default function WorkoutTracker() {
  const [catalogExercises, setCatalogExercises] = useState(exerciseLibrary);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [exercises, setExercises] = useState([]);
  const [category, setCategory] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [exerciseName, setExerciseName] = useState("");
  const [sets, setSets] = useState("");
  const [reps, setReps] = useState("");
  const [weight, setWeight] = useState("");
  const [restTime, setRestTime] = useState("60");
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    getRemoteExercises()
      .then((remoteExercises) => {
        if (!active) return;
        setCatalogExercises(mergeExerciseCatalog(exerciseLibrary, remoteExercises));
        setCatalogLoading(false);
      })
      .catch((error) => {
        console.error("Unable to load online exercise catalog:", error);
        if (!active) return;
        setCatalogError("Online exercise search is unavailable. You can still use the offline exercises.");
        setCatalogLoading(false);
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    const loadExercises = async () => {
      const data = await workoutService.getWorkouts();
      setExercises((data || []).map((exercise) => ({
        ...exercise,
        sets: Number.isFinite(Number(exercise.sets)) ? Number(exercise.sets) : 0,
        reps: Number.isFinite(Number(exercise.reps)) ? Number(exercise.reps) : 0,
        completed_sets: Number.isFinite(Number(exercise.completed_sets)) ? Number(exercise.completed_sets) : 0,
        rest_time_seconds: Number.isFinite(Number(exercise.rest_time_seconds)) ? Number(exercise.rest_time_seconds) : 60,
      })));
      setLoading(false);
    };

    loadExercises().catch((error) => {
      console.error("Error loading workouts:", error);
      setLoadError(error.message || "Unable to load your workout.");
      setLoading(false);
    });
  }, []);

  const filteredExercises = useMemo(() => {
    if (!category) return [];

    const normalizedQuery = searchTerm.trim().toLowerCase();
    const uniqueExercises = new Map();
    catalogExercises.forEach((exercise) => {
      const baseName = getExerciseBaseName(exercise.name);
      const matchesCategory = exercise.category === category;
      const matchesSearch = normalizedQuery.length === 0 || baseName.toLowerCase().includes(normalizedQuery);
      const identity = normalizeExerciseName(baseName);
      if (matchesCategory && matchesSearch && identity && !uniqueExercises.has(identity)) {
        uniqueExercises.set(identity, exercise);
      }
    });
    return [...uniqueExercises.values()];
  }, [catalogExercises, category, searchTerm]);

  const clearForm = () => {
    setCategory("");
    setSearchTerm("");
    setExerciseName("");
    setSets("");
    setReps("");
    setWeight("");
    setRestTime("60");
  };

  const addExercise = async () => {
    if (!exerciseName || !sets || !reps) {
      alert("Please select Category, Exercise, and fill Sets & Reps");
      return;
    }

    const selected = catalogExercises.find(ex => ex.name === exerciseName);

    const newExercise = {
      name: exerciseName,
      category,
      image_url: selected?.image || null,
      instructions: selected?.instructions || null,
      sets: parseInt(sets),
      reps: parseInt(reps),
      weight_kg: weight ? parseFloat(weight) : null,
      rest_time_seconds: parseInt(restTime),
      completed_sets: 0
    };

    try {
      const saved = await workoutService.addWorkout(newExercise);
      alert("Exercise added successfully!");
      setExercises(prev => [saved, ...prev]);
      clearForm();
    } catch (error) { alert(error.message || "Unable to save exercise. Please try again."); }
  };

  const updateExercise = async () => {
    if (!exerciseName || !sets || !reps) return;
    const nextSets = Number(sets);
    const nextReps = Number(reps);
    const nextRestTime = Number(restTime) || 60;

    const updates = {
        name: exerciseName,
        sets: nextSets,
        reps: nextReps,
        weight_kg: weight ? parseFloat(weight) : null,
        rest_time_seconds: nextRestTime,
    };

    try {
      if (!navigator.onLine) {
        await enqueue({ type: "workoutUpdate", payload: { id: editingId, updates } });
      } else {
        await workoutService.updateWorkout(editingId, updates);
      }
      alert(navigator.onLine ? "Exercise updated!" : "Exercise edit queued and will sync when you are online.");
      setExercises(current => current.map(ex => 
        ex.id === editingId 
          ? { ...ex, name: exerciseName, sets: nextSets, reps: nextReps, weight_kg: weight ? parseFloat(weight) : null, rest_time_seconds: nextRestTime }
          : ex
      ));
      setEditingId(null);
      clearForm();
    } catch (error) { alert(error.message || "Unable to update exercise. Please try again."); }
  };

  const deleteExercise = async (id) => {
    if (!window.confirm("Delete this exercise?")) return;

    try {
      if (!navigator.onLine) {
        await enqueue({ type: "workoutDelete", payload: { id } });
      } else {
        await workoutService.deleteWorkout(id);
      }
      setExercises(current => current.filter(ex => ex.id !== id));
    } catch (error) { alert(error.message || "Unable to delete exercise. Please try again."); }
  };

  const editExercise = (exercise) => {
    setEditingId(exercise.id);
    setExerciseName(exercise.name);
    setSets(exercise.sets.toString());
    setReps(exercise.reps.toString());
    setWeight(exercise.weight_kg?.toString() || "");
    setRestTime(exercise.rest_time_seconds?.toString() || "60");
    setCategory(exercise.category);
  };

  const completeSet = async (id) => {
    const exercise = exercises.find(ex => ex.id === id);
    if (!exercise) return;
    const completedSets = Number.isFinite(Number(exercise.completed_sets)) ? Number(exercise.completed_sets) : 0;
    const totalSets = Number.isFinite(Number(exercise.sets)) ? Number(exercise.sets) : 0;
    if (totalSets < 1 || completedSets >= totalSets) return;
    const nextCompletedSets = Math.min(completedSets + 1, totalSets);
    const completedAt = new Date().toISOString();
    if (!navigator.onLine) {
      await enqueue({ type: "workoutSet", payload: { id, completedAt } });
      setExercises(current => current.map(ex => ex.id === id ? { ...ex, completed_sets: nextCompletedSets, last_completed_at: completedAt } : ex));
      return;
    }
    try {
      await workoutService.completeSet(id, completedAt);
      setExercises(current => current.map(ex => 
        ex.id === id 
          ? { ...ex, completed_sets: nextCompletedSets, last_completed_at: completedAt }
          : ex
      ));
    } catch (error) { alert(error.message || "Unable to complete set. Please try again."); }
  };

  const resetExercise = async (id) => {
    try {
      if (!navigator.onLine) {
        await enqueue({ type: "workoutReset", payload: { id } });
      } else {
        await workoutService.resetWorkout(id);
      }
      setExercises(current => current.map(ex => 
        ex.id === id 
          ? { ...ex, completed_sets: 0, last_completed_at: null }
          : ex
      ));
    } catch (error) { alert(error.message || "Unable to reset exercise. Please try again."); }
  };

  const getProgress = (exercise) => {
    return exercise.sets > 0 ? (exercise.completed_sets / exercise.sets) * 100 : 0;
  };

  const clearAllExercises = async () => {
    if (!window.confirm("Clear entire workout?")) return;

    try {
      if (!navigator.onLine) {
        await Promise.all(exercises.map((exercise) => enqueue({
          type: "workoutDelete",
          payload: { id: exercise.id },
        })));
      } else {
        await workoutService.deleteAll();
      }
      setExercises([]);
    } catch (error) { alert(error.message || "Unable to clear workout. Please try again."); }
  };

  return (
    <div className="workout-container">
      <div className="workout-card">
        <h2>Workout Tracker</h2>

        {loading && <p className="workout-loading">Loading your workout...</p>}
        {loadError && <p className="workout-error" role="alert">{loadError}</p>}
        <div className="exercise-form" id="exercise-form">
          <h3>{editingId ? "Edit Exercise" : "Add Exercise"}</h3>

          <div className="form-grid">
            <div className="input-wrapper">
              <label htmlFor="workout-category">Category</label>
              <select id="workout-category" value={category} onChange={(e) => { setCategory(e.target.value); setExerciseName(""); setSearchTerm(""); }}>
                <option value="">Select Category</option>
                <option value="Chest">Chest</option>
                <option value="Back">Back</option>
                <option value="Legs">Legs</option>
                <option value="Shoulders">Shoulders</option>
                <option value="Arms">Arms</option>
                <option value="Core">Core</option>
                <option value="Full Body">Full Body</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="input-wrapper">
              <label htmlFor="workout-exercise-search">Search exercises</label>
              <input 
                id="workout-exercise-search"
                type="text" 
                placeholder="Search by name" 
                value={searchTerm} 
                onChange={(e) => setSearchTerm(e.target.value)} 
                disabled={!category} 
              />
            </div>

            <div className="input-wrapper exercise-picker" role="group" aria-labelledby="workout-exercise-label">
              <label id="workout-exercise-label">Choose an exercise</label>
              <div className="exercise-choice-grid" aria-label="Available exercises">
                {filteredExercises.map((exercise) => {
                  const baseName = getExerciseBaseName(exercise.name);
                  const isSelected = exerciseName
                    ? normalizeExerciseName(exerciseName) === normalizeExerciseName(baseName)
                    : false;
                  return (
                    <button
                      key={normalizeExerciseName(baseName)}
                      type="button"
                      className={`exercise-choice-card${isSelected ? " selected" : ""}`}
                      onClick={() => setExerciseName(exercise.name)}
                      aria-pressed={isSelected}
                    >
                      <ExerciseImage
                        src={exercise.image}
                        name={baseName}
                        className="exercise-choice-image"
                      />
                      <span>{baseName}</span>
                    </button>
                  );
                })}
                {!filteredExercises.length && (
                  <p className="exercise-choice-empty">
                    {category ? "No exercises match your search." : "Choose a category to browse exercises."}
                  </p>
                )}
              </div>
              {catalogLoading && <small>Loading online exercises…</small>}
              {catalogError && <small className="exercise-catalog-error" role="status">{catalogError}</small>}
            </div>

            <div className="input-wrapper">
              <label htmlFor="workout-sets">Sets</label>
              <input id="workout-sets" type="number" placeholder="Number of sets" value={sets} onChange={(e) => setSets(e.target.value)} min="1" />
            </div>

            <div className="input-wrapper">
              <label htmlFor="workout-reps">Reps per Set</label>
              <input id="workout-reps" type="number" placeholder="Reps per set" value={reps} onChange={(e) => setReps(e.target.value)} min="1" />
            </div>

            <div className="input-wrapper">
              <label htmlFor="workout-weight">Weight (kg)</label>
              <input id="workout-weight" type="number" placeholder="Weight in kg" value={weight} onChange={(e) => setWeight(e.target.value)} min="0" step="0.5" />
            </div>

            <div className="input-wrapper">
              <label htmlFor="workout-rest-time">Rest Time (seconds)</label>
              <input id="workout-rest-time" type="number" placeholder="Rest between sets" value={restTime} onChange={(e) => setRestTime(e.target.value)} min="10" step="5" />
            </div>
          </div>

          <div className="form-actions">
            {editingId ? (
              <>
                <button className="btn-update" onClick={updateExercise}>Update Exercise</button>
                <button className="btn-cancel" onClick={() => { setEditingId(null); clearForm(); }}>Cancel</button>
              </>
            ) : (
              <button className="btn-add" onClick={addExercise}>Add to Workout</button>
            )}
          </div>
        </div>

        <div className="exercises-list">
          <div className="workout-header">
            <h3>Your Current Workout ({exercises.length})</h3>
            {exercises.length > 0 && (
              <button className="btn-delete clear-all-btn" onClick={clearAllExercises}>
                Clear All
              </button>
            )}
          </div>

          {exercises.length === 0 ? (
            <div className="empty-message"><p>No active workout yet. Start with one exercise.</p><button type="button" onClick={() => document.getElementById("exercise-form")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Add your first exercise</button></div>
          ) : (
            exercises.map((exercise) => {
              const imageUrl = getExerciseImage(exercise, catalogExercises);

              return (
              <div key={exercise.id} className="exercise-item">
                <div className="exercise-header">
                  <ExerciseImage src={imageUrl} name={exercise.name} className="workout-image" />
                  <div className="exercise-info">
                    <h4>{exercise.name}</h4>
                    <div className="exercise-stats">
                      <span>{exercise.sets} sets × {exercise.reps} reps</span>
                      {exercise.weight_kg > 0 && <span>{exercise.weight_kg} kg</span>}
                      <span className="rest-badge">Rest: {exercise.rest_time_seconds}s</span>
                    </div>
                  </div>

                  <div className="exercise-actions">
                    <button className="btn-edit" onClick={() => editExercise(exercise)}>Edit</button>
                    <button className="btn-delete" onClick={() => deleteExercise(exercise.id)}>Delete</button>
                  </div>
                </div>

                <div className="exercise-progress">
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${getProgress(exercise)}%` }} />
                  </div>
                  <span className="progress-text">
                    {exercise.completed_sets} / {exercise.sets} sets completed
                  </span>
                </div>

                {exercise.completed_sets > 0 && exercise.completed_sets < exercise.sets && (
                  <RestTimer
                    key={`${exercise.id}-${exercise.completed_sets}`}
                    restTime={exercise.rest_time_seconds}
                    isActive={true}
                  />
                )}

                <div className="exercise-controls">
                  <button className="btn-complete" onClick={() => completeSet(exercise.id)} disabled={exercise.completed_sets >= exercise.sets}>
                    Complete Set
                  </button>
                  <button className="btn-reset" onClick={() => resetExercise(exercise.id)} disabled={exercise.completed_sets === 0}>
                    Reset Progress
                  </button>
                </div>
              </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
