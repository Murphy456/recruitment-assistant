/**
 * 候选人列表组件
 */

import React from 'react';
import { Candidate, useCandidateStore } from '../stores/candidates';
import { JDProfile } from '../types/jd';
import { quickMatch } from '../services/matcher';
import { PlatformAdapter } from '../types/platform';
import { useSettingsStore } from '../stores/settings';

interface CandidateListProps {
  candidates: Candidate[];
  activeJD: JDProfile | null;
  adapter: PlatformAdapter;
  onSelect: (candidate: Candidate) => void;
}

const CandidateList: React.FC<CandidateListProps> = ({ candidates, activeJD, adapter, onSelect }) => {
  const threshold = useSettingsStore(state => state.settings.match.defaultThreshold);
  const analyzing = useCandidateStore(state => state.analyzing);
  const getScore = (candidate: Candidate): number => {
    if (candidate.detailResult && candidate.jdId === activeJD?.id) {
      return candidate.detailResult.score;
    }
    if (candidate.quickResult && candidate.jdId === activeJD?.id) {
      return candidate.quickResult.score;
    }
    if (activeJD) {
      return quickMatch(candidate.resume, activeJD).score;
    }
    return 0;
  };

  const getScoreClass = (score: number): string => {
    if (score >= threshold) return 'high';
    if (score >= 40) return 'medium';
    return 'low';
  };

  const getStatusText = (status: Candidate['status']): string => {
    switch (status) {
      case 'pending':
        return '待分析';
      case 'analyzing':
        return '分析中';
      case 'ready':
        return '已分析';
      case 'sending':
        return '发送中';
      case 'sent':
        return '已发送';
      case 'error':
        return '错误';
      default:
        return '';
    }
  };

  const handleBatchAnalyze = () => {
    if (activeJD) {
      useCandidateStore.getState().analyzeAll(activeJD, adapter);
    }
  };

  return (
    <div className="candidate-list">
      <div className="list-header">
        <span>
          候选人
          <span style={{ marginLeft: '6px', fontWeight: '400', color: 'var(--ra-text-faint)' }}>
            {candidates.length}
          </span>
        </span>
        {activeJD && candidates.length > 0 && (
          <button className="ra-btn ra-btn-secondary" onClick={handleBatchAnalyze} disabled={analyzing}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
              <line x1="12" y1="22.08" x2="12" y2="12"></line>
            </svg>
            批量分析
          </button>
        )}
      </div>

      {candidates.length === 0 ? (
        <div className="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--ra-text-faint)', marginBottom: '12px' }}>
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
            <circle cx="9" cy="7" r="4"></circle>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
          </svg>
          <p>暂无候选人数据</p>
          <p className="hint">请浏览招聘平台的简历列表页</p>
        </div>
      ) : (
        <div className="list-content">
          {candidates.map((candidate) => {
            const score = getScore(candidate);
            const scoreClass = getScoreClass(score);

            return (
              <div
                key={candidate.resume.id}
                className="candidate-card"
                onClick={() => onSelect(candidate)}
              >
                <div className="card-header">
                  <span className="name">{candidate.resume.basic.name}</span>
                  <span className={`match-score ${scoreClass}`}>{score}</span>
                </div>
                <div className="card-info">
                  <span>{candidate.resume.basic.education}</span>
                  <span>{candidate.resume.basic.experience}年经验</span>
                </div>
                <div className="card-intention">
                  {candidate.resume.intention.position}
                </div>
                <div className="card-status">
                  <span className={`status ${candidate.status}`}>
                    {getStatusText(candidate.status)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CandidateList;
