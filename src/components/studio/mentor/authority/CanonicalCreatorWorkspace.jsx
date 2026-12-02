import StudioFilmDevelopment from './StudioFilmDevelopment.jsx';
import React,{useEffect,useRef,useState} from 'react';
import {verifySavedFilmDiscovery,normalizeFilmTitle,normalizeFilmBrief} from './StudioSavedFilmDiscovery.mjs';
import PromptBuilder from '../../PromptBuilder.jsx';
import FilmDevelopmentPrompts from './FilmDevelopmentPrompts.jsx';

function containsCreatorTurn(view, message) {
 return Array.isArray(view?.conversationMessages)&&view.conversationMessages.some((entry,index,messages)=>
  index%2===0&&entry.id===message.id&&entry.role==='creator'&&entry.text===message.text&&
  messages[index+1]?.role==='mentor'&&
  messages[index+1]?.metadata?.backendMetadata?.creatorTurnId===message.id
 );
}

function verifiedSettlement(result, projectId, message) {
 const {receipt,view}=result||{};
 return result?.ok===true&&view?.projectId===projectId&&view.writable===false&&
  receipt?.ok===true&&receipt.projectId===projectId&&receipt.creatorTurnId===message.id&&
  typeof receipt.serverCommitId==='string'&&Boolean(receipt.serverCommitId.trim())&&
  Number.isSafeInteger(receipt.committedRevision)&&receipt.committedRevision>0&&
  Number.isSafeInteger(view.projectRevision)&&
  view.projectRevision>=receipt.committedRevision&&containsCreatorTurn(view,message);
}

function containsDevelopmentEdit(view, edit) {
 const {scenes, development = {}} = view;
 const approvals = development.approvals ?? [];
 switch (edit.type) {
  case 'scene':
   return scenes.some(scene => scene.id === edit.id && scene.text === edit.text);
  case 'order':
   return scenes.length === edit.ids.length && scenes.every((scene, index) => scene.id === edit.ids[index]);
  case 'script':
   return development.script === edit.text;
  case 'approval':
   return approvals.some(approval => approval.id === edit.id && approval.text === edit.text && !approval.withdrawn);
  case 'withdraw-approval':
   return approvals.some(approval => approval.id === edit.id && approval.withdrawn === true);
  case 'stage':
   return development.stage === edit.stage;
  default:
   return false;
 }
}

// Server projections are display-only until a durable editable admission succeeds.
export default function CanonicalCreatorWorkspace({services}){
 const [view,setView]=useState(null),[target,setTarget]=useState(''),[drafts,setDrafts]=useState({}),[busy,setBusy]=useState(true),[notice,setNotice]=useState('Recovering server authority');
 const lifetime=useRef(0),running=useRef(false),attempts=useRef(new Map());
 const conversationInput=useRef(null);
 const [needsRecovery,setNeedsRecovery]=useState(false);
 const draft=view?drafts[view.projectId]||'':'';
 const setDraft=value=>setDrafts(current=>({...current,[view.projectId]:value}));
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
  setView(null);setDrafts({});attempts.current.clear();setNeedsRecovery(false);setBriefDraft('');setBriefNotice('');setTitleDraft('');setTitleNotice('');setSaved(null);setTarget('');setBusy(true);running.current=true;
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
 async function run(action,{refresh=false,recovering=false,successNotice}={}){
  if(running.current)return;
  running.current=true;setBusy(true);const epoch=lifetime.current;
  try{
   const result=await action();
   if(epoch!==lifetime.current)return;
   show(result);
   if(successNotice)setNotice(successNotice);
   setNeedsRecovery(false);
   if(recovering&&result.view?.writable===false){
    const projectId=result.view.projectId,attempt=attempts.current.get(projectId);
    if(attempt){
     attempts.current.delete(projectId);
     if(containsCreatorTurn(result.view,attempt)){
      setDrafts(current=>({...current,[projectId]:''}));
      setNotice('Conversation saved.');
     }else setNotice('Film recovered. Your draft is ready to send.');
    }
   }
   return true;
  }catch{
   if(epoch===lifetime.current){
    setNeedsRecovery(true);
    setNotice('Server outcome unverified. Recover the film before editing again.');
   }
  }
  finally{if(epoch===lifetime.current){if(refresh)await refreshSaved(epoch);if(epoch===lifetime.current){running.current=false;setBusy(false)}}}
 }
 function create(){void run(()=>services.recoverDurableRegistration({projectId:'movie-project-'+uuid()}),{refresh:true});}
 function recover(projectId=target.trim()){if(!projectId)return;
  void run(async()=>{
   const {selectionVaultId}=context();
   const selection=await services.studioServices.request('/studio/selection-read',{projectId:selectionVaultId});
   if(!selection?.ok)return {ok:false};
   if(selection.activeProjectId!==projectId){
    const changed=await services.studioServices.request('/studio/selection-change',{projectId:selectionVaultId,expectedRevision:selection.revision,operationId:uuid(),nextActiveProjectId:projectId});
    if(!changed?.ok)return {ok:false};
   }
   const reopened=await services.resumeNativeConversation({projectId});
   if(reopened?.view?.projectId!==projectId||reopened.view.writable!==false)return {ok:false};
   return reopened;
  },{refresh:true,recovering:true});
 }
 useEffect(()=>{setTitleDraft(saved?.films.find(f=>f.projectId===view?.projectId)?.title||'');setTitleNotice('');},[view?.projectId,saved?.films.find(f=>f.projectId===view?.projectId)?.title]);
 const savedBrief=saved?.films.find(f=>f.projectId===view?.projectId)?.brief?.prompt;
 useEffect(()=>{setBriefDraft(savedBrief||'');setBriefNotice('');},[view?.projectId,savedBrief]);
 async function saveBrief(){
  if(running.current||needsRecovery||!view||view.writable||!saved?.films.some(f=>f.projectId===view.projectId))return;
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
  if(running.current||needsRecovery||!view||view.writable||!saved?.films.some(f=>f.projectId===view.projectId))return;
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
 function saveDevelopment(edit){
  if(!view||view.writable||needsRecovery)return;
  const {projectId,projectRevision}=view;
  return run(async()=>{
   setNotice('Saving film development…');
   const result=await services.studioServices.request('/studio/film-development',{projectId,expectedRevision:projectRevision,edit});
   if(result?.ok!==true||result.projectId!==projectId||result.revision!==projectRevision+1)return {ok:false};
   const opened=await services.resumeNativeConversation({projectId});
   if(opened?.view?.projectId!==projectId||opened.view.writable!==false||opened.view.projectRevision!==result.revision||
      !containsDevelopmentEdit(opened.view,edit))return {ok:false};
   return opened;
  },{successNotice:'Film development saved.'});
 }
 function edit(){void run(()=>services.applicationSecondFilm.requestEditing({...context(),operationId:uuid()}));}
 function startDevelopmentPrompt(prompt){
  if(running.current||needsRecovery||!view||draft.trim())return;
  setDraft(prompt);
  conversationInput.current?.focus();
 }
 async function send(event){
  event.preventDefault();
  if(running.current||needsRecovery||!view||!draft.trim())return;
  const creatorMessage={id:uuid(),role:'creator',text:draft.trim()};
  const epoch=lifetime.current,projectId=view.projectId;
  running.current=true;setBusy(true);setNotice('Saving conversation…');
  try{
   if(!view.writable){
    const admitted=await services.applicationSecondFilm.requestEditing({...context(),operationId:uuid()});
    if(epoch!==lifetime.current)return;
    if(admitted?.ok!==true||admitted.view?.projectId!==projectId||admitted.view.writable!==true){
     setNeedsRecovery(true);
     setNotice('Conversation was not submitted. Editing could not be verified. Your draft is still here.');
     return;
    }
   }
   attempts.current.set(projectId,creatorMessage);
   const result=await services.submitNativeConversation({creatorMessage},{canonical:true});
   if(epoch!==lifetime.current)return;
   if(!verifiedSettlement(result,projectId,creatorMessage))throw Error('conversation-save-unverified');
   show(result);
   attempts.current.delete(projectId);
   setDraft('');
   setNotice('Conversation saved.');
  }catch{
   if(epoch===lifetime.current){
    setNeedsRecovery(true);
    setNotice(attempts.current.has(projectId)
     ?'Conversation save could not be confirmed. Your draft is still here. Recover the film before trying again.'
     :'Conversation was not submitted. Editing could not be verified. Your draft is still here.');
   }
  }finally{
   if(epoch===lifetime.current){running.current=false;setBusy(false);}
  }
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
  {view&&<div><h2>Selected film</h2><output aria-label="Selected film identity">{view.projectId}</output><p>{needsRecovery?'Recovery required':view.writable?'Server editable':'Read only'}</p>
   <h3 aria-label="Selected movie title">{saved?.films.find(f=>f.projectId===view.projectId)?.title||'Untitled movie'}</h3>
   <form onSubmit={rename}><label>Movie title <input aria-label="Movie title" maxLength={120} value={titleDraft} onChange={e=>setTitleDraft(e.target.value)} disabled={busy||needsRecovery||view.writable||!saved?.films.some(f=>f.projectId===view.projectId)}/></label><button type="submit" disabled={busy||needsRecovery||view.writable||!titleDraft.trim()||!saved?.films.some(f=>f.projectId===view.projectId)}>Save movie title</button><p>{titleNotice}</p></form>
   <details aria-label="Film planning"><summary>Film brief and guided prompts</summary>
    <p>Creator mode: AI Movie Making. Save your planning brief before sending it to the Mentor. Other creator modes are not available in this workspace yet.</p>
    <PromptBuilder creatorType="video" creatorMode="ai-movie" creatorModeLabel="AI Movie Making" value={briefDraft} onChange={setBriefDraft} disabled={busy||needsRecovery||view.writable||!saved?.films.some(f=>f.projectId===view.projectId)}/>
    <button type="button" disabled={busy||needsRecovery||view.writable||briefDraft.length>12000||!saved?.films.some(f=>f.projectId===view.projectId)||briefDraft===(savedBrief||'')} onClick={saveBrief}>Save film brief</button>
    <p role="status">{briefNotice}</p>
    <output aria-label="Saved film brief">{savedBrief||''}</output>
    <button type="button" disabled={busy||needsRecovery||!savedBrief||Boolean(draft.trim())} onClick={()=>setDraft(savedBrief)}>Use saved brief in conversation</button>
   </details>
   <StudioFilmDevelopment key={view.projectId} view={view} disabled={busy||needsRecovery||view.writable}
    request={services.studioServices.request} onSave={saveDevelopment}/>
   <FilmDevelopmentPrompts disabled={busy||needsRecovery||Boolean(draft.trim())} onChoose={startDevelopmentPrompt}/>
   <div aria-label="Canonical conversation">{(view.conversationMessages||[]).map(m=><p key={m.id}><strong>{m.role}: </strong>{m.text}</p>)}</div>
   {view.sessionHandoff&&<section aria-label="Verified session handoff"><h3>Continue your film</h3><p aria-label="Last creator message">{view.sessionHandoff.value.lastCreatorMessage}</p><p aria-label="Last mentor response">{view.sessionHandoff.value.lastMentorResponse}</p></section>}
   <button type="button" disabled={busy||needsRecovery||view.writable} onClick={edit}>Request editing</button>
   <form onSubmit={send}><label>Creator message<textarea ref={conversationInput} value={draft} onChange={e=>setDraft(e.target.value)} disabled={busy||needsRecovery}/></label><button disabled={busy||needsRecovery||!draft.trim()}>Send to Movie Mentor</button></form>
  </div>}
 </section>;
}
