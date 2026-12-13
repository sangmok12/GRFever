import type {Rankings, RankSchool} from './api';

const PRIORITY = ['local-level', 'local-all', 'national-level', 'national-all'];

// Each leaderboard contains eight schools, enough to fill all four hazards
// after excluding our school and entries already chosen in earlier groups.
export function selectRivals(rankings: Rankings | null, schoolId: string): RankSchool[] {
  if (!rankings || rankings.school.id !== schoolId) return [];
  const selected: RankSchool[] = [];
  const seen = new Set([schoolId]);
  for (const id of PRIORITY) {
    const schools = [...(rankings.groups.find(group => group.id === id)?.leaderboard ?? [])];
    schools.sort((a, b) =>
      (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.score - a.score ||
      a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id));
    for (const school of schools) {
      if (school.score <= 0 || !school.rank || seen.has(school.id)) continue;
      seen.add(school.id);
      selected.push(school);
      if (selected.length === 4) return selected;
    }
  }
  return selected;
}
