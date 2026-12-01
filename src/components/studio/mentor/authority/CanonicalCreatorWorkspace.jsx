import React,{useEffect,useRef,useState} from 'react';
import {verifySavedFilmDiscovery,normalizeFilmTitle,normalizeFilmBrief} from './StudioSavedFilmDiscovery.mjs';
import PromptBuilder from '../../PromptBuilder.jsx';

// Server projections are display-only until a durable editable admission succeeds.
export default function CanonicalCreatorWorkspace({services}){
 const [view,setView]=useState(null),[target,setTarget]=useState(''),[draft,setDraft]=useState(''),[busy,setBusy]=useState(true),[notice,setNotice]=useState('Recovering server authority');
 const lifetime=useRef(0),running=useRef(false);
 const [saved,setSaved]=useState(null),[savedNotice,setSavedNotice]=useState('Finding saved movies');
 const [titleDraft,setTitleDraft]=useState(''),[titleNotice,setTitleNotice]=useState('');
 const [briefDraft,setBriefDraft]=useState(''),[briefNotice,setBriefNotice]=useState('');
 const discoverySequence=useRef(0);
 const [creatorSessionId]=useState(()=>globalThis.crypto.randomUUID());
 const uuid=()=>globalThis.crypto.randomUUID();
 const context=()=>services.recoveryServices();
 const show=result=>{if(result?.ok!==true)throw Error(result?.reason||'server-authority-denied');setView(result.view||null);if(result.view?.projectId)setTarget(result.view.projectId);setNotice('Server authority verified');};
 async function refreshSaved(epoch){
  const sequence=++discoverySequence.current;
  try{const result=verifySavedFilmDiscovery(await services.studioServices.request('/studio/owned-films',{}));if(epoch!==lifetime.current||sequence!==discoverySequence.current)return null;setSaved(result);setSavedNotice(result.films.length?'':'No saved movies yet.');return result;}
  catch{if(epoch===lifetime.current&&sequence===discoverySequence.current){setSaved(null);setSavedNotice('Saved movies unavailable.');}return null;}
 }
 useEffect(()=>{
  const epoch=++lifetime.current;
  setView(null);setDraft('');setBriefDraft('');setBriefNotice('');setTitleDraft('');setTitleNotice('');setSaved(null);setTarget('');setBusy(true);running.current=true;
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
  try{const result=await action();if(epoch!==lifetime.current)return;show(result);if(clear){setDraft('');setNotice('Conversation saved.');}}
  catch{if(epoch===lifetime.current){setView(null);setNotice('Server outcome unverified. Recover the film before editing again.')}}
  finally{if(epoch===lifetime.current){if(refresh)await refreshSaved(epoch);if(epoch===lifetime.current){running.current=false;setBusy(false)}}}
 }
 function create(){setView(null);setDraft('');void run(()=>services.recoverDurableRegistration({projectId:'movie-project-'+uuid()}),{refresh:true});}
 function recover(projectId=target.trim()){if(!projectId)return;
  setView(null);setDraft('');
  void run(async()=>{
   const {selectionVaultId}=context();
   const selection=await services.studioServices.request('/studio/selection-read',{projectId:selectionVaultId});
   if(!selection?.ok)return {ok:false};
   if(selection.activeProjectId!==projectId){
    const changed=await services.studioServices.request('/studio/selection-change',{projectId:selectionVaultId,expectedRevision:selection.revision,operationId:uuid(),nextActiveProjectId:projectId});
    if(!changed?.ok)return {ok:false};
   }
   return services.resumeNativeConversation({projectId});
  },{refresh:true});
 }
 useEffect(()=>{setTitleDraft(saved?.films.find(f=>f.projectId===view?.projectId)?.title||'');setTitleNotice('');},[view?.projectId,saved?.films.find(f=>f.projectId===view?.projectId)?.title]);
 const savedBrief=saved?.films.find(f=>f.projectId===view?.projectId)?.brief?.prompt;
 useEffect(()=>{setBriefDraft(savedBrief||'');setBriefNotice('');},[view?.projectId,savedBrief]);
 async function saveBrief(){
  if(running.current||!view||view.writable||!saved?.films.some(f=>f.projectId===view.projectId))return;
  let brief;try{brief=normalizeFilmBrief({mode:'ai-movie',prompt:briefDraft})}catch{setBriefNotice('Film brief is invalid.');return;}
  const epoch=lifetime.current,projectId=view.projectId,expectedRevision=saved.revision;
  running.current=true;setBusy(true);setBriefNotice('Saving film brief');
  try{
   const result=await services.studioServices.request('/studio/film-brief',{projectId,brief,expectedRevision});
   if(epoch!==lifetime.current)return;
   if(result?.ok!==true||result.projectId!==projectId||result.revision!==expectedRevision+1||JSON.stringify(normalizeFilmBrief(result.brief))!==JSON.stringify(brief))throw Error('brief-update-unverified');
   const confirmed=await refreshSaved(epoch);
   if(epoch!==lifetime.current)return;
   if(!confirmed||confirmed.revision<result.revision||JSON.stringify(confirmed.films.find(f=>f.projectId===projectId)?.brief)!==JSON.stringify(brief))throw Error('brief-readback-unverified');
   const recovered=await services.resumeNativeConversation({projectId});
   if(epoch!==lifetime.current)return;
   if(recovered?.ok!==true||recovered.view?.projectId!==projectId||recovered.view.writable!==false)throw Error('brief-recovery-unverified');
   show(recovered);setBriefNotice('Film brief saved.');
  }catch{if(epoch===lifetime.current){setView(null);setNotice('Brief outcome unverified. Recover the film before editing again.');await refreshSaved(epoch);}}
  finally{if(epoch===lifetime.current){running.current=false;setBusy(false)}}
 }
 async function rename(event){
  event.preventDefault();
  if(running.current||!view||view.writable||!saved?.films.some(f=>f.projectId===view.projectId))return;
  let title;try{title=normalizeFilmTitle(titleDraft)}catch{setTitleNotice('Enter a valid movie title.');return;}
  const epoch=lifetime.current,projectId=view.projectId,expectedRevision=saved.revision;
  running.current=true;setBusy(true);setTitleNotice('Saving movie title');
  try{
   const result=await services.studioServices.request('/studio/film-title',{projectId,title,expectedRevision});
   if(epoch!==lifetime.current)return;
   if(result?.ok!==true||result.projectId!==projectId||result.title!==title||result.revision!==expectedRevision+1)throw Error('title-update-unverified');
   const confirmed=await refreshSaved(epoch);
   if(epoch!==lifetime.current)return;
   if(!confirmed||confirmed.revision<result.revision||confirmed.films.find(f=>f.projectId===projectId)?.title!==title)throw Error('title-readback-unverified');
   const recovered=await services.resumeNativeConversation({projectId});
   if(epoch!==lifetime.current)return;
   if(recovered?.ok!==true||recovered.view?.projectId!==projectId||recovered.view.writable!==false)throw Error('title-recovery-unverified');
   show(recovered);setTitleNotice('Movie title saved.');
  }catch{if(epoch===lifetime.current){setView(null);setNotice('Title outcome unverified. Recover the film before editing again.');await refreshSaved(epoch);}}
  finally{if(epoch===lifetime.current){running.current=false;setBusy(false)}}
 }
 function edit(){void run(()=>services.applicationSecondFilm.requestEditing({...context(),operationId:uuid()}));}
 function send(event){
  event.preventDefault();
  if(!view||!draft.trim())return;
  const creatorMessage={id:uuid(),role:'creator',text:draft.trim()};
  const epoch=lifetime.current,projectId=view.projectId;
  void run(async()=>{
   if(!view.writable){
    const admitted=await services.applicationSecondFilm.requestEditing({...context(),operationId:uuid()});
    if(epoch!==lifetime.current||admitted?.ok!==true||admitted.view?.projectId!==projectId||admitted.view.writable!==true)return {ok:false};
   }
   return services.submitNativeConversation({creatorMessage},{canonical:true});
  },{clear:true});
 }
 return <section aria-label="Canonical Movie Mentor workspace" style={{maxWidth:760,margin:'auto',padding:24}}>
  <h1>Movie Mentor Studio</h1>
  <output aria-label="Creator browser session identity">{creatorSessionId}</output>
  <p role="status">{notice}</p>
  <button type="button" onClick={create} disabled={busy}>Create film</button>
  <section aria-label="Saved movies"><h2>Your saved movies</h2><p>{savedNotice}</p>
   <button type="button" disabled={busy} onClick={()=>{const epoch=lifetime.current;void refreshSaved(epoch);}}>Find my saved movies</button>
   <label>Choose saved movie <select aria-label="Your saved movie projects" disabled={busy||!saved?.films.length} value={saved?.films.some(f=>f.projectId===target)?target:''} onChange={e=>{if(e.target.value)setTarget(e.target.value);}}><option value="">Choose a movie</option>{saved?.films.map((film,i)=><option key={film.projectId} value={film.projectId}>{film.title||`Movie ${i+1} · ${film.projectId.slice(-8)}`}</option>)}</select></label>
   <button type="button" disabled={busy||!saved?.films.some(f=>f.projectId===target)} onClick={()=>recover(target)}>Open saved movie</button>
  </section>
  <label>Film identity <input value={target} onChange={e=>setTarget(e.target.value)} disabled={busy}/></label>
  <button type="button" onClick={()=>recover()} disabled={busy||!target.trim()}>Recover film</button>
  {view&&<div><h2>Selected film</h2><output aria-label="Selected film identity">{view.projectId}</output><p>{view.writable?'Server editable':'Read only'}</p>
   <h3 aria-label="Selected movie title">{saved?.films.find(f=>f.projectId===view.projectId)?.title||'Untitled movie'}</h3>
   <form onSubmit={rename}><label>Movie title <input aria-label="Movie title" maxLength={120} value={titleDraft} onChange={e=>setTitleDraft(e.target.value)} disabled={busy||view.writable||!saved?.films.some(f=>f.projectId===view.projectId)}/></label><button type="submit" disabled={busy||view.writable||!titleDraft.trim()||!saved?.films.some(f=>f.projectId===view.projectId)}>Save movie title</button><p>{titleNotice}</p></form>
   <details aria-label="Film planning"><summary>Film brief and guided prompts</summary>
    <p>Creator mode: AI Movie Making. Save your planning brief before sending it to the Mentor. Other creator modes are not available in this workspace yet.</p>
    <PromptBuilder creatorType="video" creatorMode="ai-movie" creatorModeLabel="AI Movie Making" value={briefDraft} onChange={setBriefDraft} disabled={busy||view.writable||!saved?.films.some(f=>f.projectId===view.projectId)}/>
    <button type="button" disabled={busy||view.writable||briefDraft.length>12000||!saved?.films.some(f=>f.projectId===view.projectId)||briefDraft===(savedBrief||'')} onClick={saveBrief}>Save film brief</button>
    <p role="status">{briefNotice}</p>
    <output aria-label="Saved film brief">{savedBrief||''}</output>
    <button type="button" disabled={busy||!savedBrief||Boolean(draft.trim())} onClick={()=>setDraft(savedBrief)}>Use saved brief in conversation</button>
   </details>
   <section aria-label="Verified scenes"><h3>Scenes</h3>{view.scenes.length? <ol>{view.scenes.map(scene=><li key={scene.id}>{scene.text}</li>)}</ol>:<p>No saved scenes yet.</p>}<p>Scene editing is not available yet.</p></section>
   <div aria-label="Canonical conversation">{(view.conversationMessages||[]).map(m=><p key={m.id}><strong>{m.role}: </strong>{m.text}</p>)}</div>
   {view.sessionHandoff&&<section aria-label="Verified session handoff"><h3>Continue your film</h3><p aria-label="Last creator message">{view.sessionHandoff.value.lastCreatorMessage}</p><p aria-label="Last mentor response">{view.sessionHandoff.value.lastMentorResponse}</p></section>}
   <button type="button" disabled={busy||view.writable} onClick={edit}>Request editing</button>
   <form onSubmit={send}><label>Creator message<textarea value={draft} onChange={e=>setDraft(e.target.value)} disabled={busy}/></label><button disabled={busy||!draft.trim()}>Send to Movie Mentor</button></form>
  </div>}
 </section>;
}
