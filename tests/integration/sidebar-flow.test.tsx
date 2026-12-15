import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Sidebar from '../../src/sidebar';
import { useJDStore } from '../../src/stores/jds';
import { DEFAULT_SETTINGS } from '../../src/types/settings';
import { jd, matchResult, resume } from '../fixtures';

vi.mock('../../src/services/storage', () => ({ storageService: {
  init:vi.fn(),getAllJDs:vi.fn(async()=>[jd]),saveResume:vi.fn(),saveMatchResult:vi.fn()
} }));
afterEach(cleanup);

it('reviews four candidates in frozen priority order and returns with focus and selection',async()=>{
  const job={...jd,requirements:{...jd.requirements,experience:4}};
  useJDStore.setState({jds:[job],activeJD:job});
  const rows=['孟晓','林安','陈言','许宁'].map((name,i)=>({...resume,id:String(i),
    basic:{...resume.basic,name,experience:[3,5,4,0][i],experienceKnown:i!==3},skills:[],workHistory:[],selfEvaluation:''}));
  const read=vi.fn(async (r:typeof resume)=>({...r,workHistory:resume.workHistory}));
  const adapter={name:'mock',extractListItems:()=>rows.map(basicInfo=>({element:document.body,basicInfo})),
    isTargetPage:()=>true,extractResumeDetail:()=>resume,loadResumeDetail:read,sendMessage:vi.fn(),checkLoginStatus:()=>true};
  vi.mocked(chrome.storage.local.get).mockResolvedValue({settings:{...DEFAULT_SETTINGS,ai:{...DEFAULT_SETTINGS.ai,apiKey:'key'}}});
  const chat=vi.mocked(chrome.runtime.sendMessage);
  chat.mockClear();
  for (const score of [64,86]) chat.mockResolvedValueOnce({success:true,content:JSON.stringify({
    ...matchResult,score,workMatch:{...matchResult.workMatch,highlights:[score===86?'开发招聘系统':'未经证实的模型描述']}})});
  await act(async()=>{render(<Sidebar adapter={adapter}/>);});
  const click=(name:string|RegExp)=>fireEvent.click(screen.getByRole('button',{name}));
  const check=(name:string)=>fireEvent.click(screen.getByRole('checkbox',{name:'选择'+name}));
  check('孟晓');check('林安');
  expect(read).not.toHaveBeenCalled();
  click('AI 分析已选 2 人');
  await waitFor(()=>expect(screen.getByText('AI 86')).toBeVisible());
  check('陈言');
  click('优先看');
  expect(screen.getAllByRole('button',{name:/孟晓|林安|陈言|许宁/}).map(b=>b.dataset.id)).toEqual(['1','2','3','0']);
  click(/林安/);
  expect(screen.getByText('简历原文 · 工作经历')).toBeVisible();
  expect(screen.getByRole('button',{name:'上一位'})).toBeDisabled();
  click('下一位');
  click('收起侧边栏');click('展开侧边栏');
  expect(screen.getByText('第 2 / 4 人')).toBeVisible();
  click('下一位');click('下一位');
  expect(screen.getByText('请在智联原简历核实')).toBeVisible();
  expect(screen.getByRole('button',{name:'下一位'})).toBeDisabled();
  click('返回列表');
  expect(screen.getByRole('button',{name:/孟晓/})).toHaveFocus();
  expect(screen.getByRole('checkbox',{name:'选择陈言'})).toBeChecked();
  expect(read.mock.calls.map(([row])=>row.id)).toEqual(['0','1']);
  expect(chat).toHaveBeenCalledTimes(2);
  expect(adapter.sendMessage).not.toHaveBeenCalled();
});
