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
