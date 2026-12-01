import messages from './messages.json';

export const languages=['zh','en','ja'] as const;
export type Language=typeof languages[number];
export function language(path:string):Language {
  const first=path.split('/')[1];
  return first==='en'||first==='ja'?first:'zh';
}
export function localPath(path:string,lang:Language){
  if(!path.startsWith('/')||path.startsWith('//'))return path;
  return (lang==='zh'?'':`/${lang}`)+path.replace(/^\/(en|ja)(?=\/)/,'');
}
export function translate(path:string){
  const lang=language(path);
  return (key:string)=>lang==='zh'?key:(messages as Record<string,string[]>)[key]?.[lang==='en'?0:1]??key;
}
export function locale(path:string){return {en:'en',zh:'zh-CN',ja:'ja'}[language(path)]}
