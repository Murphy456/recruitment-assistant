import { aiService } from '../services/ai-provider';
import { useJDStore } from './jds';
import { create } from 'zustand';
import { ResumeData } from '../types/resume';
import { MatchResult, QuickMatchResult } from '../types/match';
import { PlatformAdapter } from '../types/platform';
import { quickMatch, detailedMatch } from '../services/matcher';
import { storageService } from '../services/storage';
import { JDProfile } from '../types/jd';

export interface Candidate {
  resume: ResumeData;
  listResume?: ResumeData;
  request?: symbol;
  phase?: '读取中' | '分析中';
  contacted?: boolean;
  analysisFailed?: boolean;
  jobVersion?: string;
  quickResult?: QuickMatchResult;
  detailResult?: MatchResult;
  jdId?: string;
  status: 'pending' | 'analyzing' | 'ready' | 'sending' | 'sent' | 'error';
  error?: string;
}

interface Batch {
  token: symbol;
  ids: string[];
  done: string[];
  failed: string[];
  started: number;
  stopped?: boolean;
  initial: Candidate[];
}

function interrupted(batch?: Batch) {
  return batch && { ...batch, stopped: true, initial: [] };
}

export function eligible(rows: Candidate[], job: JDProfile) {
  const ids = rows.map(row => row.resume.id);
  return rows.filter(row => row.resume.id && ids.indexOf(row.resume.id) === ids.lastIndexOf(row.resume.id)
    && !currentResult(row, job) && row.status !== 'sending').map(row => row.resume.id);
}

function safeFailure(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('填写 API Key')) return '请先在设置中填写 API Key';
  if (message.includes('API Key')) return 'API Key 无效，请检查设置';
  if (/目标|编号|简历|身份|详情/.test(message)) return '请在智联打开正确且完整的简历，核对身份后重试';
  if (/JSON|分数|字段/.test(message)) return 'AI 返回格式或分数无效，请重试';
  return '请检查网络和模型配置后重试';
}

interface CandidateState {
  batch?: Batch;
  runBatch: (ids: string[], jd: JDProfile, adapter: PlatformAdapter, retry?: boolean) => Promise<void>;
  candidates: Candidate[];
  selectedCandidate: Candidate | null;
  analyzing: boolean;
  page: string;
  generation: number;
  contactedIds: Set<string>;
  sendingIds: Set<string>;
  setCandidates: (resumes: ResumeData[], page?: string) => void;
  selectCandidate: (candidate: Candidate | null) => void;
  analyzeCandidate: (candidate: Candidate, jd: JDProfile, adapter?: PlatformAdapter, forceDetail?: boolean, token?: symbol) => Promise<void>;

  sendGreeting: (candidate: Candidate, message: string) => Promise<boolean>;
}

export function pageIdentity() {
  const url = new URL(location.href);
  url.searchParams.delete('resumeNumber');
  url.searchParams.sort();
  return url.pathname + url.search + url.hash;
}

export function jobVersion(job: JDProfile | null) {
  return job ? JSON.stringify([job.id, job.updatedAt, job.requirements, job.content, job.name]) : '';
}

export function currentResult(candidate: Candidate, job: JDProfile | null) {
  return job && candidate.jdId === job.id && candidate.jobVersion === jobVersion(job)
    ? candidate.detailResult : undefined;
}

function snapshot(resume: ResumeData) {
  return JSON.stringify([resume.basic, resume.intention, resume.skills, resume.workHistory, resume.selfEvaluation]);
}

function fresh(resume: ResumeData, old?: Candidate): Candidate {
  const contacted = old?.contacted || old?.status === 'sent';
  return { resume, contacted, status: old?.status === 'sending' ? 'sending' : contacted ? 'sent' : 'pending' };
}

function updateCandidate(state: CandidateState, id: string, changes: Partial<Candidate>) {
  const candidates = state.candidates.map(c => c.resume.id === id ? { ...c, ...changes } : c);
  const selectedCandidate = state.selectedCandidate?.resume.id === id
    ? candidates.find(c => c.resume.id === id) || { ...state.selectedCandidate, ...changes }
    : state.selectedCandidate;
  return { candidates, selectedCandidate };
}

export const useCandidateStore = create<CandidateState>((set, get) => ({
  page: '', generation: 0, contactedIds: new Set(), sendingIds:new Set(),
  candidates: [], selectedCandidate: null, analyzing: false,

  setCandidates: (resumes, page = pageIdentity()) => set(state => {
    const changed = state.page !== page;
    const counts = new Map<string, number>();
    for (const { id } of resumes) counts.set(id, (counts.get(id) || 0) + 1);
    const existing = new Map(state.candidates.map(c => [c.resume.id, c]));
    const candidates = resumes.map(resume => {
      const old = changed || counts.get(resume.id) !== 1 ? undefined : existing.get(resume.id);
      if (state.sendingIds.has(resume.id)) return {...(old || {resume}),status:'sending' as const};
      if (!old && state.contactedIds.has(resume.id)) return {resume, contacted:true, status:'sent' as const};
      return old && snapshot(old.listResume || old.resume) === snapshot(resume) ? old : fresh(resume, old);
    });
    const selectedCandidate = changed ? null : candidates.find(c => c.resume.id === state.selectedCandidate?.resume.id) || null;
    return { candidates, selectedCandidate, page,
      ...(changed ? { analyzing:false, batch: state.analyzing ? interrupted(state.batch) : undefined } : {}), generation: state.generation + Number(changed) };
  }),

  selectCandidate: candidate => set(state => ({ selectedCandidate: candidate
    ? state.candidates.find(c => c.resume.id === candidate.resume.id) || candidate : null })),

  analyzeCandidate: async (candidate, jd, adapter, forceDetail = false, token) => {
    if (get().analyzing && token !== get().batch?.token) return;
    if (get().candidates.some(c => c.request)) return;
    const id = candidate.resume.id;
    const matches = get().candidates.filter(c => c.resume.id === id);
    const current = matches[0];
    if (!current || current.request || current.status === 'sending') return;
    const request = Symbol();
    const version = jobVersion(jd);
    const page = pageIdentity();
    const valid = () => pageIdentity() === page && get().candidates.some(c => c.resume.id === id && c.request === request);
    set(state => updateCandidate(state, id, { request, analysisFailed:false, phase: '读取中', status: 'analyzing', error: undefined }));
    try {
      if (matches.length !== 1 || !id) throw new Error('简历编号有歧义，请核对目标后重试');
      if (adapter && !aiService.isReady()) throw new Error('请先在设置中填写 API Key');
      const resume = adapter?.loadResumeDetail ? await adapter.loadResumeDetail(current.resume) : current.resume;
      if (!valid()) return;
      if (resume.id !== id || (adapter && !resume.selfEvaluation.trim() && !resume.skills.some(s => s.trim())
        && !resume.workHistory.some(work => Object.values(work).some(value => String(value).trim())))) {
        throw new Error('请在智联打开正确且完整的简历后重试');
      }
      if (current.detailResult && snapshot(current.resume) !== snapshot(resume)) {
        set(state => updateCandidate(state, id, {detailResult: undefined}));
      }
      set(state => updateCandidate(state, id, {phase: '分析中'}));
      const quickResult = quickMatch(resume, jd);
      const detailResult = forceDetail || quickResult.needDetail ? await detailedMatch(resume, jd, valid) : undefined;
      if (!valid()) return;
      await storageService.init();
      if (!valid()) return;
      await storageService.saveResume(resume);
      if (!valid()) return;
      if (detailResult) await storageService.saveMatchResult(id, jd.id, detailResult);
      if (!valid()) return;
      set(state => updateCandidate(state, id, { resume, listResume: current.listResume || current.resume,
        quickResult, detailResult, jdId: jd.id, jobVersion: version, status: 'ready', phase: undefined, request: undefined }));
    } catch (error) {
      if (!valid()) return;
      const message = safeFailure(error);
      const previous = get().candidates.find(c => c.request === request)?.detailResult;
      set(state => updateCandidate(state, id, { status: 'error', analysisFailed:true, phase: undefined, request: undefined,
        error: (previous ? '重新分析失败，保留上次结果。' : '分析失败。') + message }));
    }
  },

  runBatch: async (ids, jd, adapter, retry = false) => {
    const state = get();
    if (state.analyzing || state.candidates.some(c => c.request) || !aiService.isReady()) return;
    const allowed = eligible(state.candidates, jd);
    const plan = [...new Set(ids)].filter(id => allowed.includes(id));
    if (!plan.length) return;
    const prior = retry && !state.batch?.stopped && state.batch?.failed.includes(plan[0]) ? state.batch : undefined;
    const token = Symbol();
    const batch: Batch = { token, ids: prior?.ids || plan, done: prior?.done || [],
      failed: prior?.failed.filter(id => !plan.includes(id)) || [], started: prior?.started || 0, initial:state.candidates };
    const page = pageIdentity();
    set({analyzing:true,batch});
    const active = () => get().batch?.token === token && get().analyzing;
    for (const id of plan) {
      if (!active()) return;
      if (pageIdentity() !== page) { get().setCandidates([]); return; }
      if (!prior) batch.started++;
      const row = get().candidates.find(c => c.resume.id === id);
      if (row) await get().analyzeCandidate(row, jd, adapter, true, token);
      if (!active()) return;
      if (pageIdentity() !== page) { get().setCandidates([]); return; }
      const latest = get().candidates.find(c => c.resume.id === id);
      if (latest && currentResult(latest, jd)) batch.done = [...batch.done, id];
      else batch.failed = [...batch.failed, id];
      set({batch:{...batch}});
    }
    if (active()) set({analyzing:false,batch:{...batch,initial:[]}});
  },

  sendGreeting: async (candidate, message) => {
    const id = candidate.resume.id;
    const current = get().candidates.find(c => c.resume.id === id);
    if (!id || get().sendingIds.has(id) || get().candidates.filter(c => c.resume.id === id).length !== 1) return false;
    if (get().analyzing || !current || current.contacted || current.request || current.status === 'sending' || current?.status === 'sent') return false;
    set(state => ({...updateCandidate(state, id, { status: 'sending', error: undefined }),
      sendingIds: new Set([...state.sendingIds,id]) }));
    try {
      const response = await chrome.runtime.sendMessage({ type: 'SEND_MESSAGE', payload: { resumeId: id, message } });
      if (!response) throw new Error('消息发送无响应');
      if (!response.success) throw new Error(response.error || '发送失败');
      set(state => ({...updateCandidate(state, id, { status: 'sent', contacted: true }),
        contactedIds: new Set([...state.contactedIds, id]) }));
      return true;
    } catch (error) {
      set(state => updateCandidate(state, id, { status: 'error', error: error instanceof Error ? error.message : '发送失败' }));
      return false;
    } finally {
      set(state => ({sendingIds: new Set([...state.sendingIds].filter(value => value !== id))}));
    }
  },
}));

// Invalidate synchronously so late completions cannot survive a switch away and back.
useJDStore.subscribe((next, previous) => {
  if (jobVersion(next.activeJD) === jobVersion(previous.activeJD)) return;
  useCandidateStore.setState(state => {
    const candidates = state.candidates.map(c => fresh(c.listResume || c.resume, c));
    return { generation: state.generation + 1, analyzing:false, batch:state.analyzing ? interrupted(state.batch) : undefined, candidates, selectedCandidate: candidates.find(c => c.resume.id === state.selectedCandidate?.resume.id) || null };
  });
});
