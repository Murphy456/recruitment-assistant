import React from 'react';
import { expect, it, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import CandidateList from '../../src/sidebar/CandidateList';
import { ZhilianAdapter } from '../../src/content/platforms/zhilian';
import { screenResume } from '../../src/sidebar/screening';
import { resume, jd } from '../fixtures';

it('preserves 30 rows and distinguishes missing years from zero without opening resumes', () => {
  document.body.innerHTML = '<div class="resume-list">' + Array.from({length:30}, (_, i) =>
    '<div class="resume-item" data-id="'+i+'"><b class="name">人员'+i+'</b><i class="education">本科</i><i class="experience">'+(['','0年','5年'][i] ?? '3年')+'</i></div>').join('') + '</div>';
  const adapter = new ZhilianAdapter();
  const load = vi.spyOn(adapter, 'loadResumeDetail');
  const send = vi.spyOn(adapter, 'sendMessage');
  const candidates = adapter.extractListItems().map(({basicInfo}) => ({resume:basicInfo,status:'pending' as const}));
  const props = { candidates, adapter, onSelect:vi.fn() };
  const view = render(<CandidateList {...props} activeJD={null}/>);
  expect(screen.queryByText('初筛')).toBeNull();
  view.rerender(<CandidateList {...props} activeJD={{...jd,requirements:{...jd.requirements,experience:4}}}/>);
  const rows = screen.getAllByRole('button', { name: /人员/ });
  expect(rows).toHaveLength(30);
  expect(rows[0]).toHaveTextContent('年限未知');
  expect(rows[1]).toHaveTextContent('0 年');
  expect(rows[1]).toHaveTextContent('少于要求的 4 年');
  expect(rows[2]).toHaveTextContent('均符合要求');
  expect(rows[2]).toHaveTextContent('React');
  fireEvent.click(rows[2]);
  expect(props.onSelect).toHaveBeenCalledWith(candidates[2], candidates.map(c=>c.resume.id));
  expect(load).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it('does not infer a mismatch from unrecognized education or missing experience', () => {
  const partial = {...resume, basic:{...resume.basic,education:'未提供',experienceKnown:false}, skills:[]};
  const result = screenResume(partial, jd);
  expect(result.reason).toBe('已读资料不足以判断');
  expect(result.check).toContain('学历、工作年限');
  expect(screenResume(partial, {...jd,requirements:{...jd.requirements,experience:0,education:'不限'}}).reason)
    .toBe('当前岗位未设置初筛条件');
});
