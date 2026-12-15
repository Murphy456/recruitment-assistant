import { it, expect, beforeEach, vi } from 'vitest';
import { aiService } from '../../src/services/ai-provider';
import { useCandidateStore as people } from '../../src/stores/candidates';
import { useJDStore as jobs } from '../../src/stores/jds';
import { DEFAULT_SETTINGS } from '../../src/types/settings';
import { jd, resume, matchResult } from '../fixtures';

vi.mock('../../src/services/storage', () => ({ storageService: {
  init: vi.fn(), saveResume: vi.fn(), saveMatchResult: vi.fn(),
} }));
const row = () => people.getState().candidates[0];
const adapter = {
  name: 'test', isTargetPage: () => true, extractListItems: () => [],
  extractResumeDetail: () => resume, loadResumeDetail: vi.fn(async () => resume),
  sendMessage: vi.fn(), checkLoginStatus: () => true,
};
const run = () => people.getState().analyzeCandidate(row(), jd, adapter, true);
const chat = vi.mocked(chrome.runtime.sendMessage);
beforeEach(() => {
  vi.clearAllMocks();
  aiService.setConfig({...DEFAULT_SETTINGS.ai,apiKey:'test'});
  jobs.getState().setActiveJD(jd);
  people.setState({contactedIds:new Set()});
  people.getState().setCandidates([]);
  people.getState().setCandidates([resume]);
  chat.mockResolvedValue({success:true,content:JSON.stringify(matchResult)});
});
it('checks configuration before opening the platform', async () => {
  aiService.setConfig(DEFAULT_SETTINGS.ai);
  await run();
  expect(adapter.loadResumeDetail).not.toHaveBeenCalled();
  expect(row().error).toContain('设置');
});
it('rejects duplicate ids, wrong targets and empty bodies', async () => {
  people.getState().setCandidates([resume,resume]);
  await run();
  expect(adapter.loadResumeDetail).not.toHaveBeenCalled();
  people.getState().setCandidates([resume]);
  adapter.loadResumeDetail.mockResolvedValueOnce({...resume,id:'other'});
  await run();
  adapter.loadResumeDetail.mockResolvedValueOnce({...resume,workHistory:[],skills:[],selfEvaluation:' '});
  await run();
  expect(chat).not.toHaveBeenCalled();
});
it('keeps contact and the last valid score when reanalysis fails', async () => {
  await people.getState().sendGreeting(row(),'test');
  chat.mockClear();
  await Promise.all([run(),run()]);
  expect(chat).toHaveBeenCalledTimes(1);
  chat.mockResolvedValueOnce({success:true,content:JSON.stringify({...matchResult,score:101})});
  await run();
  expect(row().detailResult?.score).toBe(85);
  expect(row().error).toContain('失败');
  expect(await people.getState().sendGreeting(row(),'test')).toBe(false);
  expect(chat).toHaveBeenCalledTimes(2);
});
it('discards a delayed response after an edit or a job change', async () => {
  let release!: () => void;
  chat.mockImplementationOnce(() => new Promise(resolve => {
    release = () => resolve({success:true,content:JSON.stringify(matchResult)});
  }));
  const pending = run();
  await vi.waitFor(() => expect(chat).toHaveBeenCalled());
  jobs.getState().setActiveJD({...jd,requirements:{...jd.requirements,experience:15}});
  release();
  await pending;
  expect(row().detailResult).toBeUndefined();
  expect(row().status).not.toBe('analyzing');
});
it('invalidates a result on changed list information but not a redraw', async () => {
  await run();
  people.getState().setCandidates([{...resume,extractedAt:new Date()}]);
  expect(row().detailResult?.score).toBe(85);
  people.getState().setCandidates([{...resume,basic:{...resume.basic,experience:12}}]);
  expect(row().detailResult).toBeUndefined();
});

it('selects three of thirty once and retries only the failure',async()=>{
  people.getState().setCandidates(Array.from({length:30},(_,i)=>({...resume,id:String(i),skills:[],basic:{...resume.basic,experience:0,education:'初中'}})));
  const read=vi.fn(async (target:typeof resume)=>target);
  const source={...adapter,loadResumeDetail:read};
  chat.mockResolvedValueOnce({success:true,content:JSON.stringify(matchResult)})
    .mockResolvedValueOnce({success:false,error:'sensitive test@example.com'});
  const start=()=>people.getState().runBatch(['2','5','2','19'],jd,source);
  await Promise.all([start(),start()]);
  expect(read.mock.calls.map(([r])=>r.id)).toEqual(['2','5','19']);
  expect(people.getState().batch?.failed).toEqual(['5']);
  expect(people.getState().candidates[5].error).not.toContain('@');
  await people.getState().runBatch(['5'],jd,source,true);
  expect(chat).toHaveBeenCalledTimes(4);
  expect(people.getState().batch?.done).toHaveLength(3);
  expect(people.getState().batch?.failed).toEqual([]);
});
it('stops on navigation before AI',async()=>{
  people.getState().setCandidates([resume,{...resume,id:'next'}]);
  const source={...adapter,loadResumeDetail:vi.fn(async()=>{
    people.getState().setCandidates([resume],'other-page');
    return resume;
  })};
  await people.getState().runBatch([resume.id,'next'],jd,source);
  expect(source.loadResumeDetail).toHaveBeenCalledTimes(1);
  expect(chat).not.toHaveBeenCalled();
  expect(people.getState().batch?.stopped).toBe(true);
});

it('blocks a second contact while a first request spans navigation',async()=>{
  let complete!: () => void;
  chat.mockImplementationOnce(() => new Promise(resolve => {complete=()=>resolve({success:true});}));
  const pending=people.getState().sendGreeting(row(),'test');
  people.getState().setCandidates([],'page2');
  people.getState().setCandidates([resume]);
  expect(await people.getState().sendGreeting(row(),'test')).toBe(false);
  complete();
  await pending;
  expect(chat).toHaveBeenCalledTimes(1);
});
