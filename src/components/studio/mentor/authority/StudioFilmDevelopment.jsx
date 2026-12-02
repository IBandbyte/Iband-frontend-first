import React, {useEffect, useRef, useState} from 'react';

const stages = ['Story', 'Characters', 'Plot', 'Scene organisation', 'Script', 'Review'];

function TextEditor({label, saved = '', limit, button, disabled, allowEmpty = false, clearOnSave = false, onSave}) {
 const [text, setText] = useState(saved);
 useEffect(() => setText(saved), [saved]);
 return <form onSubmit={async event => {
  event.preventDefault();
  if (await onSave(text) && clearOnSave) setText('');
 }}>
  <label>{label}<textarea value={text} maxLength={limit} disabled={disabled} onChange={event => setText(event.target.value)}/></label>
  <button disabled={disabled || text === saved || (!allowEmpty && !text.trim())}>{button}</button>
 </form>;
}

function useNewEntry(type, entries, onSave) {
 const attempt = useRef(null);
 return async text => {
  if (attempt.current?.text !== text) attempt.current = {id: crypto.randomUUID(), text};
  const {id} = attempt.current;
  const confirmed = entries.some(entry => entry.id === id && entry.text === text) ||
   await onSave({type, id, text, ...(type === 'scene' ? {create: true} : {})});
  if (confirmed) attempt.current = null;
  return confirmed;
 };
}

export default function StudioFilmDevelopment({view, disabled, request, onSave}) {
 const {scenes, projectId, projectRevision, development = {}} = view;
 const {stage = 'Story', script = '', approvals = []} = development;
 const [decisionView, setDecisionView] = useState(null);
 const createScene = useNewEntry('scene', scenes, onSave);
 const approveDecision = useNewEntry('approval', approvals, onSave);
 useEffect(() => {
  let active = true;
  Promise.resolve().then(() => request('/studio/creator-decisions', {projectId})).then(result => {
   if (!active) return;
   setDecisionView({revision: projectRevision, items: result?.ok === true && result.projectId === projectId &&
    Array.isArray(result.creatorDecisions) ? result.creatorDecisions : null});
  }).catch(() => {
   if (active) setDecisionView({revision: projectRevision, items: null});
  });
  return () => { active = false; };
 }, [projectId, projectRevision, view.conversationMessages, request]);

 function move(index, offset) {
  const ids = scenes.map(scene => scene.id);
  [ids[index], ids[index + offset]] = [ids[index + offset], ids[index]];
  void onSave({type: 'order', ids});
 }

 return <>
  <section aria-label="Verified scenes">
   <h3>Scenes</h3>
   {scenes.length ? <ol>{scenes.map((scene, index) => <li key={scene.id}>
    <TextEditor label={`Scene ${index + 1}`} saved={scene.text} limit={12000} button={`Save scene ${index + 1}`}
     disabled={disabled} onSave={text => onSave({type: 'scene', id: scene.id, text, create: false})}/>
    <button type="button" disabled={disabled || index === 0} onClick={() => move(index, -1)} aria-label={`Move scene ${index + 1} up`}>Move up</button>
    <button type="button" disabled={disabled || index === scenes.length - 1} onClick={() => move(index, 1)} aria-label={`Move scene ${index + 1} down`}>Move down</button>
   </li>)}</ol> : <p>No saved scenes yet.</p>}
   <TextEditor label="New scene" limit={12000} button="Create scene" clearOnSave disabled={disabled || scenes.length >= 200}
    onSave={createScene}/>
  </section>
  <section aria-label="Saved creator decisions">
   <h3>Creator decisions and approvals</h3>
   {decisionView?.revision !== projectRevision ? <p>Loading saved decisions…</p> :
    !decisionView.items ? <p>Saved conversation decisions are unavailable.</p> :
     decisionView.items.length ? <ul>{decisionView.items.map(decision =>
      <li key={decision.id}>{decision.evidence || JSON.stringify(decision.value)}</li>)}</ul> :
      <p>No saved conversation decisions yet.</p>}
   {approvals.length > 0 && <ul>{approvals.map(approval => <li key={approval.id}>
    {approval.text} {approval.withdrawn ? ' (Withdrawn)' :
     <button type="button" disabled={disabled} onClick={() => void onSave({type: 'withdraw-approval', id: approval.id})}>Withdraw approval</button>}
   </li>)}</ul>}
   <TextEditor label="Decision to approve" limit={4000} button="Approve and save" clearOnSave disabled={disabled || approvals.length >= 200}
    onSave={approveDecision}/>
  </section>
  <section aria-label="Script development">
   <h3>Script</h3>
   <TextEditor label="Screenplay draft" saved={script} limit={100000} button="Save script" allowEmpty disabled={disabled}
    onSave={text => onSave({type: 'script', text})}/>
  </section>
  <section aria-label="Film development progression">
   <h3>Development stage</h3>
   <label>Current stage <select value={stage} disabled={disabled} onChange={event => void onSave({type: 'stage', stage: event.target.value})}>
    {stages.map(item => <option key={item}>{item}</option>)}
   </select></label>
  </section>
 </>;
}
