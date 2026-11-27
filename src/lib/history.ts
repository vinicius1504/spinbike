import type { WorkoutSummary } from "./workout";

const KEY = "spinbike.history.v1";
const MAX_ITEMS = 300;

export function loadHistory(): WorkoutSummary[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as WorkoutSummary[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveWorkout(w: WorkoutSummary): WorkoutSummary[] {
  const list = [w, ...loadHistory().filter((x) => x.id !== w.id)].slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* armazenamento cheio ou bloqueado */
  }
  return list;
}

export function deleteWorkout(id: string): WorkoutSummary[] {
  const list = loadHistory().filter((x) => x.id !== id);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignora */
  }
  return list;
}
