import { currentResult, type Candidate } from '../stores/candidates';
import type { ResumeData } from '../types/resume';
import type { JDProfile } from '../types/jd';

const levels = ['初中', '高中', '中专', '大专', '本科', '硕士', '博士'];

export function screenResume({ basic, skills }: ResumeData, job: JDProfile) {
  const req = job.requirements;
  const gaps: string[] = [];
  const facts: string[] = [];
  const questions: string[] = [];
  if (req.education && req.education !== '不限') {
    const actual = levels.indexOf(basic.education);
    const minimum = levels.indexOf(req.education.replace(/及以上$/, ''));
    if (actual < 0 || minimum < 0) questions.push('学历');
    else if (actual < minimum) gaps.push(basic.education + '低于要求的' + req.education);
    else facts.push(basic.education);
  }
  if (req.experience > 0) {
    if (basic.experienceKnown === false) questions.push('工作年限');
    else if (basic.experience < req.experience) gaps.push('经验少于要求的 ' + req.experience + ' 年');
    else facts.push(basic.experience + ' 年经验');
  }
  const group = gaps.length ? 4 : questions.length || !facts.length ? 3 : 2;
  const requiredSkill = req.skills.find(skill => !skills.includes(skill));
  if (requiredSkill) questions.push(requiredSkill + ' 项目经验');
  else if (!skills.length) questions.push('列表未提供技能信息');
  const reason = [...gaps, facts.length ? facts.join('、') + (facts.length > 1 ? '均符合要求' : '符合要求') : '']
    .filter(Boolean).join('，') || (questions.includes('学历') || questions.includes('工作年限')
      ? '已读资料不足以判断' : '当前岗位未设置初筛条件');
  return { group, reason, check: questions.join('、') || '项目职责与贡献' };
}

export function priorityOrder(rows: Candidate[], job: JDProfile, threshold: number) {
  const groups: Candidate[][] = [[], [], [], []];
  for (const row of rows) {
    const result = currentResult(row, job);
    const group = result ? (result.score >= threshold ? 1 : 4) : screenResume(row.resume, job).group;
    groups[group - 1].push(row);
  }
  return groups.flat();
}
