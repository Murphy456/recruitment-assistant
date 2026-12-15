import type { ResumeData } from '../types/resume';
import type { MatchResult } from '../types/match';

export function evidence(resume: ResumeData, result: MatchResult) {
  const sources = [
    ...resume.workHistory.map(work => ({ section:'工作经历', text:work.description })),
    { section:'自我评价', text:resume.selfEvaluation },
  ];
  const claims = [...result.workMatch.highlights, ...Object.values(result.hardConditions).map(c => c.reason)];
  for (const claim of claims) {
    const text = claim.trim().replace(/^[“"]|[”"]$/g,'');
    if (text.length < 4) continue;
    const source = sources.find(item => item.text.includes(text));
    if (source) return {section:source.section,text};
  }
}
