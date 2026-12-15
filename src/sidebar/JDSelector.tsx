/**
 * JD 选择器组件
 */

import React from 'react';
import { JDProfile } from '../types/jd';

interface JDSelectorProps {
  locked?: boolean;
  jds: JDProfile[];
  activeJD: JDProfile | null;
  onSelect: (jd: JDProfile | null) => void;
  onManage: () => void;
}

const JDSelector: React.FC<JDSelectorProps> = ({ locked, jds, activeJD, onSelect, onManage }) => {
  return (
    <div className="jd-selector">
      <div className="jd-selector-header">
        <label>职位画像</label>
        <button disabled={locked} className="manage-btn" onClick={onManage} title="管理职位画像">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '4px' }}>
            <path d="M12 20h9"></path>
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
          </svg>
          {jds.length ? '管理' : '新建职位'}
        </button>
      </div>
      <select disabled={locked} aria-label="选择职位画像"
        value={activeJD?.id || ''}
        onChange={(e) => {
          const jd = jds.find((j) => j.id === e.target.value);
          onSelect(jd || null);
        }}
      >
        <option value="">选择职位画像...</option>
        {jds.map((jd) => (
          <option key={jd.id} value={jd.id}>
            {jd.name}
          </option>
        ))}
      </select>
    </div>
  );
};

export default JDSelector;
