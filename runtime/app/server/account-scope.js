(()=>{
 const id=document.querySelector('meta[name="zg-account"]').content
 window.zgAccount=id
 const prefix=id==='admin'?'':'zg.user.'+id+'.'
 window.zgStoragePrefix=prefix
 window.zgPreferences={
  getItem:k=>localStorage.getItem(prefix+k),
  setItem:(k,v)=>localStorage.setItem(prefix+k,v),
  removeItem:k=>localStorage.removeItem(prefix+k)
 }
 const fetchOriginal=window.fetch.bind(window)
 window.fetch=(resource,options={})=>{
  const url=new URL(resource instanceof Request?resource.url:resource,location.href)
  if(url.origin===location.origin&&url.pathname.startsWith('/api/')){
   const headers=new Headers(options.headers||(resource instanceof Request?resource.headers:undefined))
   headers.set('X-ZG-Account',id)
   return fetchOriginal(resource,{...options,headers})
  }
  return fetchOriginal(resource,options)
 }
 const refresh=async()=>{
  try{
   const r=await fetchOriginal('/api/me',{cache:'no-store'})
   if(r.ok&&(await r.json()).id!==id)location.replace('/')
  }catch{}
 }
 setInterval(()=>{if(!document.hidden)refresh()},60000)
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
 window.addEventListener('focus',refresh)
 window.addEventListener('storage',e=>{if(e.key==='zg.login.changed')refresh()})
})()
