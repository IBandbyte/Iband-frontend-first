import React,{useEffect,useRef,useState} from 'react';
import {verifySavedFilmDiscovery} from './StudioSavedFilmDiscovery.mjs';

// Server projections are display-only until a durable editable admission succeeds.
export default function CanonicalCreatorWorkspace({services}){
 const [view,setView]=useState(null),[target,setTarget]=useState(''),[draft,setDraft]=useState(''),[busy,setBusy]=useState(true),[notice,setNotice]=useState('Recovering server authority');
 const lifetime=useRef(0),running=useRef(false);
 const [saved,setSaved]=useState(null),[savedNotice,setSavedNotice]=useState('Finding saved movies');
 const [creatorSessionId]=useState(()=>globalThis.crypto.randomUUID());
 const uuid=()=>globalThis.crypto.randomUUID();
 const context=()=>services.recoveryServices();
 const show=result=>{if(result?.ok!==true)throw Error(result?.reason||'server-authority-denied');setView(result.view||null);if(result.view?.projectId)setTarget(result.view.projectId);setNotice('Server authority verified');};
 async function refreshSaved(epoch){
  try{const result=verifySavedFilmDiscovery(await services.studioServices.request('/studio/owned-films',{}));if(epoch!==lifetime.current)return;setSaved(result);setSavedNotice(result.films.length?'':'No saved movies yet.');}
  catch{if(epoch===lifetime.current){setSaved(null);setSavedNotice('Saved movies unavailable.');}}
 }
 useEffect(()=>{
  const epoch=++lifetime.current;
  setView(null);setDraft('');setSaved(null);setTarget('');setBusy(true);running.current=true;
  (async()=>{
   try{
    const journal=await services.recoverDurableRegistration({});
    if(epoch!==lifetime.current)return;
    if(!journal.ok)throw Error('registration-recovery-denied');
    if(journal.view){show(journal);return}
    const {selectionVaultId}=context();
    const selected=await services.studioServices.request('/studio/selection-read',{projectId:selectionVaultId});
    if(epoch!==lifetime.current)return;
    if(!selected?.ok)throw Error('selection-unverified');
    if(selected.activeProjectId){const result=await services.resumeNativeConversation({projectId:selected.activeProjectId});if(epoch===lifetime.current)show(result);}
    else setNotice('Create a film to begin.');
   }catch{if(epoch===lifetime.current)setNotice('Recovery unavailable. No local editing authority granted.')}
   finally{if(epoch===lifetime.current){await refreshSaved(epoch);if(epoch===lifetime.current){running.current=false;setBusy(false)}}}
  })();
  return ()=>{lifetime.current++;running.current=false};
 },[services]);
 async function run(action,{clear=false,refresh=false}={}){
  if(running.current)return;
  running.current=true;setBusy(true);const epoch=lifetime.current;
  try{const result=await action();if(epoch!==lifetime.current)return;show(result);if(clear)setDraft('');}
  catch{if(epoch===lifetime.current){setView(null);setNotice('Server outcome unverified. Recover the film before editing again.')}}
  finally{if(epoch===lifetime.current){if(refresh)await refreshSaved(epoch);if(epoch===lifetime.current){running.current=false;setBusy(false)}}}
 }
 function create(){setView(null);setDraft('');void run(()=>services.recoverDurableRegistration({projectId:'movie-project-'+uuid()}),{refresh:true});}
 function recover(projectId=target.trim()){if(!projectId)return;
  setView(null);setDraft('');
  void run(async()=>{
   const {token,selectionVaultId}=context();
   const selection=await services.studioServices.request('/studio/selection-read',{projectId:selectionVaultId});
   if(!selection?.ok)return {ok:false};
   if(selection.activeProjectId!==projectId){
    const changed=await services.studioServices.request('/studio/selection-change',{projectId:selectionVaultId,expectedRevision:selection.revision,operationId:uuid(),nextActiveProjectId:projectId});
    if(!changed?.ok)return {ok:false};
   }
   return services.resumeNativeConversation({projectId});
  },{refresh:true});
 }
 function edit(){void run(()=>services.applicationSecondFilm.requestEditing({...context(),operationId:uuid()}));}
 function send(event){event.preventDefault();if(!view?.writable||!draft.trim())return;const creatorMessage={id:uuid(),role:'creator',text:draft.trim()};void run(()=>services.submitNativeConversation({creatorMessage},{canonical:true}),{clear:true});}
 return <section aria-label="Canonical Movie Mentor workspace" style={{maxWidth:760,margin:'auto',padding:24}}>
  <h1>Movie Mentor Studio</h1>
  <output aria-label="Creator browser session identity">{creatorSessionId}</output>
  <p role="status">{notice}</p>
  <button type="button" onClick={create} disabled={busy}>Create film</button>
  <section aria-label="Saved movies"><h2>Your saved movies</h2><p>{savedNotice}</p>
   <button type="button" disabled={busy} onClick={()=>{const epoch=lifetime.current;void refreshSaved(epoch);}}>Find my saved movies</button>
   <label>Choose saved movie <select aria-label="Your saved movie projects" disabled={busy||!saved?.films.length} value={saved?.films.some(f=>f.projectId===target)?target:''} onChange={e=>{if(e.target.value)setTarget(e.target.value);}}><option value="">Choose a movie</option>{saved?.films.map((film,i)=><option key={film.projectId} value={film.projectId}>Movie {i+1} · {film.projectId.slice(-8)}</option>)}</select></label>
   <button type="button" disabled={busy||!saved?.films.some(f=>f.projectId===target)} onClick={()=>recover(target)}>Open saved movie</button>
  </section>
  <label>Film identity <input value={target} onChange={e=>setTarget(e.target.value)} disabled={busy}/></label>
  <button type="button" onClick={()=>recover()} disabled={busy||!target.trim()}>Recover film</button>
  {view&&<div><h2>Selected film</h2><output aria-label="Selected film identity">{view.projectId}</output><p>{view.writable?'Server editable':'Read only'}</p>
   <div aria-label="Canonical conversation">{(view.conversationMessages||[]).map(m=><p key={m.id}><strong>{m.role}: </strong>{m.text}</p>)}</div>
   {view.sessionHandoff&&<section aria-label="Verified session handoff"><h3>Continue your film</h3><p aria-label="Last creator message">{view.sessionHandoff.value.lastCreatorMessage}</p><p aria-label="Last mentor response">{view.sessionHandoff.value.lastMentorResponse}</p></section>}
   <button type="button" disabled={busy||view.writable} onClick={edit}>Request editing</button>
   <form onSubmit={send}><label>Creator message<textarea value={draft} onChange={e=>setDraft(e.target.value)} disabled={busy||!view.writable}/></label><button disabled={busy||!view.writable||!draft.trim()}>Send to Movie Mentor</button></form>
  </div>}
 </section>;
}
