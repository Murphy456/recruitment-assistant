/**
 * 候选人详情组件
 */

import React, { useState } from 'react';
import { Candidate, useCandidateStore } from '../stores/candidates';
import { JDProfile } from '../types/jd';
import { PlatformAdapter } from '../types/platform';
import { renderMessageTemplate } from '../utils/template';
import { useSettingsStore } from '../stores/settings';

interface CandidateDetailProps {
  candidate: Candidate;
  activeJD: JDProfile | null;
  onBack: () => void;
  adapter: PlatformAdapter;
}

const CandidateDetail: React.FC<CandidateDetailProps> = ({
  candidate,
  activeJD,
  onBack,
  adapter,
}) => {
  const [analyzing, setAnalyzing] = useState(false);
  const settings = useSettingsStore(state => state.settings);
  const { analyzeCandidate, sendGreeting } = useCandidateStore();

  const handleAnalyze = async () => {
    if (!activeJD) return;
    setAnalyzing(true);
    await analyzeCandidate(candidate, activeJD, adapter, true);
    setAnalyzing(false);
  };

  const handleSendGreeting = async () => {
    if (!activeJD?.messageTemplate) {
      alert('请先设置消息模板');
      return;
    }

    // 使用模板工具渲染消息
    const message = renderMessageTemplate(activeJD.messageTemplate, candidate.resume, activeJD);

    const success = await sendGreeting(candidate, message);
    if (success) {
      alert('消息发送成功');
    } else {
      alert(useCandidateStore.getState().selectedCandidate?.error || '消息发送失败');
    }
  };

  const getScoreClass = (score: number): string => {
    if (score >= settings.match.defaultThreshold) return 'high';
    if (score >= 40) return 'medium';
    return 'low';
  };

  const detailResult = candidate.jdId === activeJD?.id ? candidate.detailResult : undefined;
  const result = candidate.jdId === activeJD?.id ? candidate.detailResult || candidate.quickResult : undefined;

  return (
    <div className="candidate-detail">
      <div className="detail-header">
        <button className="back-btn" onClick={onBack}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          返回
        </button>
      </div>

      {/* 基本信息 */}
      <div className="detail-section">
        <h3>{candidate.resume.basic.name}</h3>
        <div className="basic-info">
          <span>{candidate.resume.basic.age}岁</span>
          <span>{candidate.resume.basic.gender}</span>
          <span>{candidate.resume.basic.education}</span>
          <span>{candidate.resume.basic.experience}年经验</span>
        </div>
        <div className="school-info">
          {candidate.resume.basic.school} · {candidate.resume.basic.major}
        </div>
      </div>

      {/* 匹配结果 */}
      {activeJD && (
        <div className="detail-section">
          <div className="section-header">
            <h4>匹配分析</h4>
            {!detailResult && (
              <button
                className="ra-btn ra-btn-secondary"
                onClick={handleAnalyze}
                disabled={analyzing}
              >
                {analyzing ? (
                  <>
                    <span className="ra-loading" style={{ marginRight: '6px' }}></span>
                    分析中
                  </>
                ) : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
                      <circle cx="11" cy="11" r="8"></circle>
                      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    详细分析
                  </>
                )}
              </button>
            )}
          </div>

          {result ? (
            <div className="match-result">
              <div className={`overall-score ${getScoreClass(result.score)}`}>
                <span className="score">{result.score}</span>
                <span className="label">匹配度</span>
              </div>

              {detailResult && (
                <>
                  {/* 标签 */}
                  {settings.display.showTags && <div className="tags">
                    {detailResult.tags.map((tag, i) => (
                      <span key={i} className="tag neutral">
                        {tag}
                      </span>
                    ))}
                  </div>

                  }
                  {/* 推荐理由 */}
                  {settings.display.showReason && <div className="recommend-reason">
                    <h5>推荐理由</h5>
                    <p>{detailResult.recommendReason}</p>
                  </div>

                  }
                  {/* 顾虑 */}
                  {detailResult.concerns.length > 0 && (
                    <div className="concerns">
                      <h5>潜在顾虑</h5>
                      <ul>
                        {detailResult.concerns.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 技能匹配 */}
                  <div className="skill-match">
                    <h5>技能匹配</h5>
                    <div className="matched">
                      {detailResult.skillMatch.matched.map((s, i) => (
                        <span key={i} className="tag positive">
                          {s}
                        </span>
                      ))}
                    </div>
                    {detailResult.skillMatch.missing.length > 0 && (
                      <div className="missing">
                        <span>缺失：</span>
                        {detailResult.skillMatch.missing.map((s, i) => (
                          <span key={i} className="tag negative">
                            {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="no-result">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--ra-text-faint)', marginBottom: '8px' }}>
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <p>请选择职位画像并进行分析</p>
            </div>
          )}
        </div>
      )}

      {/* 操作按钮 */}
      {candidate.error && <p role="alert">{candidate.error}</p>}
      <div className="detail-actions">
        <button
          className="ra-btn ra-btn-primary"
          onClick={handleSendGreeting}
          disabled={!activeJD || candidate.status === 'sent' || candidate.status === 'sending' || candidate.status === 'analyzing'}
        >
          {candidate.status === 'sent' ? (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              已发送
            </>
          ) : (
            <>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
                <line x1="22" y1="2" x2="11" y2="13"></line>
                <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
              </svg>
              发送招呼
            </>
          )}
        </button>
      </div>
    </div>
  );
};

export default CandidateDetail;
