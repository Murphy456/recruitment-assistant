import { MatchResult } from '../types/match';

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const score = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
const strings = (value: unknown) => Array.isArray(value) && value.every(item => typeof item === 'string');
const condition = (value: unknown) => object(value) && typeof value.match === 'boolean' && typeof value.reason === 'string';

/** 校验模型输出，避免把错误响应或残缺 JSON 当作分析结果。 */
export function parseMatchResult(response: string): MatchResult {
  let result: unknown;
  try { result = JSON.parse(response.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); }
  catch { throw new Error('AI 返回的分析结果不是有效 JSON，请重试'); }
  if (!object(result) || !score(result.score) || !object(result.hardConditions) ||
    !condition(result.hardConditions.education) || !condition(result.hardConditions.experience) || !condition(result.hardConditions.major) ||
    !object(result.workMatch) || !score(result.workMatch.score) || !strings(result.workMatch.highlights) || !strings(result.workMatch.gaps) ||
    !object(result.skillMatch) || !score(result.skillMatch.score) || !strings(result.skillMatch.matched) || !strings(result.skillMatch.missing) ||
    !object(result.overall) || !score(result.overall.score) || typeof result.overall.impression !== 'string' ||
    !strings(result.tags) || typeof result.recommendReason !== 'string' || !strings(result.concerns) || !strings(result.interviewQuestions)) {
    throw new Error('AI 返回的分析结果缺少字段或分数无效，请重试');
  }
  return result as unknown as MatchResult;
}
