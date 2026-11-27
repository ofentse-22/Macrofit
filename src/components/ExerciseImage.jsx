import { useState } from "react";

function imageCandidates(src, name) {
  const sources = Array.isArray(src) ? src : [src];
  const candidates = sources.filter(Boolean).flatMap((source) => {
    const path = String(source);
    const match = path.match(/^(.*\/)([^/]+?)(\.[^./]+)$/);
    if (!match) return [path];
    const [, directory, filename, extension] = match;
    const normalizedName = String(name || filename)
      .replace(/\s+variation\s*\d+$/i, "")
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9_-]/g, "");
    return [
      path,
      `${directory}${filename.toLowerCase()}${extension.toLowerCase()}`,
      `${directory}${normalizedName}${extension.toLowerCase()}`,
      `${directory}${normalizedName.toLowerCase()}${extension.toLowerCase()}`,
    ];
  });
  return [...new Set(candidates)];
}

export default function ExerciseImage({ src, name, className = "exercise-image" }) {
  const candidates = imageCandidates(src, name);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const currentSrc = candidates[candidateIndex];

  if (!currentSrc) {
    return (
      <div
        className={`${className} exercise-image-placeholder`}
        role="img"
        aria-label={`Illustration for ${name || "exercise"}; photo unavailable`}
      >
        <svg className="exercise-image-placeholder-art" viewBox="0 0 160 160" aria-hidden="true">
          <circle cx="80" cy="30" r="15" fill="currentColor" />
          <path
            d="M80 53v39m0-27L48 82m32-17 32 17M80 92l-22 36m22-36 22 36"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="9"
          />
          <path d="M37 78v9m-6-12v15m92-12v9m6-12v15M37 82h92" stroke="currentColor" strokeLinecap="round" strokeWidth="5" />
        </svg>
        <span className="exercise-image-placeholder-caption">Illustration · photo unavailable</span>
      </div>
    );
  }

  return <img src={currentSrc} alt={name} className={className} onError={() => setCandidateIndex((index) => index + 1 < candidates.length ? index + 1 : candidates.length)} />;
}
