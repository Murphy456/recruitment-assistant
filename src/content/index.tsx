import React from 'react';
import ReactDOM from 'react-dom/client';
import Sidebar from '../sidebar';
import { createSidebarContainer } from './utils/dom';
import { ZhilianAdapter } from './platforms/zhilian';
import './styles/main.css';

const adapters = [new ZhilianAdapter()];
let stopCurrent: (() => void) | undefined;

function mount() {
  let root: ReactDOM.Root | undefined;
  let adapter: ZhilianAdapter | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const refresh = () => {
    const detected = adapters.find(item => item.isTargetPage(window.location.href));
    if (!detected) {
      root?.unmount();
      document.getElementById('recruitment-assistant-sidebar')?.remove();
      root = undefined;
      adapter = undefined;
      return;
    }
    adapter = detected;
    if (!root) {
      root = ReactDOM.createRoot(createSidebarContainer());
      root.render(<React.StrictMode><Sidebar adapter={detected} /></React.StrictMode>);
    } else {
      window.dispatchEvent(new Event('routeChange'));
    }
  };

  const scheduleRefresh = () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 100);
  };
  const observer = new MutationObserver(records => {
    const isInsideSidebar = (node: Node) => {
      const element = node instanceof Element ? node : node.parentElement;
      return !!element?.closest('#recruitment-assistant-sidebar');
    };
    if (records.some(record => !isInsideSidebar(record.target) &&
      (record.type === 'characterData' || [...record.addedNodes, ...record.removedNodes].some(node => !isInsideSidebar(node))))) {
      scheduleRefresh();
    }
  });
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });

  const listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0] = (message, _sender, sendResponse) => {
    if (message?.type === 'TOGGLE_SIDEBAR') {
      if (!adapter) refresh();
      if (!adapter) { sendResponse({ success: false, error: '请在支持的招聘页面使用' }); return false; }
      window.dispatchEvent(new Event('toggleSidebar'));
      sendResponse({ success: true });
      return false;
    }
    if (message?.type !== 'SEND_MESSAGE') return false;
    if (!adapter || typeof message.payload?.message !== 'string' || typeof message.payload?.resumeId !== 'string') {
      sendResponse({ success: false, error: '候选人信息无效，请刷新页面' });
      return false;
    }
    adapter.sendMessage(message.payload.message, message.payload.resumeId).then(success => {
      sendResponse({ success, error: success ? undefined : '页面未确认发送成功' });
    }).catch(error => sendResponse({ success: false, error: error instanceof Error ? error.message : '发送失败' }));
    return true;
  };
  chrome.runtime.onMessage.addListener(listener);
  window.addEventListener('popstate', scheduleRefresh);
  window.addEventListener('hashchange', scheduleRefresh);
  refresh();
  return () => {
    observer.disconnect();
    clearTimeout(timer);
    chrome.runtime.onMessage.removeListener(listener);
    window.removeEventListener('popstate', scheduleRefresh);
    window.removeEventListener('hashchange', scheduleRefresh);
    root?.unmount();
    document.getElementById('recruitment-assistant-sidebar')?.remove();
  };
}

// CRXJS 调用此入口；重复执行时复用已挂载的实例。
export function onExecute(): () => void {
  if (stopCurrent) return stopCurrent;
  let dispose = () => {};
  const start = () => { dispose = mount(); };
  const stop = () => {
    document.removeEventListener('DOMContentLoaded', start);
    window.removeEventListener('unload', stop);
    dispose();
    stopCurrent = undefined;
  };
  stopCurrent = stop;
  window.addEventListener('unload', stop, { once: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  return stop;
}
