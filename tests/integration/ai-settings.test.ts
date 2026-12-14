import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from '../../src/stores/settings';
import { aiService } from '../../src/services/ai-provider';
import { DEFAULT_SETTINGS } from '../../src/types/settings';

describe('保存的 AI 配置与分析调用', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSettingsStore.setState({ settings: DEFAULT_SETTINGS, loading: false });
  });

  it('加载保存的 API 配置后能够发起分析', async () => {
    vi.mocked(chrome.storage.local.get).mockResolvedValue({ settings: {
      ...DEFAULT_SETTINGS, ai: { provider: 'qwen', apiKey: 'test-key', model: 'qwen-plus' },
    } });
    vi.mocked(chrome.runtime.sendMessage).mockResolvedValue({ success: true, content: '分析结果' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: '分析结果' } }] }) }));

    await useSettingsStore.getState().loadSettings();

    await expect(aiService.chat([{ role: 'user', content: '分析简历' }])).resolves.toBe('分析结果');
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'AI_CHAT', payload: { messages: [{ role: 'user', content: '分析简历' }] } });
    expect(fetch).not.toHaveBeenCalled();
  });
});
