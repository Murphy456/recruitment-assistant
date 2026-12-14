/**
 * 平台适配器类型定义
 */

import { ResumeData } from './resume';

export interface PlatformAdapter {
  name: string;

  isTargetPage(url: string): boolean;

  extractListItems(): Array<{
    element: HTMLElement;
    basicInfo: ResumeData;
  }>;

  extractResumeDetail(): ResumeData;

  loadResumeDetail?(resume: ResumeData): Promise<ResumeData>;

  sendMessage(message: string, resumeId?: string): Promise<boolean>;

  checkLoginStatus(): boolean;
}

export interface PlatformConfig {
  name: string;
  selectors: {
    listPage: ListPageSelectors;
    detailPage: DetailPageSelectors;
    message: MessageSelectors;
  };
  apiEndpoints?: Record<string, string>;
}

export interface ListPageSelectors {
  container: string;
  item: string;
  name: string;
  position: string;
  experience: string;
  education: string;
}

export interface DetailPageSelectors {
  container: string;
  basicInfo: string;
  workHistory: string;
  skills: string;
  selfEvaluation: string;
}

export interface MessageSelectors {
  button: string;
  input: string;
  send: string;
}

export type PlatformType = 'zhilian' | 'boss';
