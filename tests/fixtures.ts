import { ResumeData } from '../src/types/resume';
import { JDProfile } from '../src/types/jd';
import { MatchResult } from '../src/types/match';

export const resume: ResumeData = {
  id: 'zhilian-resume-1', source: 'zhilian', sourceUrl: 'https://rd6.zhaopin.com/app/search?resumeNumber=resume-1',
  basic: { name: '张三', age: 28, gender: '男', education: '本科', major: '计算机', school: '测试大学', experience: 5, location: '上海' },
  intention: { position: '前端工程师', salary: '20K', industry: '互联网' },
  workHistory: [{ company: '测试公司', position: '前端工程师', duration: '2021-2026', description: '开发招聘系统' }],
  skills: ['React', 'TypeScript'], selfEvaluation: '熟悉前端开发', extractedAt: new Date('2026-12-14T00:00:00Z'),
};

export const jd: JDProfile = {
  id: 'jd-1', name: '前端工程师', content: '开发招聘系统',
  requirements: { education: '本科', experience: 3, major: [], salary: { min: 0, max: 0 }, skills: ['React'], plus: [], exclude: [] },
  scoringRule: { mode: 'simple', strictness: 'medium' }, messageTemplate: '您好{name}，欢迎了解{position}',
  createdAt: new Date('2026-12-14T00:00:00Z'), updatedAt: new Date('2026-12-14T00:00:00Z'), matchCount: 0,
};

export const matchResult: MatchResult = {
  score: 85,
  hardConditions: { education: { match: true, reason: '符合' }, experience: { match: true, reason: '符合' }, major: { match: true, reason: '不限' } },
  workMatch: { score: 80, highlights: ['招聘系统经验'], gaps: [] },
  skillMatch: { score: 90, matched: ['React'], missing: [] },
  overall: { score: 85, impression: '适合进一步沟通' }, tags: ['经验匹配'], recommendReason: '技能符合要求', concerns: [], interviewQuestions: [],
};
