'use strict';
const STORE='universal-movies-link-hub-v1';
const STYLE_STORE='universal-movies-style-v1';
const WALLPAPER_RESET_REV=7;
const PROFILE_STORE='universal-movies-profile-v1';
let profilePhoto='';
const SAMPLE={name:'Big Buck Bunny (open movie)',url:'https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'};
const $=id=>document.getElementById(id);
let entries=[],editing=null,filter='all',toastTimer,storageAvailable=true,appearance={theme:'aurora',wallpaper:''};
function parseUrl(input){
  try{
    const u=new URL(String(input).trim());
    if(!['http:','https:'].includes(u.protocol)||!u.hostname||u.username||u.password)return null;
    return u.href;
  }catch(_){return null;}
}
function videoType(url){try{return /\.(mp4|m3u8|webm|mov|mkv)$/i.exec(new URL(url).pathname)?.[1]?.toLowerCase()||'';}catch(_){return '';}}
function tidyName(s){return String(s||'').replace(/[|\r\n]/g,' ').replace(/\s+/g,' ').trim().slice(0,120);}
function domainName(host){
  const parts=host.replace(/^www\./i,'').split('.');
  const commonSuffix=parts.length>=3&&['co','com','org','net','ac','gov'].includes(parts.at(-2))&&parts.at(-1).length===2;
  let name=parts.length>1?parts.at(commonSuffix?-3:-2):parts[0];
  if(!name||/^\d+$/.test(name))name=host;
  return name.replace(/[-_]/g,' ').replace(/\b[a-z]/g,x=>x.toUpperCase());
}
function cleanName(name,url){
  const cleaned=tidyName(name);if(cleaned)return cleaned;
  try{
    const u=new URL(url);
    const file=u.pathname.split('/').filter(Boolean).pop();
    if(file&&videoType(url))return tidyName(decodeURIComponent(file).replace(/\.[^.]+$/,'').replace(/[-_]/g,' '))||domainName(u.hostname);
    return domainName(u.hostname);
  }catch(_){return 'Website';}
}
function normalize(name,value,icon){
  const url=parseUrl(value);if(!url)return null;
  const row={name:cleanName(name,url),url};
  const validIcon=parseUrl(icon);if(validIcon?.startsWith('https:'))row.icon=validIcon;
  return row;
}
// Accept plain URLs, hostnames and the same Name | URL format exported to Vega.
function normalizeShortcut(name,input,icon){
  let value=String(input||'').trim(),label='';
  if(!/^https?:\/\//i.test(value)){
    const match=value.match(/^([^|\r\n]+)\|\s*(.+)$/);
    if(match){label=tidyName(match[1]);value=match[2].trim();}
  }
  if(!/^https?:\/\//i.test(value)){
    // Only auto-prefix domain-like inputs; never reinterpret other URL schemes.
    if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]+(?::\d{1,5})?(?:[/?#][^\s]*)?$/i.test(value))return null;
    value='https://'+value;
  }
  if(/\s/.test(value))return null;
  return normalize(tidyName(name)||label,value,icon);
}
function load(){
  try{
    const data=JSON.parse(localStorage.getItem(STORE)||'[]');
    if(Array.isArray(data)){const seen=new Set();entries=data.flatMap(x=>{
      const row=normalize(x?.name,x?.url,x?.icon);
      if(!row||seen.has(row.url))return [];seen.add(row.url);return [row];
    }).slice(0,500);}
  }catch(_){storageAvailable=false;}
  try{const a=JSON.parse(localStorage.getItem(STYLE_STORE)||'{}');if(['aurora','sunset','ocean'].includes(a.theme))appearance.theme=a.theme;if(a.wallpaperRevision===WALLPAPER_RESET_REV){if(typeof a.wallpaper==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a.wallpaper))appearance.wallpaper=a.wallpaper;}else{appearance.wallpaper='';saveAppearance();}}catch(_){}
}
function save(){try{localStorage.setItem(STORE,JSON.stringify(entries));}catch(_){storageAvailable=false;}}
function sync(){save();render();}
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function node(tag,cls,content){const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;}
function linkFormat(){return entries.map(e=>e.name+' | '+e.url).join('\n');}
function button(label,action,cls='secondary'){const b=node('button',cls,label);b.type='button';b.addEventListener('click',action);return b;}
function resetForm(){
  editing=null;$('add-form').reset();$('form-title').textContent='Add shortcut';$('add-button').textContent='Save shortcut';$('cancel-edit').hidden=true;$('form-error').hidden=true;$('bulk-error').hidden=true;$('bulk').value='';$('editor-dialog').querySelectorAll('details').forEach(d=>d.open=false);
}
function openEditor(entry){
  resetForm();
  if(entry){editing=entry.url;$('url').value=entry.url;$('name').value=entry.name;$('icon-url').value=entry.icon||'';$('form-title').textContent='Edit shortcut';$('add-button').textContent='Save changes';$('cancel-edit').hidden=false;if(entry.icon)$('editor-dialog').querySelector('.custom-icon').open=true;}
  $('editor-dialog').showModal();
}
function publicHostname(h){return h.includes('.')&&!h.endsWith('.local')&&!h.endsWith('.internal')&&!h.endsWith('.test')&&!h.endsWith('.localhost')&&!/^[\d.]+$/.test(h)&&!h.includes(':');}
function tileIcon(entry){
  const icon=node('span','entry-icon');const hash=Array.from(entry.name).reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,0);
  icon.style.setProperty('--tile-color',['#4b548c','#397e7d','#966152','#75598f','#557795','#648169','#a26c56'][hash%7]);
  const type=videoType(entry.url);
  const initial=node('span','initial',type?'▶':(Array.from(entry.name)[0]||'W').toUpperCase());icon.append(initial);
  const u=new URL(entry.url);const candidates=[];
  if(entry.icon)candidates.push(entry.icon);
  if(!type&&publicHostname(u.hostname)){
    // Only the public hostname is sent to the favicon cache, never path or query.
    candidates.push('https://www.google.com/s2/favicons?domain='+encodeURIComponent(u.hostname)+'&sz=128');
    if(u.protocol==='https:')candidates.push(u.origin+'/favicon.ico');
  }
  if(candidates.length){
    const img=node('img');img.alt='';img.referrerPolicy='no-referrer';img.loading='lazy';img.decoding='async';
    let i=0;
    const next=()=>{icon.classList.remove('has-icon');if(++i<candidates.length)img.src=candidates[i];else img.remove();};
    img.addEventListener('load',()=>{if(candidates[i].startsWith('https://www.google.com/s2/favicons?')&&img.naturalWidth<=16){next();return;}icon.classList.add('has-icon');});
    img.addEventListener('error',next);
    icon.append(img);img.src=candidates[0];
  }
  return icon;
}
function openActions(entry){
  $('action-title').textContent=entry.name;$('action-url').textContent=entry.url;
  const area=$('menu-actions');area.replaceChildren();
  const open=node('a','primary','Open website or original link');open.href=entry.url;open.target='_blank';open.rel='noopener noreferrer';area.append(open);
  if(videoType(entry.url))area.append(button('Preview video',()=>{$('actions-dialog').close();preview(entry);}));
  area.append(button('Edit shortcut',()=>{$('actions-dialog').close();openEditor(entry);}));
  area.append(button('Remove shortcut',()=>{
    if(!confirm('इस लिंक को हटाएँ?'))return;
    entries=entries.filter(x=>x.url!==entry.url);$('actions-dialog').close();sync();toast('लिंक हटा दिया गया');
  },'secondary delete'));
  $('actions-dialog').showModal();
}
function render(){
  const search=$('search').value.trim().toLowerCase();
  $('count').textContent=entries.length+' link'+(entries.length===1?'':'s');
  $('output').value=linkFormat();$('copy').disabled=!entries.length;$('download').disabled=!entries.length;$('dock-copy').disabled=!entries.length;
  $('list').replaceChildren();
  const visible=entries.filter(e=>{const kind=videoType(e.url)?'video':'site';return (filter==='all'||filter===kind)&&(!search||e.name.toLowerCase().includes(search)||e.url.toLowerCase().includes(search));});
  for(const entry of visible){
    const card=node('article','entry'),type=videoType(entry.url);
    let launch;
    if(type){launch=button('',()=>preview(entry),'shortcut');}
    else{launch=node('a','shortcut');launch.href=entry.url;launch.target='_blank';launch.rel='noopener noreferrer';}
    launch.title=entry.name+' · '+entry.url;launch.setAttribute('aria-label',(type?'Preview ':'Open ')+entry.name);
    launch.append(tileIcon(entry),node('span','entry-name',entry.name));card.append(launch);
    const menu=button('⋯',()=>openActions(entry),'entry-menu');menu.setAttribute('aria-label',entry.name+' options');menu.title='Edit or remove';card.append(menu);$('list').append(card);
  }
  if(!search&&filter==='all'){
    const card=node('article','entry add-tile');
    const add=button('',()=>openEditor(),'shortcut');add.setAttribute('aria-label','Add shortcut');add.append(node('span','entry-icon','+'),node('span','entry-name','Add shortcut'));card.append(add);$('list').append(card);
  }
  if((search||filter!=='all')&&!visible.length)$('list').append(node('p','empty','कोई matching link नहीं मिला।'));
  $('empty').hidden=entries.length!==0||!!search||filter!=='all';
}
function addEntry(row){if(entries.some(e=>e.url===row.url)||entries.length>=500)return false;entries.push(row);return true;}
function preview(entry){
  $('player-title').textContent=entry.name;const video=$('player');video.pause();video.removeAttribute('src');video.load();const type=videoType(entry.url);
  $('player-note').textContent=type==='m3u8'&&!video.canPlayType('application/vnd.apple.mpegurl')?'इस browser में HLS preview supported नहीं हो सकता। इसे Vega में copy करके चलाएँ।':'वीडियो original server से लोड होगा।';
  $('player-open').href=entry.url;$('player-dialog').showModal();
  if(type==='m3u8'&&!video.canPlayType('application/vnd.apple.mpegurl'))return;
  video.src=entry.url;video.load();
}
$('player').addEventListener('error',()=>{$('player-note').textContent='वीडियो preview नहीं चला। URL या remote server उपलब्ध नहीं हो सकता। Vega में भी जाँच सकते हैं।';});
$('close-player').addEventListener('click',()=>$('player-dialog').close());
$('player-dialog').addEventListener('close',()=>{const v=$('player');v.pause();v.removeAttribute('src');v.load();});
$('add-shortcut').addEventListener('click',()=>openEditor());$('dock-add').addEventListener('click',()=>openEditor());
$('close-editor').addEventListener('click',()=>$('editor-dialog').close());$('cancel-edit').addEventListener('click',()=>$('editor-dialog').close());$('close-actions').addEventListener('click',()=>$('actions-dialog').close());
$('add-form').addEventListener('submit',event=>{
  event.preventDefault();const row=normalizeShortcut($('name').value,$('url').value,$('icon-url').value);
  const error=s=>{$('form-error').textContent=s;$('form-error').hidden=false;};
  if(!row)return error('एक सही URL या Name | URL डालो। कई लिंक के लिए Import links इस्तेमाल करो।');
  if($('icon-url').value.trim()&&!row.icon)return error('Custom icon का सही HTTPS URL डालो।');
  if(entries.some(x=>x.url===row.url&&x.url!==editing))return error('यह लिंक पहले से जुड़ा है।');
  if(editing){const i=entries.findIndex(e=>e.url===editing);if(i>=0)entries[i]=row;else if(!addEntry(row))return error('अधिकतम 500 लिंक रख सकते हैं।');}
  else if(!addEntry(row))return error('अधिकतम 500 लिंक रख सकते हैं।');
  $('editor-dialog').close();resetForm();sync();toast(storageAvailable?'Shortcut सेव हो गया':'Shortcut जोड़ा, browser storage उपलब्ध नहीं है');
});
$('import-btn').addEventListener('click',()=>{
  const lines=$('bulk').value.split(/\r?\n|;\s+(?=[^;\n]*(?:\|\s*)?https?:\/\/)/i).filter(x=>x.trim());let added=0,skipped=0;
  for(const line of lines){const row=normalizeShortcut('',line);if(row&&addEntry(row))added++;else skipped++;}
  if(!lines.length){$('bulk-error').textContent='पहले लिंक paste करें।';$('bulk-error').hidden=false;return;}
  $('bulk-error').textContent=skipped?skipped+' लिंक गलत, duplicate या limit के बाहर थे।':'';$('bulk-error').hidden=!skipped;
  if(added)$('bulk').value='';sync();
  if(added&&!skipped){$('editor-dialog').close();resetForm();toast(added+' shortcuts जोड़े गए');}
  else if(added)$('bulk-error').textContent=added+' जोड़े गए · '+$('bulk-error').textContent;
});
$('search').addEventListener('input',render);
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>{const a=x.dataset.filter===filter;x.classList.toggle('active',a);x.setAttribute('aria-pressed',String(a));});render();}));
$('demo').addEventListener('click',()=>{if(addEntry(SAMPLE)){sync();toast('Demo movie जुड़ गई');}});
function setExportVisible(visible){
  $('export-preview').hidden=!visible;
  $('toggle-export').setAttribute('aria-expanded',String(visible));
  $('toggle-export').textContent=visible?'Hide links':'Show links';
  $('export-privacy-text').textContent=visible?'Links visible':'Links hidden';
}
$('toggle-export').addEventListener('click',()=>setExportVisible($('export-preview').hidden));
async function copyAll(){
  const text=linkFormat();if(!text)return;
  try{await navigator.clipboard.writeText(text);toast('सभी लिंक copy हो गए। Vega में paste करो।');}
  catch(_){
    const target=$('export-preview').hidden?document.createElement('textarea'):$('output');
    const temporary=target!==$('output');
    const previous=document.activeElement;
    if(temporary){target.value=text;target.readOnly=true;target.style.cssText='position:fixed;left:-10000px;top:0;opacity:0;width:1px;height:1px;';document.body.append(target);}
    let copied=false;
    try{target.focus({preventScroll:true});target.select();copied=document.execCommand('copy');}catch(_){}
    if(temporary){target.remove();previous?.focus({preventScroll:true});}
    if(copied)toast('सभी लिंक copy हो गए।');
    else toast(temporary?'Show links दबाकर manual Copy करो।':'टेक्स्ट select हो गया है। अब manual Copy दबाएँ।');
  }
}
$('copy').addEventListener('click',copyAll);$('dock-copy').addEventListener('click',copyAll);
$('download').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([linkFormat()],{type:'text/plain;charset=utf-8'}));const a=node('a');a.href=url;a.download='universal-movies-links.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);});
function applyAppearance(){
  document.body.dataset.theme=appearance.theme;
  const img=$('wallpaper-image'),preview=$('wallpaper-preview-image');
  $('wallpaper').classList.toggle('custom',!!appearance.wallpaper);
  img.hidden=!appearance.wallpaper;$('wallpaper-preview').hidden=!appearance.wallpaper;
  if(appearance.wallpaper){img.src=appearance.wallpaper;preview.src=appearance.wallpaper;}
  else{img.removeAttribute('src');preview.removeAttribute('src');}
  document.querySelectorAll('button[data-theme]').forEach(btn=>{const active=btn.dataset.theme===appearance.theme;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));});
}
function saveAppearance(){try{localStorage.setItem(STYLE_STORE,JSON.stringify({...appearance,wallpaperRevision:WALLPAPER_RESET_REV}));return true;}catch(_){return false;}}
function wallStatus(text,kind=''){const el=$('wallpaper-status');el.textContent=text;el.className='muted small-text'+(kind?' '+kind:'');}
function safePhoto(file){
  // Decode the selected photo locally; no external upload or resizing service.
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};
    img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('यह फोटो format browser में नहीं खुल रहा। JPG, PNG या WebP फोटो चुनें।'));};
    img.src=url;
  });
}
async function compactPhoto(file){
  const img=await safePhoto(file);
  if(!img.naturalWidth||!img.naturalHeight)throw new Error('फोटो पढ़ नहीं सके। दूसरी फोटो चुनें।');
  // Limit decoded output and try progressively smaller encodings to fit localStorage.
  const canvas=document.createElement('canvas');
  let result='';
  for(const [maxEdge,quality] of [[1920,.84],[1600,.75],[1280,.70],[960,.68],[720,.6]]){
    const scale=Math.min(1,maxEdge/Math.max(img.naturalWidth,img.naturalHeight));
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('फोटो का preview नहीं बन सका।');
    ctx.fillStyle='#10131f';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
    result=canvas.toDataURL('image/jpeg',quality);
    if(result.length<=550000)break;
  }
  canvas.width=1;canvas.height=1;
  if(!result.startsWith('data:image/jpeg;base64,'))throw new Error('फोटो तैयार नहीं हो सकी। दूसरी फोटो चुनें।');
  return result;
}
let wallpaperRequest=0;
$('appearance-btn').addEventListener('click',()=>{$('appearance-dialog').showModal();wallStatus(appearance.wallpaper?'तुम्हारा wallpaper लगा हुआ है।':'फोटो सिर्फ इस browser में सेव होगी।',appearance.wallpaper?'success':'');});
$('close-appearance').addEventListener('click',()=>$('appearance-dialog').close());
$('done-appearance').addEventListener('click',()=>$('appearance-dialog').close());
document.querySelectorAll('button[data-theme]').forEach(b=>b.addEventListener('click',()=>{appearance.theme=b.dataset.theme;saveAppearance();applyAppearance();}));
$('reset-wallpaper').addEventListener('click',()=>{wallpaperRequest++;appearance={theme:'aurora',wallpaper:''};$('wallpaper-input').value='';saveAppearance();applyAppearance();wallStatus('Default background लगा दिया गया।','success');});
$('wallpaper-input').addEventListener('change',async()=>{
  const file=$('wallpaper-input').files[0];if(!file)return;
  const current=++wallpaperRequest;
  wallStatus('फोटो तैयार हो रही है…');
  if(file.size>50*1024*1024){wallStatus('फोटो 50 MB से बड़ी है। छोटी फोटो चुनें।','error');$('wallpaper-input').value='';return;}
  try{
    const data=await compactPhoto(file);
    if(current!==wallpaperRequest)return;
    appearance.wallpaper=data;
    applyAppearance();
    const saved=saveAppearance();
    wallStatus(saved?'Wallpaper लग गया और सेव हो गया! Done दबाओ।':'Wallpaper लग गया, लेकिन browser storage में जगह नहीं है। Refresh के बाद फिर लगाना पड़ सकता है।',saved?'success':'error');
    if(!$('appearance-dialog').open)toast(saved?'Wallpaper लग गया!':'Wallpaper लग गया, लेकिन सेव नहीं हुआ।');
  }catch(err){
    if(current===wallpaperRequest)wallStatus(err.message||'फोटो नहीं लग सकी। दूसरी फोटो चुनें।','error');
  }finally{
    if(current===wallpaperRequest)$('wallpaper-input').value='';
  }
});
function loadProfile(){
  try{const p=localStorage.getItem(PROFILE_STORE)||'';if(p.startsWith('data:image/jpeg;base64,')&&p.length<600000)profilePhoto=p;}catch(_){}
}
function showProfile(){
  for(const [image,initial] of [['brand-photo','brand-initial'],['profile-preview-image','profile-initial']]){
    const img=$(image);img.hidden=!profilePhoto;$(initial).hidden=!!profilePhoto;
    if(profilePhoto)img.src=profilePhoto;else img.removeAttribute('src');
  }
  $('remove-profile').hidden=!profilePhoto;
}
function profileStatus(message,kind=''){const el=$('profile-status');el.textContent=message;el.className='muted small-text'+(kind?' '+kind:'');}
function saveProfile(){try{if(profilePhoto)localStorage.setItem(PROFILE_STORE,profilePhoto);else localStorage.removeItem(PROFILE_STORE);return true;}catch(_){return false;}}
async function compactProfile(file){
  const img=await safePhoto(file),side=Math.min(img.naturalWidth,img.naturalHeight);
  if(!side)throw new Error('फोटो पढ़ नहीं सके। दूसरी फोटो चुनें।');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=Math.min(384,side);
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('फोटो तैयार नहीं हो सकी।');
  ctx.fillStyle='#10131f';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/jpeg',.86);canvas.width=canvas.height=1;
  if(!data.startsWith('data:image/jpeg;base64,'))throw new Error('फोटो तैयार नहीं हो सकी।');
  return data;
}
let profileRequest=0;
$('profile-btn').addEventListener('click',()=>{$('profile-dialog').showModal();profileStatus(profilePhoto?'तुम्हारी profile photo लगी हुई है।':'फोटो केवल इस browser में सेव होगी।',profilePhoto?'success':'');});
$('close-profile').addEventListener('click',()=>$('profile-dialog').close());
$('done-profile').addEventListener('click',()=>$('profile-dialog').close());
$('remove-profile').addEventListener('click',()=>{profileRequest++;profilePhoto='';saveProfile();showProfile();profileStatus('Default U icon वापस आ गया।','success');});
$('profile-input').addEventListener('change',async()=>{
  const file=$('profile-input').files[0];if(!file)return;
  const current=++profileRequest;
  if(file.size>50*1024*1024){profileStatus('फोटो 50 MB से बड़ी है। छोटी फोटो चुनें।','error');$('profile-input').value='';return;}
  profileStatus('फोटो तैयार हो रही है…');
  try{
    const photo=await compactProfile(file);if(current!==profileRequest)return;
    profilePhoto=photo;showProfile();const saved=saveProfile();
    profileStatus(saved?'Profile photo लग गई और सेव हो गई!':'फोटो लग गई, लेकिन browser storage में सेव नहीं हुई।',saved?'success':'error');
    if(!$('profile-dialog').open)toast(saved?'Profile photo लग गई!':'फोटो लग गई, लेकिन सेव नहीं हुई।');
  }catch(err){if(current===profileRequest)profileStatus(err.message||'फोटो नहीं लग सकी।','error');}
  finally{if(current===profileRequest)$('profile-input').value='';}
});
load();loadProfile();applyAppearance();showProfile();render();
