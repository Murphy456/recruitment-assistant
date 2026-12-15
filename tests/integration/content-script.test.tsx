import { afterEach, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { onExecute } from '../../src/content/index';

vi.mock('../../src/services/storage', () => ({ storageService: {
  init: vi.fn().mockResolvedValue(undefined), getAllJDs: vi.fn().mockResolvedValue([]),
} }));

let stop: (() => void) | void;
afterEach(async () => {
  await act(async () => { if (typeof stop === 'function') stop(); });
  document.body.innerHTML = '';
});

it('扩展按钮可切换侧边栏，重复初始化不会重复注册或挂载', async () => {
  vi.clearAllMocks();
  vi.mocked(chrome.storage.local.get).mockResolvedValue({});
  await act(async () => { stop = onExecute(); onExecute(); });
  const calls = vi.mocked(chrome.runtime.onMessage.addListener).mock.calls;
  expect(calls).toHaveLength(1);
  const listener = calls[0][0];
  await act(async () => { listener({ type: 'TOGGLE_SIDEBAR' }, {}, vi.fn()); });
  expect(screen.getByText('展开')).toBeInTheDocument();
  expect(document.getElementById('recruitment-assistant-sidebar')).toHaveClass('collapsed');
  await act(async () => { listener({ type: 'TOGGLE_SIDEBAR' }, {}, vi.fn()); });
  expect(screen.getByRole('heading', { name: '招聘助手' })).toBeInTheDocument();
  expect(document.querySelectorAll('#recruitment-assistant-sidebar')).toHaveLength(1);
});

it('restores the handle and saves only the new visibility preference', async () => {
  vi.mocked(chrome.storage.local.get).mockResolvedValue({ sidebarCollapsed: true });
  await act(async () => { stop = onExecute(); });
  const handle = screen.getByRole('button', { name: '展开侧边栏' });
  await act(async () => { handle.click(); });
  expect(chrome.storage.local.set).toHaveBeenCalledWith({sidebarCollapsed:false});
  expect(screen.getByRole('button', {name:'收起侧边栏'})).toBeVisible();
});
