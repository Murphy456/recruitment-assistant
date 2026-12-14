/**
 * Options 页面脚本
 */

import { Settings, mergeSettings } from '../types/settings';

// 加载设置
async function loadSettings(): Promise<void> {
  const result = await chrome.storage.local.get('settings');
  const settings = mergeSettings(result.settings);

  // AI 配置
  (document.getElementById('aiProvider') as HTMLSelectElement).value = settings.ai.provider;
  (document.getElementById('aiModel') as HTMLInputElement).value = settings.ai.model;
  (document.getElementById('apiKey') as HTMLInputElement).value = settings.ai.apiKey;
  (document.getElementById('customBaseUrl') as HTMLInputElement).value = settings.ai.customBaseUrl || '';

  // 根据提供商显示/隐藏自定义 URL 输入框
  updateCustomUrlVisibility(settings.ai.provider);

  // 匹配配置
  (document.getElementById('defaultThreshold') as HTMLInputElement).value = String(
    settings.match.defaultThreshold
  );
  (document.getElementById('scoringMode') as HTMLSelectElement).value =
    settings.match.scoringRuleDefault.mode;
  (document.getElementById('strictness') as HTMLSelectElement).value =
    settings.match.scoringRuleDefault.strictness;

  // 发送配置
  (document.getElementById('dailyLimit') as HTMLInputElement).value = String(
    settings.send.dailyLimit
  );
  (document.getElementById('minInterval') as HTMLInputElement).value = String(
    settings.send.minInterval
  );
  (document.getElementById('maxInterval') as HTMLInputElement).value = String(
    settings.send.maxInterval
  );

  // 显示配置
  (document.getElementById('showTags') as HTMLInputElement).checked = settings.display.showTags;
  (document.getElementById('showReason') as HTMLInputElement).checked = settings.display.showReason;
}

// 更新自定义 URL 输入框的显示状态
function updateCustomUrlVisibility(provider: string): void {
  const customUrlGroup = document.getElementById('customUrlGroup');
  if (customUrlGroup) {
    customUrlGroup.style.display = provider === 'custom' ? 'block' : 'none';
  }
}

// 保存设置
async function saveSettings(): Promise<void> {
  const current = mergeSettings((await chrome.storage.local.get('settings')).settings);
  const settings: Settings = {
    ai: {
      provider: (document.getElementById('aiProvider') as HTMLSelectElement).value as Settings['ai']['provider'],
      model: (document.getElementById('aiModel') as HTMLInputElement).value,
      apiKey: (document.getElementById('apiKey') as HTMLInputElement).value,
      customBaseUrl: (document.getElementById('customBaseUrl') as HTMLInputElement).value,
    },
    match: {
      defaultThreshold: parseInt(
        (document.getElementById('defaultThreshold') as HTMLInputElement).value,
        10
      ),
      scoringRuleDefault: {
        mode: (document.getElementById('scoringMode') as HTMLSelectElement).value as
          | 'simple'
          | 'advanced',
        strictness: (document.getElementById('strictness') as HTMLSelectElement).value as
          | 'loose'
          | 'medium'
          | 'strict',
      },
    },
    send: {
      dailyLimit: parseInt((document.getElementById('dailyLimit') as HTMLInputElement).value, 10),
      minInterval: parseInt((document.getElementById('minInterval') as HTMLInputElement).value, 10),
      maxInterval: parseInt((document.getElementById('maxInterval') as HTMLInputElement).value, 10),
      maxRetry: current.send.maxRetry,
    },
    display: {
      scoreColors: current.display.scoreColors,
      showTags: (document.getElementById('showTags') as HTMLInputElement).checked,
      showReason: (document.getElementById('showReason') as HTMLInputElement).checked,
      sidebarWidth: current.display.sidebarWidth,
    },
    privacy: current.privacy,
  };

  const valid = [settings.match.defaultThreshold, settings.send.dailyLimit, settings.send.minInterval, settings.send.maxInterval].every(Number.isFinite);
  if (!valid || settings.match.defaultThreshold < 0 || settings.match.defaultThreshold > 100 || settings.send.dailyLimit < 1 || settings.send.minInterval < 0 || settings.send.maxInterval < settings.send.minInterval) {
    alert('请检查匹配阈值、发送上限和发送间隔');
    return;
  }
  await chrome.storage.local.set({ settings });

  // 显示提示
  const toast = document.getElementById('toast')!;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2000);
}

// 绑定事件
document.getElementById('saveBtn')?.addEventListener('click', saveSettings);

// 监听提供商变化
document.getElementById('aiProvider')?.addEventListener('change', (e) => {
  const provider = (e.target as HTMLSelectElement).value;
  updateCustomUrlVisibility(provider);
  (document.getElementById('aiModel') as HTMLInputElement).value = provider === 'deepseek' ? 'deepseek-flash' : provider === 'qwen' ? 'qwen-plus' : '';
});

// 初始化
loadSettings();
