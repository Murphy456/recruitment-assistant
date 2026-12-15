import { expect, it } from 'vitest';
import { jobVersion, type Candidate } from '../../src/stores/candidates';
import { priorityOrder } from '../../src/sidebar/screening';
import { jd, matchResult, resume } from '../fixtures';

it('groups stably at the live threshold and leaves source order intact', () => {
  const rows: Candidate[] = [64,70,undefined,undefined,85,69].map((score,i) => ({
    resume:{...resume,id:String(i),basic:{...resume.basic,experienceKnown:i!==3}},
    jdId:jd.id,jobVersion:jobVersion(jd),status:'ready',
    detailResult:score ? {...matchResult,score} : undefined,
  }));
  const ids = (list:Candidate[])=>list.map(c=>c.resume.id).join('');
  expect(ids(priorityOrder(rows,jd,70))).toBe('142305');
  expect(ids(priorityOrder(rows,jd,80))).toBe('423015');
  expect(ids(rows)).toBe('012345');
});
