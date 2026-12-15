/**
 * 智联招聘平台适配器
 */

import { PlatformAdapter, PlatformConfig } from '../../types/platform';
import { ResumeData, WorkExperience } from '../../types/resume';
import { waitForValue, safeExtractText } from '../utils/dom';

const ZHILIAN_CONFIG: PlatformConfig = {
  name: 'zhilian',
  selectors: {
    listPage: {
      container: '.resume-list',
      item: '.resume-item',
      name: '.name',
      position: '.position',
      experience: '.experience',
      education: '.education',
    },
    detailPage: {
      container: '.resume-detail',
      basicInfo: '.basic-info',
      workHistory: '.work-history',
      skills: '.skills',
      selfEvaluation: '.self-evaluation',
    },
    message: {
      button: '.chat-btn',
      input: '.chat-input',
      send: '.send-btn',
    },
  },
};

export class ZhilianAdapter implements PlatformAdapter {
  name = 'zhilian';
  private config = ZHILIAN_CONFIG;
  private items = new Map<string, { element: HTMLElement; resume: ResumeData }>();
  private duplicates = new Set<string>();
  private detail: Element | null = null;
  private activeResumeId?: string;

  isTargetPage(url: string): boolean {
    // 支持的页面路径
    const supportedPaths = [
      '/app/search',      // 搜索列表页
      '/app/potential',   // 潜在人才页
    ];

    try {
      const urlObj = new URL(url);
      // 检查是否是智联招聘域名
      if (!(urlObj.hostname === 'zhaopin.com' || urlObj.hostname.endsWith('.zhaopin.com'))) {
        return false;
      }
      // 检查是否是支持的页面路径
      // 搜索列表页和简历详情页（简历详情页路径也是 /app/search 但带有 resumeNumber 参数）
      return supportedPaths.some(path => urlObj.pathname.startsWith(path));
    } catch {
      return false;
    }
  }

  extractListItems(): Array<{
    element: HTMLElement;
    basicInfo: ResumeData;
  }> {
    const items: Array<{
      element: HTMLElement;
      basicInfo: ResumeData;
    }> = [];

    const itemElements = document.querySelectorAll(this.config.selectors.listPage.item);

    this.items.clear();
    this.duplicates.clear();
    itemElements.forEach((el) => {
      const name = safeExtractText(el.querySelector(this.config.selectors.listPage.name));
      const position = safeExtractText(el.querySelector(this.config.selectors.listPage.position));
      const experience = safeExtractText(el.querySelector(this.config.selectors.listPage.experience));
      const education = safeExtractText(el.querySelector(this.config.selectors.listPage.education));

      const item: { element: HTMLElement; basicInfo: ResumeData } = {
        element: el as HTMLElement,
        basicInfo: {
          id: this.getResumeId(el),
          source: 'zhilian',
          sourceUrl: window.location.href,
          basic: {
            name,
            age: 0,
            gender: '',
            education,
            major: '',
            school: '',
            experienceKnown: /^\d+\s*年/.test(experience),
            experience: this.parseExperience(experience),
            location: '',
          },
          intention: {
            position,
            salary: '',
            industry: '',
          },
          workHistory: [],
          skills: [],
          selfEvaluation: '',
          extractedAt: new Date(),
        },
      };
      items.push(item);
      if (this.items.has(item.basicInfo.id)) this.duplicates.add(item.basicInfo.id);
      this.items.set(item.basicInfo.id, { element: item.element, resume: item.basicInfo });
    });

    return items;
  }

  extractResumeDetail(): ResumeData {
    const container = this.detail?.isConnected ? this.detail : document.querySelector(this.config.selectors.detailPage.container);

    if (!container) {
      throw new Error('未找到简历详情容器');
    }

    // 提取基本信息
    const basicInfoEl = container.querySelector(this.config.selectors.detailPage.basicInfo);
    const basic = this.extractBasicInfo(basicInfoEl);

    // 提取工作经历
    const workHistoryEl = container.querySelector(this.config.selectors.detailPage.workHistory);
    const workHistory = this.extractWorkHistory(workHistoryEl);

    // 提取技能
    const skillsEl = container.querySelector(this.config.selectors.detailPage.skills);
    const skills = this.extractSkills(skillsEl);

    // 提取自我评价
    const evaluationEl = container.querySelector(this.config.selectors.detailPage.selfEvaluation);
    const selfEvaluation = safeExtractText(evaluationEl);

    return {
      id: this.getResumeId(container, true).startsWith('zhilian-local-') && this.detail === container
        ? this.activeResumeId || this.getResumeId(container, true) : this.getResumeId(container, true),
      source: 'zhilian',
      sourceUrl: window.location.href,
      basic,
      intention: {
        position: '',
        salary: '',
        industry: '',
      },
      workHistory,
      skills,
      selfEvaluation,
      extractedAt: new Date(),
    };
  }

  private getResumeId(element: Element, includePage = false): string {
    const link = element.querySelector<HTMLAnchorElement>('a[href*="resumeNumber="]');
    const linked = link ? new URL(link.href, window.location.href).searchParams.get('resumeNumber') : null;
    const raw = element.getAttribute('data-resume-id') || element.getAttribute('data-resume-number') || linked ||
      (includePage ? new URL(window.location.href).searchParams.get('resumeNumber') : null);
    if (raw) return 'zhilian-' + raw;
    let hash = 2166136261;
    const text = ['.name', '.position', '.experience', '.education'].map(selector => safeExtractText(element.querySelector(selector))).join('|');
    for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return 'zhilian-local-' + (hash >>> 0).toString(36);
  }

  async loadResumeDetail(resume: ResumeData): Promise<ResumeData> {
    if (this.duplicates.has(resume.id)) throw new Error('编号重复，请核对目标简历');
    const matches = (container: Element) => {
      if (container.hasAttribute('hidden') || container.getAttribute('aria-hidden') === 'true') return false;
      const hasIdentity = container.hasAttribute('data-resume-id') || container.hasAttribute('data-resume-number');

      const name = safeExtractText(container.querySelector('.basic-info .name'));
      if (hasIdentity || container.querySelector('a[href*="resumeNumber="]')) {
        return this.getResumeId(container, true) === resume.id && (!name || !resume.basic.name || name === resume.basic.name);
      }
      const sameName = [...this.items.values()].filter(item => item.resume.basic.name === resume.basic.name);
      const single = !this.items.size && this.getResumeId(container,true) === resume.id;
      return !!name && name === resume.basic.name && (sameName.length === 1 || single);
    };
    const find = () => {
      const targets = [...document.querySelectorAll(this.config.selectors.detailPage.container)].filter(matches);
      return targets.length === 1 ? targets[0] : undefined;
    };
    if (!find()) {
      const item = this.items.get(resume.id);
      if (!item?.element.isConnected || this.getResumeId(item.element) !== resume.id) throw new Error('未找到该候选人的简历，请刷新列表后重试');
      (item.element.querySelector<HTMLElement>('.name') || item.element).click();
    }
    const container = await waitForValue(find, 5000);
    if (!container || !container.isConnected || find() !== container) throw new Error('无法确认该候选人的简历详情，请在平台打开对应简历后重试');
    this.detail = container;
    this.activeResumeId = resume.id;
    const detail = this.extractResumeDetail();
    if (detail.id !== resume.id || this.duplicates.has(resume.id)) throw new Error('请核对目标简历后重试');
    return {
      ...detail,
      basic: { ...resume.basic, ...Object.fromEntries(Object.entries(detail.basic).filter(([, value]) => value !== '' && value !== 0)),
        experienceKnown: detail.basic.experienceKnown || resume.basic.experienceKnown,
        experience: detail.basic.experienceKnown ? detail.basic.experience : resume.basic.experience },
      intention: { ...resume.intention, ...Object.fromEntries(Object.entries(detail.intention).filter(([, value]) => value !== '')) },
    };
  }

  async sendMessage(message: string, resumeId?: string): Promise<boolean> {
    if (!resumeId) throw new Error('缺少候选人信息');
    const resume = this.items.get(resumeId)?.resume || this.extractResumeDetail();
    if (resume.id !== resumeId) throw new Error('当前简历与所选候选人不一致');
    await this.loadResumeDetail(resume);
    const button = this.detail?.querySelector<HTMLElement>(this.config.selectors.message.button) ||
      this.items.get(resumeId)?.element.querySelector<HTMLElement>(this.config.selectors.message.button);
    if (!button) throw new Error('未找到该候选人的聊天按钮');
    button.click();
    const input = await waitForValue(() =>
      this.detail?.querySelector<HTMLTextAreaElement>(this.config.selectors.message.input) ||
      document.querySelector<HTMLTextAreaElement>(this.config.selectors.message.input), 3000);
    if (!input) throw new Error('未找到聊天输入框');
    const setter = Object.getOwnPropertyDescriptor(input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(input, message); else input.value = message;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const send = await waitForValue(() =>
      this.detail?.querySelector<HTMLButtonElement>(this.config.selectors.message.send) ||
      document.querySelector<HTMLButtonElement>(this.config.selectors.message.send), 2000);
    if (!send || send.disabled) throw new Error('发送按钮不可用');
    send.click();
    const confirmed = await waitForValue(() => input.isConnected && input.value === '' ? true : undefined, 3000);
    if (!confirmed) throw new Error('页面未确认发送成功，请检查聊天记录后再操作');
    return true;
  }

  checkLoginStatus(): boolean {
    // 检查是否有登录标识
    const loginIndicator = document.querySelector('.user-info, .logged-in');
    return !!loginIndicator;
  }

  private extractBasicInfo(element: Element | null): ResumeData['basic'] {
    if (!element) {
      return {
        name: '',
        age: 0,
        gender: '',
        education: '',
        major: '',
        school: '',
        experienceKnown: false, experience: 0,
        location: '',
      };
    }

    // 根据智联实际DOM结构提取
    const text = element.textContent || '';
    const lines = text.split('\n').map((s) => s.trim()).filter(Boolean);

    return {
      name: safeExtractText(element.querySelector('.name')) || lines[0] || '',
      age: this.parseAge(text),
      gender: this.parseGender(text),
      education: this.parseEducation(text),
      major: this.parseMajor(text),
      school: this.parseSchool(text),
      experienceKnown: /\d+\s*年/.test(text),
      experience: this.parseExperience(text),
      location: this.parseLocation(text),
    };
  }

  private extractWorkHistory(element: Element | null): WorkExperience[] {
    if (!element) return [];

    const items = element.querySelectorAll('.work-item');
    const history: WorkExperience[] = [];

    items.forEach((item) => {
      history.push({
        company: safeExtractText(item.querySelector('.company')),
        position: safeExtractText(item.querySelector('.position')),
        duration: safeExtractText(item.querySelector('.duration')),
        description: safeExtractText(item.querySelector('.description')),
      });
    });

    return history;
  }

  private extractSkills(element: Element | null): string[] {
    if (!element) return [];

    const skillEls = element.querySelectorAll('.skill-item, .skill-tag');
    return Array.from(skillEls).map((el) => safeExtractText(el)).filter(Boolean);
  }

  private parseExperience(text: string): number {
    const match = text.match(/(\d+)\s*年/);
    return match ? parseInt(match[1], 10) : 0;
  }

  private parseAge(text: string): number {
    const match = text.match(/(\d+)\s*岁/);
    return match ? parseInt(match[1], 10) : 0;
  }

  private parseGender(text: string): string {
    if (text.includes('男')) return '男';
    if (text.includes('女')) return '女';
    return '';
  }

  private parseEducation(text: string): string {
    const levels = ['博士', '硕士', '本科', '大专', '高中'];
    for (const level of levels) {
      if (text.includes(level)) return level;
    }
    return '';
  }

  private parseMajor(text: string): string {
    const match = text.match(/专业[：:]\s*(.+?)(?:\s|，|,|$)/);
    return match ? match[1].trim() : '';
  }

  private parseSchool(text: string): string {
    const match = text.match(/学校[：:]\s*(.+?)(?:\s|，|,|$)/);
    return match ? match[1].trim() : '';
  }

  private parseLocation(text: string): string {
    const match = text.match(/(?:现居|居住地)[：:]\s*(.+?)(?:\s|，|,|$)/);
    return match ? match[1].trim() : '';
  }
}
