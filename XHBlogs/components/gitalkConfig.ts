import { siteConfig } from '../siteConfig';

type GitalkSettings = {
  clientID?: string;
  clientSecret?: string;
  repo?: string;
  owner?: string;
  admin?: string[];
  proxy?: string;
};

const configured = siteConfig.gitalkConfig as GitalkSettings;

export const gitalkSettings = {
  clientID: configured.clientID?.trim() || '',
  clientSecret: configured.clientSecret?.trim() || '',
  repo: configured.repo?.trim() || '',
  owner: configured.owner?.trim() || '',
  admin: (configured.admin || []).map(item => item.trim()).filter(Boolean),
  proxy: configured.proxy?.trim() || '/api/github',
};

export const gitalkConfigError = [
  gitalkSettings.clientID,
  gitalkSettings.clientSecret,
  gitalkSettings.repo,
  gitalkSettings.owner,
  gitalkSettings.admin.length > 0 ? 'admin' : '',
].every(Boolean)
  ? ''
  : '评论系统尚未配置完整，请在后台设置中补全 GitHub OAuth 和评论仓库信息。';
