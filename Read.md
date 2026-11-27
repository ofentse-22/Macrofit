# MacroFit Project Guide

## Project overview

MacroFit is a React 19 and Vite fitness tracking web application. It brings together workout planning and logging, food and nutrition tracking, progress tools, profile/authentication screens, and data export. Supabase provides authentication and database services; Open Food Facts and wger provide optional online food and exercise catalog data. The app also includes local offline queuing for selected writes.

## File count

This inventory counts project files while excluding `node_modules`, the generated `dist` directory, and the archive `dist.zip`.

- **121 files** in the inventory
- **11** root-level files
- **60** files under `src`
- **43** component files under `src/components`
- **7** service files under `src/services`
- **2** data files under `src/data`
- **1** asset under `src/assets`
- **49** public files, including 48 image/icon/redirect assets
- **1** Supabase schema file

The counts above are directory counts, not additional files to add together. `public` contains 49 files: 48 exercise images plus `_redirects`, `favicon.svg`, and `icons.svg` (the exercise image count is 46).

## Architecture

- **Entry point:** `index.html` mounts the React app through `src/main.jsx`.
- **Application shell:** `src/App.jsx` controls the main navigation, dashboard/workspace selection, quick actions, and offline queue flushes.
- **UI:** `src/components` contains feature screens and reusable widgets. `src/pages` contains page-level components, including legacy/standalone Home and Workout components.
- **Data and integrations:** `src/services` contains Supabase access, offline queue, food lookup, exercise catalog, date, nutrition calculation, and analytics logic.
- **Static data:** `src/data` contains exercise definitions and body-fat ranges.
- **Backend:** `supabase/schema.sql` defines the database schema and policies.
- **Build and deploy:** Vite builds the app; `public/_redirects` is intended to provide SPA route fallback for Cloudflare Pages.

## Root files

| File | Purpose |
| --- | --- |
| `.env.example` | Names the Supabase environment variables needed for local configuration. |
| `DEPLOY.md` | Cloudflare Pages build, output, and environment-variable instructions. |
| `eslint.config.js` | ESLint rules for JavaScript, React Hooks, and Vite React refresh. |
| `index.html` | HTML shell and root element for the React app. |
| `package.json` | Dependencies and npm development, build, lint, and preview scripts. |
| `package-lock.json` | Locked npm dependency tree. |
| `PRODUCTION_ROADMAP.md` | Roadmap notes for future production work. |
| `Project Markdown.txt` | Project notes/reference document. |
| `README.md` | Existing project introduction, feature summary, and setup overview. |
| `SETUP_GUIDE.md` | Detailed Supabase setup and development guidance. |
| `vite.config.js` | Vite configuration and React plugin setup. |
| `dist.zip` | Packaged build artifact/archive; not counted in the 121-file source inventory. |

## Source files

### Application shell and styles

| File | Purpose |
| --- | --- |
| `src/App.jsx` | Main app shell, tab navigation, quick actions, theme, and offline sync initialization. |
| `src/App.css` | App layout and navigation styling. |
| `src/main.jsx` | React root creation, Strict Mode, global CSS import. |
| `src/index.css` | Global styles, theme tokens, and base responsive rules. |
| `src/supabaseClient.js` | Supabase client initialization and auth user request handling. |

### Components

| File | Purpose |
| --- | --- |
| `src/components/Analytics.jsx` | Displays analytics and training/nutrition insights. |
| `src/components/Analytics.css` | Analytics styling. |
| `src/components/AuthPanel.jsx` | Sign-up, sign-in, and account authentication UI. |
| `src/components/BMICalculator.jsx` | BMI calculation interface. |
| `src/components/BMICalculator.css` | BMI calculator styling. |
| `src/components/BodyComposition.jsx` | Body composition records and related calculations. |
| `src/components/BodyFatCalculator.jsx` | Body-fat estimation interface. |
| `src/components/BodyFatCalculator.css` | Body-fat calculator styling. |
| `src/components/BodyFatGallery.jsx` | Reference gallery for body-fat ranges. |
| `src/components/Dashboard.jsx` | Main overview and summary screen. |
| `src/components/DashBoard.css` | Dashboard styling. |
| `src/components/DataExport.jsx` | Data export and print/PDF actions. |
| `src/components/ExerciseCard.jsx` | Individual exercise display card. |
| `src/components/ExerciseImage.jsx` | Exercise image rendering/fallback behavior. |
| `src/components/ExerciseLibrary.jsx` | Exercise search, catalog, and favorites interface. |
| `src/components/ExerciseLibrary.css` | Exercise library styling. |
| `src/components/Gamification.jsx` | Achievement/streak feedback UI. |
| `src/components/Gamification.css` | Gamification styling. |
| `src/components/MyPlan.jsx` | Fitness plan and goal management UI. |
| `src/components/MyPlan.css` | Plan screen styling. |
| `src/components/NutritionTracker.jsx` | Food search, meal logging, and nutrition totals. |
| `src/components/NutritionTracker.css` | Nutrition screen styling. |
| `src/components/PersonalRecords.jsx` | Personal record tracking and display. |
| `src/components/PersonalRecords.css` | Personal records styling. |
| `src/components/ProgressiveOverload.jsx` | Strength progression suggestions/tracking. |
| `src/components/ProgressiveOverload.css` | Progressive overload styling. |
| `src/components/ProgressWorkspace.jsx` | Progress section composition and navigation. |
| `src/components/RestTimer.jsx` | Workout rest timer control. |
| `src/components/RestTimer.css` | Rest timer styling. |
| `src/components/SyncIndicator.jsx` | Online/offline and queued-sync status display. |
| `src/components/TrainingWorkspace.jsx` | Training section composition. |
| `src/components/UserProfile.jsx` | Profile setup and account details editing. |
| `src/components/UserProfile.css` | Profile styling. |
| `src/components/WeightTracker.jsx` | Weight log entry and history visualization. |
| `src/components/WeightTracker.css` | Weight tracker styling. |
| `src/components/WorkoutCalendar.jsx` | Workout calendar view. |
| `src/components/WorkoutCalendar.css` | Calendar styling. |
| `src/components/WorkoutGenerator.jsx` | Workout generation/planning interface. |
| `src/components/WorkoutGenerator.css` | Workout generator styling. |
| `src/components/WorkoutHistory.jsx` | Past workout listing and history actions. |
| `src/components/WorkoutTemplates.jsx` | Workout template selection and management. |
| `src/components/WorkoutTracker.jsx` | Workout logging, editing, set completion, and rest flow. |
| `src/components/WorkoutTracker.css` | Workout tracker styling. |

### Pages, data, services, and asset

| File | Purpose |
| --- | --- |
| `src/pages/Home.jsx` | Home page component (standalone/legacy page module). |
| `src/pages/Workout.jsx` | Workout page component (standalone/legacy page module). |
| `src/data/bodyFatRanges.js` | Body-fat range reference values for calculations/display. |
| `src/data/exercises.js` | Curated exercise catalog data. |
| `src/services/analyticsService.js` | Aggregates fitness records and derives analytics. |
| `src/services/dateUtils.js` | Date formatting and date range utilities. |
| `src/services/exerciseCatalogService.js` | Curated and remote exercise catalog access. |
| `src/services/nutritionCalculations.js` | Nutrition totals and macro calculations. |
| `src/services/offlineQueue.js` | Local queue for operations awaiting network sync. |
| `src/services/openFoodFactsService.js` | Open Food Facts product search. |
| `src/services/supabaseService.js` | Supabase data operations for profiles, workouts, nutrition, and progress. |
| `src/assets/hero.png` | Local hero artwork asset. |

### Public and Supabase files

- `public/_redirects` — Cloudflare Pages SPA fallback rule.
- `public/favicon.svg` — Browser tab icon.
- `public/icons.svg` — Shared SVG icon definitions.
- `public/FitPic/` — 46 local exercise demonstration/reference images used by the exercise catalog and cards.
- `supabase/schema.sql` — SQL definitions for tables, indexes, and row-level security policies.

## External configuration

Create `.env` from `.env.example` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Supabase project. These are browser-facing values; access to user data must be protected by database Row Level Security. Food search and the remote exercise catalog need an internet connection. Local exercise data and some app operations are available without those catalog services.

## Run locally

```sh
npm install
npm run dev
```

Useful project scripts:

```sh
npm run lint
npm run build
npm run preview
```

For deployment, use `npm run build` and publish the `dist` directory; see `DEPLOY.md` for the documented Cloudflare Pages configuration.
