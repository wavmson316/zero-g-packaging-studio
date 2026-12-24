import React, {useState} from 'react';
import {IconHelp, IconLayoutGrid, IconUsers, IconArrowUpRight} from '@tabler/icons-react';
import {Dialog} from './Dialog.jsx';
import {t, useLanguage} from './language.js';
import {product, chooseLanguage} from '../config/product.js';
import {assertProject} from '../projects/validate.js';
import {LiveRecovery} from './LiveRecovery.jsx';
import {followHistory} from '../live/navigation.js';

export const edition = {
  readExample, BriefIntro, LanguageSwitch, Examples:Samples,
  ...(product.live && {navigation:followHistory, Recovery:LiveRecovery})
};
const featured = [
  ['umbra','日蚀','直插盒 · 整面烫金与凹凸','Umbra','Carton · Full gold sides and relief'],
  ['flux','引力','抽屉盒 · 烫银与压纹','Flux','Drawer · Silver foil and relief'],
  ['nova','棱光','天地盖 · 镭射与烫银','Nova','Lid and base · Holographic foil and silver']
];
const classics = [
  ['tea','春涧茶盒','直插盒 · 烫金击凸','Spring tea','Straight tuck · Raised gold foil'],
  ['mist','雾庭香氛','抽屉盒 · 局部光油与内盒图案','Mist Garden','Drawer · Spot gloss and a printed tray'],
  ['cocoa','折线可可','开口套筒 · 跨面色带','Fold cocoa','Open sleeve · Wraparound band']
];

export async function readExample(id) {
  if (![...featured,...classics].some(([key])=>key===id)) throw Error(t('没有这个案例。请从首页的“案例”中重新选择。','Example unavailable. Choose another from Examples on the home page.'));
  const response = await fetch(import.meta.env.BASE_URL+'examples/'+id+'.boxproj', {redirect:'error'});
  if (!response.ok) throw Error(t('无法读取案例，请检查安装目录，或在联网后重试。','Cannot open the example. Check the installation or reconnect and retry.'));
  const doc = assertProject(await response.json());
  if (product.live) {
    const now = new Date().toISOString();
    doc.meta = {...doc.meta, id:crypto.randomUUID(), name:doc.meta.name+t('（副本）',' (copy)'), createdAt:now, updatedAt:now};
  }
  return doc;
}

function LanguageSwitch({compact=false}) {
  const selected = useLanguage();
  if (compact) return <button className="button language-toggle"
    title={t('Switch to English','切换至中文')} aria-label={t('Switch to English','切换至中文')}
    onClick={()=>chooseLanguage(selected==='zh'?'en':'zh')}>{t('EN','中文')}</button>;
  return <div className="language-choice" role="group" aria-label="中文 / English">
    <button lang="zh-CN" aria-pressed={selected==='zh'} onClick={()=>chooseLanguage('zh')}>中文</button>
    <button lang="en" aria-label="English" aria-pressed={selected==='en'} onClick={()=>chooseLanguage('en')}>EN</button>
  </div>;
}

function Samples({onExample}) {
  const [busy,setBusy] = useState('');
  const [classic,setClassic] = useState(false);
  const samples = classic ? classics : featured;
  async function start(id) {
    if (busy) return;
    setBusy(id);
    try { await onExample(id); }
    finally { setBusy(''); }
  }
  return <section className="sample-shelf" aria-label={t('可编辑案例','Editable examples')}>
    <p><b>{t('可编辑案例','Try an example')}</b>　{product.live
      ? t('修改或保存时会在浏览器中建立副本。','Edit or save to make a copy in this browser.')
      : window.zgAccount ? t('打开时会在个人项目库创建可编辑副本。','Open to create an editable copy in your library.') : t('打开时会在本机创建可编辑的副本。','Opening an example makes a local copy.')}　<button className="install-link" disabled={!!busy} onClick={()=>setClassic(!classic)}>
        {classic ? t('查看黑卡系列','Show black stock') : t('查看春涧等经典案例','Show classic examples')}
      </button></p>
    <div className="sample-choices">
      {samples.map(([key,name,detail,title,subtitle],index)=><button key={key} className="sample-choice" disabled={!!busy}
        aria-label={t('试用'+name,'Try '+title)} onClick={()=>start(key)}>
        <img src={import.meta.env.BASE_URL+'showcase/'+key+'.webp'} width="480" height={index===0?600:320} alt=""/>
        <strong>{busy===key?t('正在打开…','Opening…'):t(name,title)}<IconArrowUpRight size={15}/></strong>
        <span>{t(detail,subtitle)}</span>
      </button>)}
    </div>
  </section>;
}

export function HomeLinks({onExample}) {
  const [open,setOpen] = useState(false);
  return <>
    <button className="button" aria-label={t('案例展厅','Examples')} onClick={()=>setOpen(true)}>
      <IconLayoutGrid size={16}/>{t('案例','Examples')}
    </button>
    {open && <Dialog wide title={t('案例展厅','Examples')} onClose={()=>setOpen(false)}>
      <Samples onExample={id=>{setOpen(false);return onExample(id);}}/>
    </Dialog>}
  </>;
}

function BriefIntro(){return <p>{t("按 Ctrl + J 打开 AI 设计，也可以复制需求给已连接的助手。","Press Ctrl + J for AI design or copy the brief to your connected agent.")}</p>}
export function HomeTools(){
 const [open,setOpen]=useState(false)
 return <><LanguageSwitch/><button className="button" onClick={()=>setOpen(true)}>{t('使用指南','User guide')}</button>
 {open&&<Dialog title={t('使用指南','User guide')} onClose={()=>setOpen(false)}>
 <div className="muted">{t("零重力包装设计实验室　·　V6.1.0","ZeroG Packaging Studio · V6.1.0")}</div>
 {[["项目管理", "Projects", "在项目库新建项目，或用「打开本地工程」导入 .boxproj 副本。", "Create a project or open a local .boxproj as a copy."], ["AI 设计　 Ctrl + J", "AI design　 Ctrl + J", "分别上传产品照片与风格参考。确认盒型、尺寸和需求书后，查看三案与九稿评选。", "Add product photos and style references separately. Confirm the box, size and brief to review three designs from nine layouts."], ["偏好设置　 Ctrl + ,", "Settings　 Ctrl + ,", "在「模型与中转站」获取模型、测试识图。在「Blender」选择渲染程序。", "Fetch models and test image recognition in model settings. Select the renderer under Blender."], ["保存与交付", "Save and deliver", "保存后可在项目库继续编辑。交付前请核对刀线、出血、字体和工艺分版。", "Reopen saved work in Projects. Check cuts, bleed, fonts and finish plates before handoff."]].map(([h,k,d,v])=><section key={k} style={{padding:"14px 0",borderTop:"1px solid #8884"}}><strong>{t(h,k)}</strong><p>{t(d,v)}</p></section>)}</Dialog>}</>
}
