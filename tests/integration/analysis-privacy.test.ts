import { beforeEach, expect, it, vi } from 'vitest';
import { useCandidateStore } from '../../src/stores/candidates';
import { useSettingsStore } from '../../src/stores/settings';
import { DEFAULT_SETTINGS } from '../../src/types/settings';
import { jd, matchResult, resume } from '../fixtures';

vi.mock('../../src/services/storage', () => ({ storageService: {
  init: vi.fn().mockResolvedValue(undefined), saveResume: vi.fn().mockResolvedValue(undefined), saveMatchResult: vi.fn().mockResolvedValue(undefined),
} }));

beforeEach(async () => {
  vi.clearAllMocks();
  vi.mocked(chrome.storage.local.get).mockResolvedValue({ settings: { ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai, apiKey: 'test-key' } } });
  await useSettingsStore.getState().loadSettings();
  vi.mocked(chrome.runtime.sendMessage).mockResolvedValue({ success: true, content: JSON.stringify(matchResult) });
  useCandidateStore.setState({ candidates: [], selectedCandidate: null, analyzing: false });
});

it('开启脱敏后，简历正文和工作经历中的联系方式不会发送给 AI', async () => {
  const sensitive = { ...resume, selfEvaluation: '联系我13812345678，邮箱test@example.com', workHistory: [{ ...resume.workHistory[0], description: '身份证110101199001011234' }] };
  useCandidateStore.getState().setCandidates([sensitive]);
  await useCandidateStore.getState().analyzeCandidate(useCandidateStore.getState().candidates[0], jd);
  const outgoing = JSON.stringify(vi.mocked(chrome.runtime.sendMessage).mock.calls[0][0]);
  expect(outgoing).not.toContain('13812345678');
  expect(outgoing).not.toContain('test@example.com');
  expect(outgoing).not.toContain('110101199001011234');
  expect(sensitive.selfEvaluation).toContain('13812345678');
});


it('模型返回残缺 JSON 时不会显示为零分候选人', async () => {
  vi.mocked(chrome.runtime.sendMessage).mockResolvedValue({ success: true, content: '{"score": 85}' });
  useCandidateStore.getState().setCandidates([resume]);
  await useCandidateStore.getState().analyzeCandidate(useCandidateStore.getState().candidates[0], jd);
  expect(useCandidateStore.getState().candidates[0].status).toBe('error');
  expect(useCandidateStore.getState().candidates[0].detailResult).toBeUndefined();
});
