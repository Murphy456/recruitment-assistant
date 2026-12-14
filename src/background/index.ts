import { DEFAULT_SETTINGS, mergeSettings } from '../types/settings';
import { ChatMessage, OpenAICompatibleProvider } from '../services/ai-provider';

chrome.runtime.onInstalled.addListener(async details => {
  if (details.reason === 'install') await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
});

const handledTypes = new Set(['GET_SETTINGS', 'SAVE_SETTINGS', 'LOG_ACTION', 'CHECK_DAILY_LIMIT', 'RECORD_SEND', 'AI_CHAT', 'SEND_MESSAGE']);
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !handledTypes.has(message.type)) return false;
  handleMessage(message, sender).then(sendResponse).catch(error => sendResponse({
    success: false, error: error instanceof Error ? error.message : '操作失败',
  }));
  return true;
});

interface LogEntry { action: string; resumeId?: string; jdId?: string; score?: number; timestamp: number }

async function getSettings() {
  const result = await chrome.storage.local.get('settings');
  return mergeSettings(result.settings);
}

async function handleMessage(message: { type: string; payload?: unknown }, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (message.type) {
    case 'GET_SETTINGS': return getSettings();
    case 'SAVE_SETTINGS':
      await chrome.storage.local.set({ settings: mergeSettings(message.payload as Parameters<typeof mergeSettings>[0]) });
      return true;
    case 'CHECK_DAILY_LIMIT': return checkDailyLimit();
    case 'RECORD_SEND': return { success: false, error: '发送次数由后台在发送成功后统一记录' };
    case 'LOG_ACTION': return logAction(message.payload as LogEntry);
    case 'AI_CHAT': {
      const payload = message.payload as { messages?: ChatMessage[] } | undefined;
      if (!Array.isArray(payload?.messages) || !payload.messages.length || !payload.messages.every(item =>
        item && ['system', 'user', 'assistant'].includes(item.role) && typeof item.content === 'string')) {
        throw new Error('AI 请求格式无效');
      }
      const settings = await getSettings();
      const content = await new OpenAICompatibleProvider(settings.ai).chat(payload.messages);
      return { success: true, content };
    }
    case 'SEND_MESSAGE': return sendMessage(message.payload, sender);
  }
}

const oneDayAgo = () => Date.now() - 24 * 60 * 60 * 1000;
async function checkDailyLimit() {
  const result = await chrome.storage.local.get(['sendRecords', 'settings']);
  const records: number[] = result.sendRecords || [];
  const settings = mergeSettings(result.settings);
  const count = records.filter(time => time > oneDayAgo()).length;
  return { canSend: count < settings.send.dailyLimit, count };
}

let sending = false;
async function sendMessage(raw: unknown, sender: chrome.runtime.MessageSender) {
  const payload = raw as { resumeId?: string; message?: string } | undefined;
  if (!payload || typeof payload.resumeId !== 'string' || typeof payload.message !== 'string' || !payload.message.trim()) {
    throw new Error('消息或候选人信息无效');
  }
  if (sender.tab?.id === undefined) throw new Error('请在招聘页面中发送招呼');
  if (sending) throw new Error('正在发送招呼，请稍后再试');
  sending = true;
  try {
    const result = await chrome.storage.local.get(['sendRecords', 'sentResumes', 'nextSendAt', 'settings']);
    const settings = mergeSettings(result.settings);
    const records: number[] = (result.sendRecords || []).filter((time: number) => time > oneDayAgo());
    const sentResumes: Record<string, number> = Object.fromEntries(Object.entries(result.sentResumes || {}).filter(([, time]) => Number(time) > oneDayAgo())) as Record<string, number>;
    if (sentResumes[payload.resumeId]) throw new Error('过去24小时已向该候选人发送过招呼');
    if (records.length >= settings.send.dailyLimit) throw new Error('已达到今日发送上限');
    if (Number(result.nextSendAt) > Date.now()) {
      throw new Error('发送间隔未到，请在' + Math.ceil((result.nextSendAt - Date.now()) / 1000) + '秒后重试');
    }
    const response = await chrome.tabs.sendMessage(sender.tab.id, { type: 'SEND_MESSAGE', payload });
    if (!response?.success) throw new Error(response?.error || '招聘页面未能完成发送');
    const now = Date.now();
    const min = Math.max(0, settings.send.minInterval);
    const max = Math.max(min, settings.send.maxInterval);
    const interval = min + Math.random() * (max - min);
    records.push(now);
    sentResumes[payload.resumeId] = now;
    await chrome.storage.local.set({ sendRecords: records, sentResumes, nextSendAt: now + interval * 1000 });
    await logAction({ action: 'send', resumeId: payload.resumeId, timestamp: now }).catch(() => false);
    return { success: true };
  } finally { sending = false; }
}

async function logAction(entry: LogEntry) {
  const result = await chrome.storage.local.get(['logs', 'settings']);
  if (!mergeSettings(result.settings).privacy.enableLogging) return true;
  const logs: LogEntry[] = result.logs || [];
  logs.push({ ...entry, timestamp: Date.now() });
  await chrome.storage.local.set({ logs: logs.slice(-1000) });
  return true;
}

chrome.alarms.create('cleanup', { periodInMinutes: 60 });
chrome.alarms.onAlarm.addListener(async alarm => {
  if (alarm.name !== 'cleanup') return;
  const result = await chrome.storage.local.get(['sendRecords', 'sentResumes']);
  await chrome.storage.local.set({
    sendRecords: (result.sendRecords || []).filter((time: number) => time > oneDayAgo()),
    sentResumes: Object.fromEntries(Object.entries(result.sentResumes || {}).filter(([, time]) => Number(time) > oneDayAgo())),
  });
});
