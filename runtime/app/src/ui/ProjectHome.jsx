import { ProjectThumbnail } from './ProjectThumbnail.jsx';
import { ThemeSwitch, StudioTools } from './WorkspaceTools.jsx';
import { FirstBrief } from '../agent/workspace/FirstBrief.jsx';
import { product } from '../config/product.js';
import React, { useEffect, useState } from 'react';
import { IconPlus, IconSearch, IconArrowRight, IconTrash, IconUpload } from '@tabler/icons-react';
import { listProjects, deleteProject, listTrash, restoreProject } from '../projects/projects.js';
import { boxCatalogEntryOf } from '../catalog/boxCatalog.js';
import { BoxTypePreview } from './BoxTypePreview.jsx';
import { BoxTypeChooserDialog } from './BoxTypeChooser.jsx';
import { edition, HomeLinks, HomeTools } from './EditionTools.jsx';
import { Dialog } from './Dialog.jsx';
import { t, templateLabel } from './language.js';

const versionLabel = p => `${p.meta.name} · ${t('修订','rev.')} ${p.revision.slice(0,8)}`;
const updatedAt = p => new Date(p.meta.updatedAt).toLocaleString(t('zh-CN','en-US'));
export function ProjectHome({ onCreate, onOpen, onImport, onExample, onRecover, codexStatus, appliedPlanId }) {
  const [projects, setProjects] = useState([]), [query, setQuery] = useState('');
  const [trash, setTrash] = useState(null);
  const [unfiled, setUnfiled] = useState([]);
  const [unreadable, setUnreadable] = useState([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [creating, setCreating] = useState(false), [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false), [limit, setLimit] = useState(12);
  const request = React.useRef(0);
  async function refresh() {
    const serial = ++request.current;
    try {
      const result = await listProjects();
      if (serial !== request.current) return;
      setProjects(result.projects);
      setUnfiled(result.unfiled || []);
      setUnreadable(result.unreadable || []);
      setError('');
    } catch (e) {
      if (serial === request.current) setError(e.message);
    } finally {
      if (serial === request.current) setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
    // An agent can create a document while its bound tab is still on Home.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [appliedPlanId]);
const [zeroIds,setZeroIds]=useState([]),[zeroOpen,setZeroOpen]=useState(false);
const chosen=zeroIds.map(id=>projects.find(p=>p.meta.id===id)).filter(Boolean)
const toggleZero=id=>setZeroIds(old=>old.includes(id)?old.filter(x=>x!==id):old.length<4?[...old,id]:old)
const [favorite,setFavorite]=useState(null)
const exportNotes=()=>{
 const rows=chosen.map(p=>[p.meta.name,p.revision,p.meta.id===favorite?'★':'',(window.zgPreferences||localStorage).getItem('zero-note-'+p.meta.id+'-'+p.revision)||''].join('  |  '))
 const url=URL.createObjectURL(new Blob([rows.join('\n\n')],{type:'text/plain;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='ZeroG-review.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
const zeroCompare=<><div className="zero-controls"><button className="button" disabled={!chosen.length} onClick={()=>setZeroIds([])}>{t('清空选择','Clear')}</button><button className="button" disabled={chosen.length<2} onClick={()=>setZeroOpen(true)}>{t('并排审稿','Compare')} · {chosen.length}/4</button></div>
{zeroOpen&&<dialog className="zero-gallery" ref={node=>{if(node&&!node.open)node.showModal()}} onClose={()=>setZeroOpen(false)}>
<header><h2>{t('作品对照','Compare artwork')}</h2><button className="button" style={{marginLeft:"auto"}} onClick={exportNotes}>{t("导出批注","Export notes")}</button><button className="button" onClick={()=>setZeroOpen(false)}>{t('返回项目库','Back to projects')}</button></header>
<div className="zero-grid">{chosen.map(p=><section key={p.meta.id}><div className="zero-shot"><ProjectThumbnail project={p} fallback={<BoxTypePreview tpl={p.box.tpl} parameters={p.box} mode="two"/>}/></div><h3>{p.meta.name}</h3><p>{templateLabel(boxCatalogEntryOf(p.box.tpl)?.name)}　{[p.box.L,p.box.W,p.box.H].join(' × ')} mm</p><textarea placeholder={t('审稿备注 · 仅保存在本机浏览器','Local review notes')} aria-label={p.meta.name} defaultValue={(window.zgPreferences||localStorage).getItem('zero-note-'+p.meta.id+'-'+p.revision)||''} onChange={e=>(window.zgPreferences||localStorage).setItem('zero-note-'+p.meta.id+'-'+p.revision,e.target.value)}/><div className="zero-controls"><button className="button" aria-pressed={favorite===p.meta.id} onClick={()=>setFavorite(favorite===p.meta.id?null:p.meta.id)}>{favorite===p.meta.id?'★ ':'☆ '}{t('首选','Pick')}</button><a className="button" target="_blank" rel="noopener" href={'?project='+encodeURIComponent(p.meta.id)+'&view=review'}>{t('三维审稿','3D review')}</a><button className="button primary" onClick={()=>onOpen(p.meta.id)}>{t('打开工程','Open project')} ↗</button></div></section>)}</div></dialog>}</>

  const filtered = projects.filter(p => p.meta.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <main className={'workspace-home'+(projects.length?' has-projects':'')}>
    <header className="home-topbar"><span className="product-mark"><img src={product.logo} alt="零重力"/><span>{t('包装设计实验室','Packaging Lab')}</span></span><div className="home-topbar-actions"><ThemeSwitch/>{codexStatus}<HomeLinks onExample={onExample} /><span className="muted">{product.library} <b>{projects.length}</b></span>{!!projects.length && <button className="button" onClick={onImport}><IconUpload size={16} />{t('导入工程','Import project')}</button>}<HomeTools /></div></header>
    {<section className="home-introduction"><div className="home-title-line"><h1>{t('项目库','Projects')}</h1><span className="mono muted">{product.version}</span></div><p>{t('从一个盒子，开始下一次设计。','Start your next design with a box.')}</p><StudioTools home/><label className="home-search"><IconSearch size={19} /><input type="search" aria-label={t('搜索项目','Search projects')} placeholder={t('搜索项目名称','Search by project name')} value={query} onChange={e => { setQuery(e.target.value); setLimit(12); }} /></label></section>}
    <section className="home-projects"><div className="home-projects-heading"><div className="home-projects-label"><h2>{t('我的项目','My projects')}</h2><button className="button" onClick={async () => { try { setTrash((await listTrash()).projects); } catch(e) { setError(e.message); } }}>{t('回收站','Trash')}</button><span className="mono muted">{filtered.length}</span></div>{projects.length>0&&zeroCompare}{typeof window.openStudioAI==="function" && <button className="button home-ai" onClick={()=>window.openStudioAI("studio")}>{t("AI 三案设计","AI design studio")}</button>}{<button className="button primary" onClick={() => setCreating(true)}><IconPlus size={17} />{t('新建项目','New project')}</button>}</div>
      {edition.Recovery && !!unfiled.length && <edition.Recovery drafts={unfiled} onRecover={onRecover} refresh={refresh}/>}
      {!!unreadable.length && <p role="alert" className="notice error">{t(`${unreadable.length} 个工程文件无法读取，已保留原文件。请检查数据目录或从备份恢复：`,`Unreadable projects (${unreadable.length}). The original files are intact. Check storage or restore a backup. `)}{unreadable.join(t('、',', '))}</p>}
      {error && <div role="alert" className="notice error">{error}<button className="button" onClick={refresh}>{t('重试','Retry')}</button></div>}
      {loading ? <div className="home-empty" role="status">{t('正在读取项目…','Loading projects…')}</div> : !error && !projects.length ? <div className="home-start">
        <div><h1>{t('开始第一份设计','Start your first design')}</h1><p>{t('新建空白工程、上传照片生成三套方案，或导入已有工程','Turn a short brief into an editable box.')}</p></div>
        <div className="zero-initial"><button className="button" onClick={()=>setCreating(true)}>{t('手动选盒型','Choose a box')}</button><button className="button" onClick={onImport}>{t('导入工程','Import project')}</button></div>
        {edition.Examples && <edition.Examples onExample={onExample}/>}
      </div> : !error && !filtered.length ? <div className="home-empty"><h3>{t('没有找到匹配的项目','No matching projects')}</h3><button className="button" onClick={() => setQuery('')}>{t('清除搜索','Clear search')}</button></div> : <div className="home-project-grid">{filtered.slice(0, limit).map(p => <article key={p.meta.id} className="project-card"><button className="zero-pick" aria-pressed={zeroIds.includes(p.meta.id)} disabled={chosen.length>=4&&!zeroIds.includes(p.meta.id)} onClick={()=>toggleZero(p.meta.id)}>{zeroIds.includes(p.meta.id)?"✓ ":"＋ "}{t("对比","Compare")}</button><button className="project-card-open" aria-label={`${t('编辑项目','Edit project')} ${versionLabel(p)}`} onClick={() => onOpen(p.meta.id)}><div className="project-card-drawing"><ProjectThumbnail project={p} fallback={<BoxTypePreview tpl={p.box.tpl} parameters={p.box} mode="two" preview3dUrl={boxCatalogEntryOf(p.box.tpl)?.preview3dUrl} />} /></div><div className="project-card-caption"><strong>{p.meta.name}</strong><b className="home-edit">{t("编辑项目","Edit project")} <IconArrowRight size={16}/></b><span>{templateLabel(boxCatalogEntryOf(p.box.tpl)?.name)} · {p.revision?.slice(0,8)} · {new Date(p.meta.updatedAt).toLocaleDateString(t('zh-CN','en-US'))}</span></div></button><button className="project-card-delete icon-button" aria-label={`${t('删除项目','Move to trash')} ${versionLabel(p)}`} onClick={() => setDeleting(p)}><IconTrash size={16} /></button></article>)}</div>}
      {limit < filtered.length && <button className="button load-more" onClick={() => setLimit(n => n + 12)}>{t('加载更多项目','Show more projects')}</button>}<p className="home-storage-note">{product.storage}</p>
    </section>
    {creating && <BoxTypeChooserDialog onClose={() => !busy && setCreating(false)} onConfirm={async (...args) => { setBusy(true); try { await onCreate(...args); } finally { setBusy(false); } }} creating busy={busy} />}
    {deleting && <Dialog title={t('删除项目','Move to trash?')} onClose={() => !busy && setDeleting(null)} footer={<><button className="button" disabled={busy} onClick={() => setDeleting(null)}>{t('保留项目','Keep project')}</button><button className="button danger" disabled={busy} onClick={async () => { setBusy(true); try { await deleteProject(deleting.meta.id, deleting.revision); setDeleting(null); await refresh(); } catch (e) { setDeleting(null); setError(e.message); } finally { setBusy(false); } }}>{t('确认删除','Move to trash')}</button></>}><p>{t(`删除「${versionLabel(deleting)}」？`,`Move “${versionLabel(deleting)}” to the trash?`)}<br/>{t(`更新于 ${updatedAt(deleting)}。工程移入回收站，图片继续保留。`,`Updated ${updatedAt(deleting)}. The project moves to the trash. Its images are kept.`)}</p></Dialog>}
    {trash && <Dialog title={t('回收站','Trash')} onClose={() => setTrash(null)}>
      <p>{t('按所选版本恢复内容并生成新修订。已有同一工程时不会覆盖，回收副本和图片继续保留。','Restore a version as a new revision. Existing projects are never overwritten. The copy in the trash and its images are kept.')}</p>
      {!trash.length && <p>{t('回收站为空','Trash is empty')}</p>}
      {trash.map(p => {
        const exists=projects.some(item=>item.meta.id===p.meta.id);
        const action=exists?t('已有工程','Already in library'):t('恢复','Restore');
        return <div key={p.trashId} className="trash-project">
          <div><strong>{versionLabel(p)}</strong><span className="muted">{t('更新于','Updated')} {updatedAt(p)}</span></div>
          <button className="button" disabled={exists} aria-label={`${action} ${versionLabel(p)}`}
            onClick={async () => {
              try { await restoreProject(p.trashId); setTrash(null); await refresh(); }
              catch(e) { setError(e.message); setTrash(null); }
            }}>{action}</button>
        </div>;
      })}
    </Dialog>}
  </main>;
}
