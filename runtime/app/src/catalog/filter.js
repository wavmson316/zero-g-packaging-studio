import {TPLS as studioTemplates} from '../dieline/templates.js';
import { ASSORTMENT, assortmentOf } from './assortment.js';
export function filterBoxCatalog(catalog, { tab='all', category='all', family='all', availability='all', query='' } = {}) {
  const q=query.trim().toLocaleLowerCase();
  const matches=catalog.filter(e=>{
    const group=assortmentOf(e.tplId);
    const variant=group?.variants.find(v=>v.tpl===e.tplId);
    return (tab==='catalog' || (tab==='simple' && !!group) || (tab==='archive' && !group) || (tab==='custom' && e.catalogCollection==='customer-custom'))
      && (tab==='custom' || e.catalogCollection!=='customer-custom')
      && (category==='all' || e.productClass===category) && (family==='all' || e.familyId===family)
      && (availability==='all' || e.availability===availability)
      && [e.name,e.tplId,studioTemplates.find(row=>row.id===e.tplId)?.code,...e.aliases,e.standard?.code,...e.useCases,group?.name,variant?.name,
        ...group?.uses||[],...group?.styles.map(p=>p.name)||[]].join(' ').toLocaleLowerCase().includes(q);
  });
  const exact=matches.find(e=>e.tplId===q);
  if (exact && (tab==='simple' || tab==='catalog')) {
    const group=assortmentOf(exact.tplId);
    if (!group) return [exact];
    return [{...exact,name:group.name,group,
      variants:group.variants.filter(v=>matches.some(e=>e.tplId===v.tpl))}];
  }
  if (tab!=='simple' && tab!=='catalog') return matches;

  // The combined library keeps the four curated families together so their
  // variants can be chosen in one compact row, then appends the archived
  // structures as individual cards. This avoids duplicate cards for STE/RTE
  // while keeping every professional catalog entry searchable.
  const grouped=ASSORTMENT.flatMap(group=>{
    const variants=group.variants.filter(v=>matches.some(e=>e.tplId===v.tpl));
    return variants.length?[{...matches.find(e=>e.tplId===variants[0].tpl),name:group.name,group,variants}]:[];
  });
  const groupedIds=new Set(ASSORTMENT.flatMap(group=>group.variants.map(v=>v.tpl)));
  return [...grouped,...matches.filter(e=>!groupedIds.has(e.tplId))];
}
