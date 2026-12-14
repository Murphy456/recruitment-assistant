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

  const { jds, activeJD, loadJDs } = useJDStore();
  const { candidates, selectedCandidate, selectCandidate, setCandidates } = useCandidateStore();
  const { loadSettings, settings } = useSettingsStore();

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
        if (items.length) setCandidates(items.map(item => item.basicInfo));
        else {
          try { setCandidates([adapter.extractResumeDetail()]); }
          catch { setCandidates([]); }
        }
      } catch (error) { console.error('提取简历失败:', error); }
    };

    window.addEventListener('routeChange', handleRouteChange);
    handleRouteChange();
    const toggleSidebar = () => setCollapsed(value => !value);
    window.addEventListener('toggleSidebar', toggleSidebar);

    return () => {
      window.removeEventListener('routeChange', handleRouteChange);
      window.removeEventListener('toggleSidebar', toggleSidebar);
    };
  }, [adapter, setCandidates]);

  useEffect(() => {
    const container = document.getElementById('recruitment-assistant-sidebar');
    container?.classList.toggle('collapsed', collapsed);
    if (container) {
      container.style.width = collapsed ? '48px' : settings.display.sidebarWidth + 'px';
      container.style.setProperty('--ra-success', settings.display.scoreColors.high);
      container.style.setProperty('--ra-warning', settings.display.scoreColors.medium);
      container.style.setProperty('--ra-error', settings.display.scoreColors.low);
    }
  }, [collapsed, settings.display.sidebarWidth, settings.display.scoreColors]);

  if (collapsed) {
    return (
      <div className="collapsed-sidebar" onClick={() => setCollapsed(false)}>
        <span>展开</span>
      </div>
    );
  }

  return (
    <div className="sidebar-container">
      <Header
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        onSettings={() => setViewMode(viewMode === 'settings' ? 'list' : 'settings')}
      />

      {viewMode === 'settings' ? (
        <SettingsPanel />
      ) : viewMode === 'jdManager' ? (
        <JDManager onBack={() => setViewMode('list')} />
      ) : (
        <>
          <JDSelector
            jds={jds}
            activeJD={activeJD}
            onSelect={(jd) => useJDStore.getState().setActiveJD(jd)}
            onManage={() => setViewMode('jdManager')}
          />

          {viewMode === 'list' && (
            <CandidateList
              candidates={candidates}
              activeJD={activeJD}
              adapter={adapter}
              onSelect={(c) => {
                selectCandidate(c);
                setViewMode('detail');
              }}
            />
          )}

          {viewMode === 'detail' && selectedCandidate && (
            <CandidateDetail
              candidate={selectedCandidate}
              activeJD={activeJD}
              onBack={() => setViewMode('list')}
              adapter={adapter}
            />
          )}
        </>
      )}
    </div>
  );
};

export default Sidebar;
