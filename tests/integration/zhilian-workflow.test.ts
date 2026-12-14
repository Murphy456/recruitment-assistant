import { afterEach, expect, it, vi } from 'vitest';
import { ZhilianAdapter } from '../../src/content/platforms/zhilian';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('读取所选候选人的详情，并向该候选人发送招呼', async () => {
  document.body.innerHTML = '<div class="resume-item" data-resume-id="one"><span class="name">张三</span></div><div class="resume-item" data-resume-id="two"><span class="name">李四</span></div>';
  const adapter = new ZhilianAdapter();
  const first = adapter.extractListItems();
  expect(adapter.extractListItems()[1].basicInfo.id).toBe(first[1].basicInfo.id);
  const selected = first[1].basicInfo;
  const clicked: string[] = [];
  document.querySelectorAll<HTMLElement>('.resume-item').forEach(item => item.addEventListener('click', () => {
    document.querySelector('.resume-detail')?.remove();
    const detail = document.createElement('div');
    detail.className = 'resume-detail';
    detail.dataset.resumeId = item.dataset.resumeId;
    detail.innerHTML = '<div class="basic-info"><span class="name">' + item.textContent + '</span></div><div class="work-history"><div class="work-item"><span class="company">测试公司</span></div></div><div class="skills"><span class="skill-item">React</span></div><button class="chat-btn">聊天</button><textarea class="chat-input"></textarea><button class="send-btn">发送</button>';
    detail.querySelector('.send-btn')!.addEventListener('click', () => {
      clicked.push(item.dataset.resumeId!);
      (detail.querySelector('.chat-input') as HTMLTextAreaElement).value = '';
    });
    document.body.appendChild(detail);
  }));
  const detail = await adapter.loadResumeDetail(selected);
  expect(detail.id).toBe(selected.id);
  expect(detail.basic.name).toBe('李四');
  expect(detail.skills).toEqual(['React']);
  expect(await adapter.sendMessage('您好李四', selected.id)).toBe(true);
  expect(clicked).toEqual(['two']);
});
