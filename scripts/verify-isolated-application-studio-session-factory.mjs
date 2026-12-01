import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createApplicationStudioSessionFactory} from '../src/components/studio/mentor/authority/isolated-application-studio-session-factory.mjs';
const app=readFileSync('./src/App.jsx','utf8');
const regression=readFileSync('./scripts/verify-movie-mentor-conversation-continuity.mjs','utf8');
assert.match(regression,/assert\.equal\(cleared\.acquired, true\)/);
assert.throws(()=>createApplicationStudioSessionFactory(),/dependencies-required/);
let token='owner',proof={ok:true,projectId:'vault',revision:1,activeProjectId:'film-a'},calls=[];
const create=createApplicationStudioSessionFactory({
 resolveSelectionVaultId:async()=> 'vault',
 readLocalBytes:()=> 'unchanged',
 transport:async input=>{calls.push(input);return proof}
});
const session=create({getAuthToken:async()=>token});
assert.equal(session.getServices(),null);
const opened=await session.open();
assert.equal(opened.ok,true);
assert.equal(session.getServices(),opened.services);
assert.deepEqual(calls,[{path:'/studio/selection-read',token:'owner',body:{projectId:'vault'}}]);
assert.equal(opened.services.recoveryServices().selectionVaultId,'vault');
session.invalidate();
assert.equal(session.getServices(),null);
assert.throws(()=>opened.services.recoveryServices(),/owner-token-unavailable/);
console.log('GREEN APPLICATION_FACTORY_VERIFIED_VAULT_BEFORE_SERVICE_PUBLICATION');
for(const invalid of [{ok:false},{ok:true,projectId:'foreign',revision:1,activeProjectId:null},{ok:true,projectId:'vault',revision:-1,activeProjectId:null},{ok:true,projectId:'vault',revision:1}]){
 proof=invalid;
 const denied=await session.open();
 assert.equal(denied.ok,false);assert.equal(session.getServices(),null);
}
console.log('GREEN APPLICATION_FACTORY_WRONG_VAULT_DENIAL_AND_MALFORMED_PROOF_DENIAL');
let release,entered;
const started=new Promise(r=>entered=r);
const deferred=new Promise(r=>release=r);
const race=createApplicationStudioSessionFactory({resolveSelectionVaultId:async()=> 'vault',readLocalBytes:()=> 'unchanged',transport:async()=>{entered();return deferred}})({getAuthToken:async()=>token});
const pending=race.open();await started;
assert.equal(race.getServices(),null);
race.invalidate();release({ok:true,projectId:'vault',revision:1,activeProjectId:null});
assert.equal((await pending).ok,false);assert.equal(race.getServices(),null);
console.log('GREEN APPLICATION_FACTORY_DELAYED_VAULT_PROOF_AFTER_REVOCATION_DENIED');
assert.equal(readFileSync('./src/App.jsx','utf8'),app);
assert.equal(readFileSync('./scripts/verify-movie-mentor-conversation-continuity.mjs','utf8'),regression);
console.log('HELD APPLICATION_ROUTE_ADOPTION_PRODUCTION_VAULT_ENDPOINT_AND_LIVE_CLERK');

const {createStudioAuthorityRouteLifecycle}=await import('../src/components/studio/mentor/authority/isolated-studio-authority-route-lifecycle.mjs');
let auth={isLoaded:true,isSignedIn:true,userId:'creator',sessionId:'initial',getToken:async()=> 'bearer-1'};
let listener,ready,requestStarted,releaseRequest;
const initialReady=new Promise(resolve=>{ready=resolve});
const inFlight=new Promise(resolve=>{requestStarted=resolve});
const blockedTransport=new Promise(resolve=>{releaseRequest=resolve});
const bearers=[];
const routeFactory=createApplicationStudioSessionFactory({
 resolveSelectionVaultId:async({getAuthToken})=>{bearers.push(await getAuthToken());return 'vault';},
 readLocalBytes:()=> 'unchanged',
 transport:async ({path,token})=>{
  bearers.push(token);
  if(path==='/studio/selection-read')return {ok:true,projectId:'vault',revision:1,activeProjectId:null};
  if(path==='/studio/owned-films'){requestStarted();return blockedTransport;}
  throw Error('unexpected-request');
 }
});
const lifecycle=createStudioAuthorityRouteLifecycle({
 getAuthState:()=>auth,
 subscribeAuth:callback=>{listener=callback;return ()=>{listener=null};},
 createSession:routeFactory,
 onReady:services=>{if(services)ready(services);},
 onDenied:()=>{}
});
const stop=lifecycle.start();
const initialServices=await initialReady;
auth={...auth,getToken:async()=> 'bearer-2'};
listener();
assert.equal(lifecycle.getCurrent(),initialServices);
const request=initialServices.studioServices.request('/studio/owned-films',{});
const rejected=assert.rejects(request,/stale-authenticated-studio-session/);
await inFlight;
assert.deepEqual(bearers,['bearer-1','bearer-1','bearer-2']);
auth={...auth,sessionId:'replacement',getToken:()=>new Promise(()=>{})};
listener();
assert.equal(lifecycle.getCurrent(),null);
releaseRequest({ok:true});
await rejected;
assert.throws(()=>initialServices.recoveryServices(),/owner-token-unavailable/);
stop();
console.log('GREEN STUDIO_CURRENT_BEARER_PRESERVES_AUTHORITY_AND_SESSION_CHANGE_REJECTS_IN_FLIGHT_RESPONSE');
