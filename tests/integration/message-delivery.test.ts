import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { useSettingsStore } from '../../src/stores/settings';
import { useCandidateStore } from '../../src/stores/candidates';
import { aiService } from '../../src/services/ai-provider';
import { DEFAULT_SETTINGS } from '../../src/types/settings';
import { resume } from '../fixtures';

let listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0];
let saved: Record<string, unknown>;

beforeAll(async () => {
  await import('../../src/background/index');
  listener = vi.mocked(chrome.runtime.onMessage.addListener).mock.calls[0][0];
});
beforeEach(() => {
  vi.clearAllMocks();
  saved = { settings: { ...DEFAULT_SETTINGS, ai: { provider: 'deepseek', apiKey: 'test-key', model: 'deepseek-flash' }, send: { ...DEFAULT_SETTINGS.send, minInterval: 0, maxInterval: 0 } } };
  vi.mocked(chrome.storage.local.get).mockImplementation(async () => saved);
  vi.mocked(chrome.storage.local.set).mockImplementation(async values => { Object.assign(saved, values); });
  vi.mocked(chrome.runtime.sendMessage).mockImplementation(message => new Promise(resolve => {
    listener(message, { tab: { id: 42 } } as chrome.runtime.MessageSender, resolve);
  }));
  vi.mocked(chrome.tabs.sendMessage).mockResolvedValue({ success: true });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: '匹配结果' } }] }) }));
  useCandidateStore.setState({ candidates: [], selectedCandidate: null, analyzing: false });
});

it('已保存的 DeepSeek 配置由后台调用，发送成功后只计数一次', async () => {
  await useSettingsStore.getState().loadSettings();
  await expect(aiService.chat([{ role: 'user', content: '分析简历' }])).resolves.toBe('匹配结果');
  expect(fetch).toHaveBeenCalledWith('https://api.deepseek.com/chat/completions', expect.objectContaining({ method: 'POST' }));
  useCandidateStore.getState().setCandidates([resume]);
  const candidate = useCandidateStore.getState().candidates[0];
  useCandidateStore.getState().selectCandidate(candidate);
  expect(await useCandidateStore.getState().sendGreeting(candidate, '您好')).toBe(true);
  expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'SEND_MESSAGE', payload: { resumeId: resume.id, message: '您好' } });
  expect(saved.sendRecords).toHaveLength(1);
  expect(useCandidateStore.getState().selectedCandidate?.status).toBe('sent');
});


it('页面发送失败时不增加发送记录', async () => {
  vi.mocked(chrome.tabs.sendMessage).mockResolvedValue({ success: false, error: '页面未确认发送成功' });
  const result = await chrome.runtime.sendMessage({ type: 'SEND_MESSAGE', payload: { resumeId: resume.id, message: '您好' } });
  expect(result.success).toBe(false);
  expect(saved.sendRecords).toBeUndefined();
});

it('达到上限时不会调用招聘页面发送', async () => {
  saved.sendRecords = Array(50).fill(Date.now());
  const result = await chrome.runtime.sendMessage({ type: 'SEND_MESSAGE', payload: { resumeId: resume.id, message: '您好' } });
  expect(result.error).toContain('上限');
  expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
});

it('发送间隔未到时不会调用招聘页面发送', async () => {
  saved.nextSendAt = Date.now() + 60000;
  const result = await chrome.runtime.sendMessage({ type: 'SEND_MESSAGE', payload: { resumeId: resume.id, message: '您好' } });
  expect(result.error).toContain('发送间隔');
  expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
});

it('重新打开页面后仍会阻止向同一候选人重复发送', async () => {
  const message = { type: 'SEND_MESSAGE', payload: { resumeId: resume.id, message: '您好' } };
  expect((await chrome.runtime.sendMessage(message)).success).toBe(true);
  expect((await chrome.runtime.sendMessage(message)).error).toContain('已向该候选人发送');
  expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(1);
  expect(saved.sendRecords).toHaveLength(1);
});


it('招呼已发送时，附加日志写入失败不会把结果改成发送失败', async () => {
  vi.mocked(chrome.storage.local.set).mockImplementation(async values => {
    if ('logs' in values) throw new Error('日志写入失败');
    Object.assign(saved, values);
  });
  const result = await chrome.runtime.sendMessage({ type: 'SEND_MESSAGE', payload: { resumeId: resume.id, message: '您好' } });
  expect(result.success).toBe(true);
  expect(saved.sendRecords).toHaveLength(1);
});
