import type { AskSkill } from '@/contract';
import { getAllApps } from '@/core/registry';

class SkillRegistry {
  private standalone = new Map<string, AskSkill>();

  registerSkill(skill: AskSkill): void {
    this.standalone.set(skill.id, skill);
  }

  registerSkills(skills: AskSkill[]): void {
    for (const skill of skills) {
      this.standalone.set(skill.id, skill);
    }
  }

  clear(): void {
    this.standalone.clear();
  }

  getAllSkills(): AskSkill[] {
    const fromApps = getAllApps().flatMap((app) => app.skills ?? []);
    const byId = new Map<string, AskSkill>();
    for (const skill of this.standalone.values()) {
      byId.set(skill.id, skill);
    }
    for (const skill of fromApps) {
      byId.set(skill.id, skill);
    }
    return Array.from(byId.values());
  }
}

export const skillRegistry = new SkillRegistry();

export interface SkillMatch {
  skill: AskSkill;
  score: number;
}

function wildcardToRegex(pattern: string): RegExp {
  const escaped = pattern
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\{[a-zA-Z0-9_]+\\\}/g, '(.+?)');
  return new RegExp(`^${escaped}$`, 'i');
}

export function matchSkillsForInput(input: string, skills: AskSkill[]): SkillMatch[] {
  const normalized = input.trim();
  if (!normalized) return [];

  const matches: SkillMatch[] = [];
  for (const skill of skills) {
    let best = 0;
    for (const pat of skill.patterns) {
      if (pat.startsWith('regex:')) {
        try {
          const re = new RegExp(pat.slice(6), 'i');
          if (re.test(normalized)) {
            best = Math.max(best, 95);
          }
        } catch {
          // Ignore invalid regex pattern strings safely
        }
        continue;
      }

      if (pat.includes('{')) {
        const re = wildcardToRegex(pat);
        if (re.test(normalized)) {
          best = Math.max(best, 92);
        }
        continue;
      }

      const pLow = pat.toLowerCase();
      const inLow = normalized.toLowerCase();
      if (inLow === pLow) {
        best = Math.max(best, 100);
      } else if (inLow.startsWith(pLow + ' ')) {
        best = Math.max(best, 90);
      } else if (inLow.includes(pLow)) {
        best = Math.max(best, 72);
      }
    }

    if (best > 0) {
      matches.push({ skill, score: best });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches;
}
