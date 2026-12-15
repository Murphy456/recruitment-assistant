import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { aiService } from '../services/ai-provider';
import type { PlatformAdapter } from '../types/platform';
import { useSettingsStore } from '../stores/settings';
import { Candidate, currentResult, eligible, useCandidateStore } from '../stores/candidates';
import type { JDProfile } from '../types/jd';
import { screenResume, priorityOrder } from './screening';

interface Props {
  candidates: Candidate[];
  activeJD: JDProfile | null;
  adapter: PlatformAdapter;
  hidden?: boolean;
  returnId?: string;
  onSelect: (candidate: Candidate, ids: string[]) => void;
}

export default function CandidateList({ candidates, activeJD, adapter, hidden, returnId, onSelect }: Props) {
  const { display: { showReason }, match: {defaultThreshold: threshold} } = useSettingsStore(state => state.settings);
  const { analyzing, batch, runBatch } = useCandidateStore();
  const [priority, sort] = useState(false);
  const [chosen, choose] = useState<string[]>([]);
  const [notice, notify] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  const offset = useRef<number>();
  const busy = analyzing || candidates.some(c => c.request);
  const available = activeJD ? eligible(candidates, activeJD) : [];
  const selected = chosen.filter(id => available.includes(id));
  useEffect(() => {
    if (chosen.length !== selected.length) choose(selected);
  }, [chosen, selected]);

  useLayoutEffect(() => {
    if (hidden || offset.current === undefined || !scroll.current) return;
    const list = scroll.current;
    const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>('.ra-row'));
    const target = buttons.find(b => b.dataset.id === returnId) || buttons[0];
    if (target) {
      list.scrollTop += target.getBoundingClientRect().top - list.getBoundingClientRect().top - offset.current;
      target.focus({preventScroll:true});
    }
    offset.current = undefined;
  }, [hidden, returnId]);

  let rows = candidates;
  if (activeJD && priority) {
    if (analyzing && batch) {
      const order = priorityOrder(batch.initial, activeJD, threshold).map(c => c.resume.id);
      const rank = (c: Candidate) => order.includes(c.resume.id) ? order.indexOf(c.resume.id) : order.length;
      rows = [...candidates].sort((a,b) => rank(a)-rank(b));
    } else rows = priorityOrder(candidates, activeJD, threshold);
  }
  const ids = rows.map(c => c.resume.id);
  const count = rows.filter(c => currentResult(c,activeJD)).length;
  function start(retryId?: string) {
    if (!activeJD || busy) return;
    if (!aiService.isReady()) { notify('请先在设置中填写 API Key'); return; }
    notify('');
    void runBatch(retryId ? [retryId] : selected, activeJD, adapter, !!retryId);
  }
  return <div className="ra-browser" hidden={hidden}>
    <div className="ra-tools">
      <button aria-pressed={!priority} onClick={() => sort(false)}>智联原序</button>
      <button aria-pressed={priority} disabled={!activeJD} onClick={() => sort(true)}>优先看</button>
      <small>共 {rows.length} 人 · {selected.length ? '已选 ' + selected.length : 'AI 已分析 ' + count} 人</small>
    </div>
    <div className="candidate-list" ref={scroll}>
    {!rows.length && <p className="empty-state">当前页暂无候选人</p>}
    {rows.map((candidate,index) => {
      const { resume } = candidate;
      const { basic } = resume;
      const ai = currentResult(candidate, activeJD);
      const local = activeJD && screenResume(resume, activeJD);
      const reason = (showReason && ai && ai.workMatch.highlights[0]) || local?.reason;
      const check = (showReason && ai && ai.concerns[0]) || local?.check;
      const ambiguous = ids.indexOf(resume.id) !== ids.lastIndexOf(resume.id);
      const checked = selected.includes(resume.id);
      const waiting = analyzing && batch?.ids.includes(resume.id) && !batch.done.includes(resume.id)
        && !batch.failed.includes(resume.id) && !candidate.phase;
      return <div className="ra-entry" key={ambiguous ? resume.id + ':' + index : resume.id}>
        {activeJD && !ambiguous && (ai
          ? <span className="ra-finished" title="已分析，可在详情重新分析" aria-label="已分析，可在详情重新分析">✓</span>
          : <input type="checkbox" aria-label={'选择' + basic.name} disabled={busy || !available.includes(resume.id)}
              checked={checked} onChange={() => choose(checked ? selected.filter(id => id !== resume.id) : [...selected,resume.id])}/>)}
        <button type="button" className="ra-row" data-id={resume.id} disabled={ambiguous} onClick={event => {
          offset.current = event.currentTarget.getBoundingClientRect().top - (scroll.current?.getBoundingClientRect().top || 0);
          onSelect(candidate,ids.filter(id => ids.indexOf(id) === ids.lastIndexOf(id)));
        }}>
        <span className="ra-person">
          <strong title={basic.name}>{basic.name || '姓名未知'}</strong>
          <span>{basic.experienceKnown === false ? '年限未知' : basic.experience + ' 年'} · {basic.education || '学历未知'}</span>
          {activeJD && <b>{ai ? 'AI ' + ai.score : '初筛'}</b>}
        </span>
        {(candidate.contacted || candidate.status === 'sent') && <small>已发送</small>}
        {candidate.status === 'sending' && <small>发送中</small>}
        {ambiguous && <small>编号重复，请核对原简历</small>}
        {waiting && <small>等待</small>}
        {candidate.phase && <small>{candidate.phase}</small>}

        {local && <>
          <span className="ra-line"><b>依据</b><span title={reason}>{reason}</span></span>
          <span className="ra-line"><b>待核实</b><span title={check}>{check}</span></span>
        </>}
        </button>
        {candidate.error && <div className="ra-failure">{candidate.error}
          {!ai && candidate.analysisFailed && !ambiguous &&
            <button disabled={busy} onClick={() => start(resume.id)}>重试</button>}
        </div>}
      </div>;
    })}
    </div>
    {(activeJD || batch?.stopped) && <footer className="ra-foot">
      <small>达标线 {threshold} 分 · 同组保持智联原序</small>
      {notice && !aiService.isReady() && <div role="alert">{notice}</div>}
      {batch && <div role="status">{batch.stopped ? '已中断' : analyzing ? '已处理' : '已完成'}
        {' '}{batch.done.length + batch.failed.length}/{batch.ids.length} · 成功 {batch.done.length} · 失败 {batch.failed.length}
        {batch.stopped && ' · 未执行 ' + (batch.ids.length - batch.started) + ' · 已取消 ' + (batch.started - batch.done.length - batch.failed.length)}
      </div>}
      {selected.length > 0 && <>
        <small>读取详情可能切换智联当前简历</small>
        <div className="ra-actions">
          <button disabled={busy} onClick={() => { choose([]); notify(''); }}>取消选择</button>
          <button className="ra-primary" disabled={busy} onClick={() => start()}>AI 分析已选 {selected.length} 人</button>
        </div>
      </>}
    </footer>}
  </div>;
}
