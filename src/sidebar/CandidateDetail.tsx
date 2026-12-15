import { evidence } from './evidence';
import { screenResume } from './screening';
/**
 * 候选人详情组件
 */

import React from 'react';
import { Candidate, currentResult, useCandidateStore } from '../stores/candidates';
import { JDProfile } from '../types/jd';
import { PlatformAdapter } from '../types/platform';
import { renderMessageTemplate } from '../utils/template';
import { useSettingsStore } from '../stores/settings';

interface CandidateDetailProps {
  position?: number;
  total?: number;
  onMove?: (step: number) => void;
  candidate: Candidate;
  activeJD: JDProfile | null;
  onBack: () => void;
  adapter: PlatformAdapter;
}

const CandidateDetail: React.FC<CandidateDetailProps> = ({
  position = 0, total = 1, onMove, candidate,
  activeJD,
  onBack,
  adapter,
}) => {
  const analyzing = candidate.status === 'analyzing';
  const settings = useSettingsStore(state => state.settings);
  const { analyzeCandidate, sendGreeting, analyzing: batchBusy, candidates } = useCandidateStore();

  const handleAnalyze = async () => {
    if (!activeJD) return;
    await analyzeCandidate(candidate, activeJD, adapter, true);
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

  const detailResult = currentResult(candidate, activeJD);
  const quote = detailResult && evidence(candidate.resume, detailResult);
  const reason = detailResult?.workMatch.highlights.find(value => value.trim())
    || Object.values(detailResult?.hardConditions || {}).find(condition => condition.reason.trim())?.reason;
  const local = activeJD && !detailResult && screenResume(candidate.resume, activeJD);

  return (
    <>
    <div className="candidate-detail">
      <div className="detail-header">
        <button className="back-btn" onClick={onBack}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          返回列表
        </button>
        <span>第 {position+1} / {total} 人</span>
      </div>

      {/* 基本信息 */}
      <div className="detail-section">
        <h3>{candidate.resume.basic.name}</h3>
        <div className="basic-info">
          {candidate.resume.basic.age > 0 && <span>{candidate.resume.basic.age}岁</span>}
          <span>{candidate.resume.basic.gender}</span>
          <span>{candidate.resume.basic.education}</span>
          <span>{candidate.resume.basic.experienceKnown === false ? '年限未知' : candidate.resume.basic.experience + '年经验'}</span>
        </div>
        <div className="school-info">
          {[candidate.resume.basic.school, candidate.resume.basic.major].filter(Boolean).join(' · ')}
        </div>
      </div>

      {local && <section className="detail-section">
        <h4>初筛</h4>
        <p>依据 {local.reason}</p>
        <p>待核实 {local.check}</p>
      </section>}
      {activeJD && (
        <div className="detail-section">
          <div className="section-header">
            <h4>匹配分析</h4>
            <button className="ra-btn ra-btn-secondary" onClick={handleAnalyze}
              disabled={batchBusy || candidates.some(c=>c.request) || analyzing || candidate.status === 'sending'}>
              {analyzing ? '分析中' : detailResult ? '重新分析' : 'AI 详细分析'}
            </button>
          </div>

          {detailResult ? (
            <div className="match-result">
              <div className={`overall-score ${getScoreClass(detailResult.score)}`}>
                <span className="score">{detailResult.score}</span>
                <span className="label">AI 匹配度</span>
              </div>

              <h4>匹配依据</h4>
              <p>{(settings.display.showReason ? reason : quote?.text) || '暂无可核实依据'}</p>
              {quote ? <blockquote className="ra-quote">
                <strong>简历原文 · {quote.section}</strong><p>“{quote.text}”</p>
              </blockquote> : <p>请在智联原简历核实</p>}
              <h4 className="ra-question">待核实</h4>
              <p>{detailResult.concerns[0] || detailResult.workMatch.gaps[0] || '请核对项目职责与贡献'}</p>
              {detailResult.interviewQuestions[0] && <><h4>建议追问</h4><p>{detailResult.interviewQuestions[0]}</p></>}
              <details>
                <summary>查看完整分析</summary>
                {settings.display.showReason && <>
                  {Object.values(detailResult.hardConditions).map((item,i)=><p key={i}>{item.reason}</p>)}
                  {detailResult.workMatch.highlights.map((item,i)=><p key={i}>{item}</p>)}
                </>}
                {detailResult.workMatch.gaps.map((item,i)=><p key={i}>{item}</p>)}
                {detailResult.interviewQuestions.slice(1).map((item,i)=><p key={i}>{item}</p>)}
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
              </details>
            </div>
          ) : (
            <p>仅在点击分析后读取简历</p>
          )}
        </div>
      )}

      {/* 操作按钮 */}
      {candidate.error && <p role="alert">{candidate.error}</p>}
      <div className="detail-actions">
        <button
          className="ra-btn ra-btn-primary"
          onClick={handleSendGreeting}
          disabled={batchBusy || !activeJD || (candidate.contacted || candidate.status === 'sent') || candidate.status === 'sending' || candidate.status === 'analyzing'}
        >
          {(candidate.contacted || candidate.status === 'sent') ? (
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
    <footer className="ra-foot ra-actions">
      <button disabled={position <= 0} onClick={() => onMove?.(-1)}>上一位</button>
      <button className="ra-primary" disabled={position >= total - 1} onClick={() => onMove?.(1)}>下一位</button>
    </footer>
    </>
  );
};

export default CandidateDetail;
