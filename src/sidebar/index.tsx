/**
 * 侧边栏主组件
 */

import React, { useEffect, useState } from 'react';
import { PlatformAdapter } from '../types/platform';
import { useJDStore } from '../stores/jds';
import { useCandidateStore } from '../stores/candidates';
import { useSettingsStore } from '../stores/settings';
import Header from './Header';
import JDSelector from './JDSelector';
import JDManager from './JDManager';
import CandidateList from './CandidateList';
import CandidateDetail from './CandidateDetail';
import SettingsPanel from './SettingsPanel';

interface SidebarProps {
  adapter: PlatformAdapter;
}

type ViewMode = 'list' | 'detail' | 'settings' | 'jdManager';

const Sidebar: React.FC<SidebarProps> = ({ adapter }) => {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [collapsed, setCollapsed] = useState(false);

  const visibility = React.useRef({ collapsed: false, touched: false });
  const toggleSidebar = React.useCallback(() => {
    const next = !visibility.current.collapsed;
    visibility.current = { collapsed: next, touched: true };
    setCollapsed(next);
    void chrome.storage.local.set({sidebarCollapsed: next}).catch(() => undefined);
  }, []);

  useEffect(() => {
    let mounted = true;
    void chrome.storage.local.get('sidebarCollapsed').then(data => {
      if (mounted && !visibility.current.touched && data.sidebarCollapsed === true) {
        visibility.current.collapsed = true;
        setCollapsed(true);
      }
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, []);

  const { jds, activeJD, loadJDs } = useJDStore();
  const [review, setReview] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const { generation, analyzing, candidates, selectedCandidate, selectCandidate, setCandidates } = useCandidateStore();
  const { loadSettings, settings } = useSettingsStore();

  const [readFailed, setReadFailed] = useState(false);

  const visible = review.filter(id => candidates.filter(c => c.resume.id === id).length === 1);
  const position = visible.indexOf(selectedCandidate?.resume.id || '');
  useEffect(() => {
    if (viewMode !== 'detail') return;
    if (visible.length !== review.length) setReview(visible);
    if (position < 0) {
      setViewMode('list');
      setNotice('候选名单已变化，请重新选择');
    }
  }, [viewMode, visible, review, position]);

  // 初始化
  useEffect(() => {
    loadSettings();
    loadJDs();
    const onSettingsChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes.settings) void loadSettings();
    };
    chrome.storage.onChanged.addListener(onSettingsChanged);
    return () => chrome.storage.onChanged.removeListener(onSettingsChanged);
  }, [loadSettings, loadJDs]);

  // 监听页面变化，提取简历
  useEffect(() => {
    const handleRouteChange = () => {
      try {
        const items = adapter.extractListItems();
        if (!items.length && new URLSearchParams(location.search).has('resumeNumber')) {
          setCandidates([adapter.extractResumeDetail()]);
        } else setCandidates(items.map(item => item.basicInfo));
        setReadFailed(false);
      } catch {
        setCandidates([]);
        setReadFailed(true);
      }
    };

    window.addEventListener('routeChange', handleRouteChange);
    handleRouteChange();

    window.addEventListener('toggleSidebar', toggleSidebar);

    return () => {
      setCandidates([]);
      window.removeEventListener('routeChange', handleRouteChange);
      window.removeEventListener('toggleSidebar', toggleSidebar);
    };
  }, [adapter, setCandidates, toggleSidebar]);

  useEffect(() => {
    const container = document.getElementById('recruitment-assistant-sidebar');
    container?.classList.toggle('collapsed', collapsed);
    if (container) {
      container.style.width = collapsed ? '28px' : settings.display.sidebarWidth + 'px';
      container.style.setProperty('--ra-success', settings.display.scoreColors.high);
      container.style.setProperty('--ra-warning', settings.display.scoreColors.medium);
      container.style.setProperty('--ra-error', settings.display.scoreColors.low);
    }
  }, [collapsed, settings.display.sidebarWidth, settings.display.scoreColors]);

  return (
    <>
    {collapsed && <button type="button" className="collapsed-sidebar" aria-label="展开侧边栏" onClick={toggleSidebar}>
      <span>展开</span>
    </button>}
    <div className="sidebar-container" hidden={collapsed}>
      <Header
        collapsed={collapsed}
        onToggle={toggleSidebar}
        onSettings={() => setViewMode(viewMode === 'settings' ? 'list' : 'settings')}
      />

      {viewMode === 'settings' && <SettingsPanel />}
      {viewMode === 'jdManager' && <JDManager onBack={() => setViewMode('list')} />}
      {(viewMode === 'list' || viewMode === 'detail') && <JDSelector
            locked={analyzing}
            jds={jds}
            activeJD={activeJD}
            onSelect={(jd) => useJDStore.getState().setActiveJD(jd)}
            onManage={() => setViewMode('jdManager')}
          />}

          {viewMode === 'list' && readFailed && <div role="alert">列表读取失败
            <button onClick={() => window.dispatchEvent(new Event('routeChange'))}>重试</button>
          </div>}
          {notice && <p role="status">{notice}</p>}
          {!readFailed && (
            <CandidateList
              key={'list-' + generation}
              adapter={adapter}
              hidden={viewMode !== 'list'}
              returnId={selectedCandidate?.resume.id}
              candidates={candidates}
              activeJD={activeJD}
              onSelect={(c, ids) => {
                setNotice('');
                setReview(ids);
                selectCandidate(c);
                setViewMode('detail');
              }}
            />
          )}

          {viewMode === 'detail' && selectedCandidate && (
            <CandidateDetail
              key={'detail-' + selectedCandidate.resume.id}
              position={position}
              total={visible.length}
              onMove={step => {
                const target = candidates.find(c => c.resume.id === visible[position + step]);
                if (target) selectCandidate(target);
              }}
              candidate={selectedCandidate}
              activeJD={activeJD}
              onBack={() => setViewMode('list')}
              adapter={adapter}
            />
          )}
    </div>
    </>
  );
};

export default Sidebar;
