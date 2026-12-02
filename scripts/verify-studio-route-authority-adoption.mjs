import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createStudioBrowserSessionFactory} from '../src/components/studio/mentor/authority/StudioBrowserSessionFactory.mjs';
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
assert.match(source('src/App.jsx'),/StudioRouteAuthorityShell createSession=\{createSession\}/);
assert.match(source('src/components/studio/CreatorWorkspace.jsx'),/CanonicalCreatorWorkspace services=\{nativeApplicationServices\}/);
const calls=[];
const storage={length:0,key(){return null},getItem(){return null}};
const createSession=createStudioBrowserSessionFactory({baseUrl:'https://isolated.example',storage,fetchImpl:async(url,init)=>{
 calls.push({url,init});
 const path=new URL(url).pathname;
 return {ok:true,json:async()=>path==='/studio/selection-vault'?{ok:true,vaultId:'vault'}:{ok:true,projectId:'vault',revision:1,activeProjectId:null}};
}});
const session=createSession({getAuthToken:async()=> 'owner-token'});
assert.equal((await session.open()).ok,true);
assert.equal(calls.length,2);
assert.ok(calls.every(x=>x.init.headers.Authorization==='Bearer owner-token'&&x.init.redirect==='error'));
assert.equal(calls[0].url,'https://isolated.example/studio/selection-vault');
session.invalidate();assert.equal(session.getServices(),null);
console.log('GREEN APPLICATION_ACTUAL_STUDIO_ROUTE_SESSION_FACTORY_AND_LEGACY_WORKSPACE_HELD');

const cockpit=source('src/components/studio/mentor/authority/CanonicalCreatorWorkspace.jsx');
assert.match(cockpit,/submitNativeConversation\(\{creatorMessage\},\{canonical:true\}\)/);
assert.match(cockpit,/recoverDurableRegistration/);
assert.match(cockpit,/resumeNativeConversation/);
assert.match(cockpit,/requestEditing/);
assert.doesNotMatch(cockpit,/CreatorMemory|recordPendingCreatorMessage|globalThis\.__/);
console.log('GREEN APPLICATION_CANONICAL_WORKSPACE_CONTROL_SOURCE_CONTRACT');

const failed=createStudioBrowserSessionFactory({baseUrl:'https://isolated.example',storage,fetchImpl:async()=>{throw Error('private credential must not escape')}})({getAuthToken:async()=> 'owner-token'});
const denial=await failed.open();assert.equal(denial.ok,false);assert.equal(denial.failureStage,'vault-discovery');assert.equal(denial.failureDetail,'studio-transport-network-failed');assert.equal(failed.getServices(),null);assert.doesNotMatch(JSON.stringify(denial),/private credential|owner-token/);
console.log('GREEN APPLICATION_STUDIO_SANITIZED_TRANSPORT_FAILURE_DENIAL');

const {createIsolatedApplicationRecoveryAdoption}=await import('../src/components/studio/mentor/authority/isolated-application-recovery-adoption-boundary.mjs');
const pair=[{id:'turn-a',role:'creator',text:'Opening'},{id:'mentor-turn-a',role:'mentor',text:'Continue',metadata:{backendMetadata:{creatorTurnId:'turn-a'}}}];
const handoff={projectId:'film-a',creatorTurnId:'turn-a',operationId:'op:turn-a',revision:2,value:{lastCreatorMessage:'Opening',lastMentorResponse:'Continue'}};
let supplied=handoff;
const recovery=createIsolatedApplicationRecoveryAdoption({readSelected:async()=>({ok:true,projectId:'vault',activeProjectId:'film-a',revision:3}),readProject:async()=>({ok:true,projectId:'film-a',revision:2,state:{scenes:[],conversationMessages:pair,sessionHandoff:supplied}}),onVerifiedReadOnly:()=>{}});
const input={token:'test',selectionVaultId:'vault',projectId:'film-a'};
assert.deepEqual((await recovery.inspect(input)).snapshot.sessionHandoff,handoff);
for(const forged of [{...handoff,projectId:'film-b'},{...handoff,revision:1},{...handoff,creatorTurnId:'wrong'},{...handoff,value:{...handoff.value,lastMentorResponse:'forged'}}]){supplied=forged;recovery.invalidate();assert.equal((await recovery.inspect(input)).ok,false);assert.equal(recovery.getSnapshot(),null)}
const savedDevelopment={script:'EXT. STATION – NIGHT',stage:'Script'};
const developedRecovery=createIsolatedApplicationRecoveryAdoption({
 readSelected:async()=>({ok:true,projectId:'vault',activeProjectId:'film-a',revision:3}),
 readProject:async()=>({ok:true,projectId:'film-a',revision:3,handoffRevision:2,
  state:{scenes:[{id:'scene-a',text:'Empty platform'}],development:savedDevelopment,conversationMessages:pair,sessionHandoff:handoff}}),
 onVerifiedReadOnly:()=>{}
});
const developedFilm=(await developedRecovery.inspect(input)).snapshot;
assert.deepEqual(developedFilm.sessionHandoff,handoff);
assert.deepEqual(developedFilm.development,savedDevelopment);
console.log('GREEN APPLICATION_STUDIO_VERIFIED_HANDOFF_PROJECTION_AND_FORGERY_DENIAL');

const {verifySavedFilmDiscovery}=await import('../src/components/studio/mentor/authority/StudioSavedFilmDiscovery.mjs');
const filmOne='movie-project-11111111-1111-4111-8111-111111111111',filmTwo='movie-project-22222222-2222-4222-8222-222222222222';
const discovery={ok:true,revision:4,activeProjectId:filmOne,films:[{projectId:filmOne},{projectId:filmTwo}]};
assert.deepEqual(verifySavedFilmDiscovery(discovery).films,discovery.films);
for(const bad of [{...discovery,ok:false},{...discovery,revision:-1},{...discovery,activeProjectId:'foreign'},{...discovery,films:[{projectId:filmOne},{projectId:filmOne}]},{...discovery,films:[{projectId:'invalid'}]}])assert.throws(()=>verifySavedFilmDiscovery(bad));
assert.match(cockpit,/studio\/owned-films/);
assert.match(cockpit,/Open saved movie/);
console.log('GREEN APPLICATION_STUDIO_SAVED_FILM_DISCOVERY_PROJECTION_DENIAL');

const {normalizeFilmTitle}=await import('../src/components/studio/mentor/authority/StudioSavedFilmDiscovery.mjs');
assert.equal(normalizeFilmTitle(' Midnight Door '),'Midnight Door');
for(const invalid of ['', ' ', 'x'.repeat(121), 'a\n b', null])assert.throws(()=>normalizeFilmTitle(invalid));
const namedDiscovery={...discovery,films:[{projectId:filmOne,title:'Midnight Door'},{projectId:filmTwo,title:'Last Horizon'}]};
assert.deepEqual(verifySavedFilmDiscovery(namedDiscovery).films,namedDiscovery.films);
for(const title of ['', ' x ', 'x'.repeat(121), null])assert.throws(()=>verifySavedFilmDiscovery({...discovery,films:[{projectId:filmOne,title}]}));
assert.match(cockpit,/studio\/film-title/);
assert.match(cockpit,/Save movie title/);
console.log('GREEN APPLICATION_STUDIO_DURABLE_TITLE_PROJECTION_AND_INVALID_TITLE_DENIAL');
