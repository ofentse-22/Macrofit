import { useState } from "react";
import { workoutService } from "../services/supabaseService";

function toCsvCell(value) {
  const text = value == null ? "" : String(value);
  const safeText = /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export default function DataExport() {
  const [error, setError] = useState("");

  const exportWorkouts = async () => {
    setError("");
    try {
      const workouts = await workoutService.getWorkouts();

      const rows = [
        ["Name", "Category", "Sets", "Reps", "Weight (kg)", "Completed Sets", "Rest Time", "Date"],
      ];

      workouts.forEach((workout) => {
        rows.push([
          workout.name,
          workout.category,
          workout.sets,
          workout.reps,
          workout.weight_kg ?? "",
          workout.completed_sets ?? 0,
          workout.rest_time_seconds ?? "",
          new Date(workout.created_at).toLocaleDateString(),
        ]);
      });

      const csv = rows.map((row) => row.map(toCsvCell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "macrofit-workouts.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (exportError) {
      console.error("Unable to export workouts:", exportError);
      setError(exportError.message || "Unable to export workout history.");
    }
  };

  return (
    <section className="export-panel feature-panel">
      <p className="eyebrow">Data Export</p>
      <h2>Take your progress with you</h2>
      <p>Download your complete workout history or print your progress.</p>
      {error && <p role="alert">{error}</p>}
      
      <div className="export-buttons">
        <button className="primary-button" onClick={exportWorkouts} type="button">
          Export Workout History (CSV)
        </button>
        <button className="primary-button" onClick={() => window.print()} type="button">
          Print / Save as PDF
        </button>
      </div>
    </section>
  );
}
