import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CandidateDetail from '../../src/sidebar/CandidateDetail';
import { jobVersion, useCandidateStore } from '../../src/stores/candidates';
import { aiService } from '../../src/services/ai-provider';
import { DEFAULT_SETTINGS } from '../../src/types/settings';
import { useSettingsStore } from '../../src/stores/settings';
import { jd, matchResult, resume } from '../fixtures';

vi.mock('../../src/services/storage', () => ({ storageService: {
  init: vi.fn().mockResolvedValue(undefined), saveResume: vi.fn().mockResolvedValue(undefined), saveMatchResult: vi.fn().mockResolvedValue(undefined),
} }));

const adapter = {
  name: 'zhilian', isTargetPage: () => true, extractListItems: () => [],
  extractResumeDetail: () => resume, loadResumeDetail: vi.fn().mockResolvedValue(resume),
  sendMessage: vi.fn().mockResolvedValue(true), checkLoginStatus: () => true,
};

beforeEach(() => {
  vi.clearAllMocks();
  aiService.setConfig({ ...DEFAULT_SETTINGS.ai, apiKey: 'test-key' });
  vi.mocked(chrome.runtime.sendMessage).mockResolvedValue({ success: true, content: JSON.stringify(matchResult) });
  useCandidateStore.setState({ candidates: [], selectedCandidate: null, analyzing: false });
});
afterEach(cleanup);

it('点击详细分析会读取完整简历，并在当前详情显示新结果', async () => {
  useCandidateStore.getState().setCandidates([{ ...resume, workHistory: [], skills: [] }]);
  useCandidateStore.getState().selectCandidate(useCandidateStore.getState().candidates[0]);
  function Detail() {
    const candidate = useCandidateStore(state => state.selectedCandidate);
    return candidate && <CandidateDetail candidate={candidate} activeJD={jd} adapter={adapter} onBack={() => {}} />;
  }
  render(<Detail />);
  fireEvent.click(screen.getByRole('button', { name: 'AI 详细分析' }));

  await waitFor(() => expect(screen.getByText('85')).toBeInTheDocument());
  expect(useCandidateStore.getState().selectedCandidate?.resume.workHistory).toEqual(resume.workHistory);
  expect(adapter.loadResumeDetail).toHaveBeenCalled();
});

it('AI 请求失败时显示错误，并允许重新分析', async () => {
  vi.mocked(chrome.runtime.sendMessage).mockResolvedValue({ success: false, error: 'API Key 无效' });
  useCandidateStore.getState().setCandidates([resume]);
  useCandidateStore.getState().selectCandidate(useCandidateStore.getState().candidates[0]);
  function Detail() {
    const candidate = useCandidateStore(state => state.selectedCandidate);
    return candidate && <CandidateDetail candidate={candidate} activeJD={jd} adapter={adapter} onBack={() => {}} />;
  }
  render(<Detail />);
  fireEvent.click(screen.getByRole('button', { name: 'AI 详细分析' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('API Key 无效'));
  expect(screen.getByRole('button', { name: 'AI 详细分析' })).toBeEnabled();
  expect(useCandidateStore.getState().selectedCandidate?.status).toBe('error');
});


it('详情遵循已保存的匹配阈值、标签和推荐理由显示配置', () => {
  useSettingsStore.setState({ settings: { ...DEFAULT_SETTINGS, match: { ...DEFAULT_SETTINGS.match, defaultThreshold: 90 }, display: { ...DEFAULT_SETTINGS.display, showTags: false, showReason: false } } });
  const candidate = { resume, status: 'ready' as const, jdId: jd.id, jobVersion: jobVersion(jd), detailResult: matchResult };
  render(<CandidateDetail candidate={candidate} activeJD={jd} adapter={adapter} onBack={() => {}} />);
  expect(screen.getByText('85').closest('.overall-score')).toHaveClass('medium');
  expect(screen.queryByText('推荐理由')).not.toBeInTheDocument();
  expect(screen.queryByText('经验匹配')).not.toBeInTheDocument();
});
