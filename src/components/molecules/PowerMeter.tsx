import {translate} from "../../i18n";
import {useState,useEffect} from 'react';

type Part={name:string;tdp?:number};
export default function PowerMeter({path}:{path:string}){
  const t=translate(path);
  const [values,setValues]=useState(['120','24','0.56']);
  const [parts,setParts]=useState<Part[]>([]);
  useEffect(()=>{const el=document.querySelector<HTMLElement>('#hx-cmp');const sync=()=>setParts(JSON.parse(el?.dataset.parts||'[]'));sync();document.addEventListener('hx-cmp-change',sync);return ()=>document.removeEventListener('hx-cmp-change',sync)},[]);
  const [w,h,p]=values.map(Number),valid=values.every(s=>s!==''&&Number.isFinite(+s)&&+s>=0)&&h<=24;
  const daily=w*h*p/1000, [a,b]=parts;
  return <section className="power"><h3>{t('电费计算器')}</h3><p>{t('垃圾佬最怕的不是贵，是电费。')}</p><div className="meter">{['整机功耗（W）','每天运行（小时）','电价（元/度）'].map((label,i)=><label key={label}>{t(label)}<input type="number" min="0" max={i===1?24:undefined} step="any" value={values[i]} onChange={e=>setValues(values.map((v,j)=>j===i?e.target.value:v))}/></label>)}<button disabled={!a?.tdp} onClick={()=>setValues([String(a.tdp),values[1],values[2]])}>{t('填入 A 的 TDP')}</button><output aria-live="polite">{valid?`${t("每天")} ¥${daily.toFixed(2)}　${t("每月")} ¥${(daily*30).toFixed(2)}　${t("每年")} ¥${(daily*365).toFixed(2)}`:t('请输入有效数值，每天最多 24 小时。')}</output></div>{valid&&a?.tdp&&b?.tdp?<p>{t("按标称 TDP 估算的每月差额（B − A）")}：¥{((b.tdp-a.tdp)*h*p*.03).toFixed(2)}</p>:null}</section>;
}
