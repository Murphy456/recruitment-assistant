import { create } from 'zustand';
import { ResumeData } from '../types/resume';
import { MatchResult, QuickMatchResult } from '../types/match';
import { PlatformAdapter } from '../types/platform';
import { quickMatch, detailedMatch } from '../services/matcher';
import { storageService } from '../services/storage';
import { JDProfile } from '../types/jd';

export interface Candidate {
  resume: ResumeData;
  quickResult?: QuickMatchResult;
  detailResult?: MatchResult;
  jdId?: string;
  status: 'pending' | 'analyzing' | 'ready' | 'sending' | 'sent' | 'error';
  error?: string;
}

interface CandidateState {
  candidates: Candidate[];
  selectedCandidate: Candidate | null;
  analyzing: boolean;
  setCandidates: (resumes: ResumeData[]) => void;
  selectCandidate: (candidate: Candidate | null) => void;
  analyzeCandidate: (candidate: Candidate, jd: JDProfile, adapter?: PlatformAdapter, forceDetail?: boolean) => Promise<void>;
  analyzeAll: (jd: JDProfile, adapter?: PlatformAdapter) => Promise<void>;
  sendGreeting: (candidate: Candidate, message: string) => Promise<boolean>;
}

function updateCandidate(state: CandidateState, id: string, changes: Partial<Candidate>) {
  const candidates = state.candidates.map(c => c.resume.id === id ? { ...c, ...changes } : c);
  const selectedCandidate = state.selectedCandidate?.resume.id === id
    ? candidates.find(c => c.resume.id === id) || { ...state.selectedCandidate, ...changes }
    : state.selectedCandidate;
  return { candidates, selectedCandidate };
}

export const useCandidateStore = create<CandidateState>((set, get) => ({
  candidates: [], selectedCandidate: null, analyzing: false,

  setCandidates: resumes => set(state => {
    const existing = new Map(state.candidates.map(c => [c.resume.id, c]));
    const candidates = resumes.map(resume => existing.get(resume.id) || { resume, status: 'pending' as const });
    const selectedCandidate = candidates.find(c => c.resume.id === state.selectedCandidate?.resume.id) || null;
    return { candidates, selectedCandidate };
  }),

  selectCandidate: candidate => set(state => ({ selectedCandidate: candidate
    ? state.candidates.find(c => c.resume.id === candidate.resume.id) || candidate : null })),

  analyzeCandidate: async (candidate, jd, adapter, forceDetail = false) => {
    const id = candidate.resume.id;
    if (get().candidates.find(c => c.resume.id === id)?.status === 'analyzing') return;
    set(state => updateCandidate(state, id, { status: 'analyzing', error: undefined }));
    try {
      const resume = adapter?.loadResumeDetail ? await adapter.loadResumeDetail(candidate.resume) : candidate.resume;
      const quickResult = quickMatch(resume, jd);
      const detailResult = forceDetail || quickResult.needDetail ? await detailedMatch(resume, jd) : undefined;
      await storageService.init();
      await storageService.saveResume(resume);
      if (detailResult) await storageService.saveMatchResult(id, jd.id, detailResult);
      set(state => updateCandidate(state, id, { resume, quickResult, detailResult, jdId: jd.id, status: 'ready' }));
    } catch (error) {
      set(state => updateCandidate(state, id, { status: 'error', error: error instanceof Error ? error.message : '分析失败' }));
    }
  },

  analyzeAll: async (jd, adapter) => {
    if (get().analyzing) return;
    set({ analyzing: true });
    try {
      for (const candidate of get().candidates) {
        if (candidate.status === 'pending' || candidate.status === 'error' || candidate.jdId !== jd.id) {
          await get().analyzeCandidate(candidate, jd, adapter);
        }
      }
    } finally { set({ analyzing: false }); }
  },

  sendGreeting: async (candidate, message) => {
    const id = candidate.resume.id;
    const current = get().candidates.find(c => c.resume.id === id);
    if (current?.status === 'sending' || current?.status === 'sent') return false;
    set(state => updateCandidate(state, id, { status: 'sending', error: undefined }));
    try {
      const response = await chrome.runtime.sendMessage({ type: 'SEND_MESSAGE', payload: { resumeId: id, message } });
      if (!response) throw new Error('消息发送无响应');
      if (!response.success) throw new Error(response.error || '发送失败');
      set(state => updateCandidate(state, id, { status: 'sent' }));
      return true;
    } catch (error) {
      set(state => updateCandidate(state, id, { status: 'error', error: error instanceof Error ? error.message : '发送失败' }));
      return false;
    }
  },
}));
