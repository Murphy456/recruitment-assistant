# 招聘助手

面向 HR / 猎头的 Chrome 扩展：在招聘平台中提取简历、匹配职位画像（JD），并发送个性化招呼。

## 当前支持

- 平台：智联招聘的搜索列表页、简历详情页和潜在人才页（/app/search、/app/potential）。
- AI：默认使用 DeepSeek 官方 API，默认模型 deepseek-flash。保留千问、OpenAI、智谱和 Moonshot 的已有配置入口。
- JD：创建、编辑、删除职位画像和消息模板。
- 匹配：本地粗筛、完整简历 AI 分析、详情结果同步、错误提示与重试。
- 发送：定位目标候选人、后台统一计数、24 小时限额、发送间隔和重复发送检查。
- 隐私：默认在 AI 请求前脱敏手机号、邮箱及身份证号，包括简历正文中的信息。

BOSS 直聘、猎聘适配尚未实现。example/get_jobs-main 是独立参考项目，不参与本扩展构建。

## 开发与安装

使用 Node.js 20.19+ 或受依赖支持的更新版本。

~~~bash
npm ci
npm run type-check
npm run lint
npm test
npm run build
~~~

在 Chrome 扩展管理页开启开发者模式，加载项目 dist 目录。修改代码时可以运行 npm run dev 监听构建；这不是独立网站。

## 配置 DeepSeek

1. 在设置中选择 DeepSeek，填写自己的 API Key。
2. 默认模型是 deepseek-flash；模型字段可按自己的账户能力修改。
3. 添加职位画像和招呼模板，打开智联招聘的目标页面并刷新。
4. 选择职位画像，执行分析，检查结果后发送招呼。

官方接口说明：https://api-docs.deepseek.com/

升级会保留原有供应商配置；如果以前用的是千问等供应商，请手动切换到 DeepSeek 并填写对应 Key。本轮未增加任意自定义域名的访问授权流程。

## 数据与限制

API Key 保存在本地 Chrome Storage。主动分析时，脱敏后的简历文本会发送给所选 AI 服务提供商；简历、JD 和匹配结果使用本地 IndexedDB 保存。

招呼发送不自动重试。页面未确认成功时会提示检查聊天记录，以免重复发送。实际招聘网站的 DOM 选择器仍需在登录后的页面核实；当前测试基于仓库已有选择器的 DOM 样本，不代表已经通过真实站点验收。

## 目录

| 目录 | 职责 |
|---|---|
| src/content | 页面检测、DOM 提取、侧边栏挂载、平台适配 |
| src/sidebar | 候选人、JD 和配置界面 |
| src/background | AI 网络请求、消息转发、发送限额、日志 |
| src/services | 匹配、AI Provider、持久化 |
| src/stores | Zustand 状态管理 |
| tests | 单元测试与操作流程回归测试 |
| docs | 产品需求及技术设计 |

依赖、构建产物、日志和本地环境文件不纳入版本管理。

## License

MIT
