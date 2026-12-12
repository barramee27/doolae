export type Mission = "family" | "walk" | "care" | "tour";
export interface Earned {
  day: string;
  completed: Mission[];
}

export const dayICT = (time: number) => new Date(time + 7 * 3600000).toISOString().slice(0, 10);

export function earn(previous: Earned, mission: Mission, time: number): Earned {
  const day = dayICT(time);
  const prior = previous.day === day ? previous.completed : [];
  return { day, completed: Array.from(new Set([...prior, mission])) };
}
