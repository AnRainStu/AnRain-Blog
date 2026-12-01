import type {APIRoute} from 'astro';
import {pages,siteName} from '../site';
import releases from '../../content/releases.json';

import {translate} from '../i18n';
const t=translate('/');

export const GET:APIRoute=({site})=>{
  const link=(path:string,title:string,description:string)=>`- [${title}](${new URL(path,site)}): ${description}`;
  return new Response([
    `# ${siteName}`,
    `> ${t(pages['/'].description)}`,
    'Check the device, base firmware and version requirements on the release page before flashing.',
    '## Site directory',
    Object.entries(pages).map(([path,{title,description}])=>link(path,t(title),t(description))).join('\n'),
    '## ROM releases',
    releases.map(post=>link(`/post/${post.id}/`,t(post.title),`${post.published_at} · ${t(post.summary)}`)).join('\n'),
  ].join('\n\n')+'\n',{headers:{'Content-Type':'text/plain; charset=utf-8'}});
};
