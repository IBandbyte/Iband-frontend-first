// Keep the synchronous Studio operation identity stable while obtaining the
// current bearer independently for each request.
import {createApplicationOwnedStudioServices} from './isolated-application-owned-studio-service-composition.mjs';
export function createAsyncAuthenticatedStudioSession({
  getAuthToken,isAuthCurrent=()=>true,transport,selectionVaultId,readLocalBytes,
  onSelection=()=>{},onReadOnly=()=>{},onEditable=()=>{},onView=()=>{},onAuthInvalidated=()=>{}
}={}){
 if(typeof getAuthToken!=='function'||typeof isAuthCurrent!=='function'||typeof transport!=='function'||
    typeof selectionVaultId!=='string'||!selectionVaultId.trim()||
    typeof readLocalBytes!=='function'||
    [onSelection,onReadOnly,onEditable,onView,onAuthInvalidated].some(x=>typeof x!=='function'))
  throw Error('async-authenticated-studio-dependencies-required');
 let generation=0,session=null;
 const valid=t=>typeof t==='string'&&t.trim()===t&&t.length>0;
 const invalidate=()=>{
  generation++;
  session?.app.invalidate();
  session=null;
 };
 async function open(){
  invalidate();
  const current=generation;
  let token;
  try{token=await getAuthToken()}catch{return {ok:false,reason:'authenticated-token-unavailable'}}
  if(current!==generation||!isAuthCurrent())return {ok:false,reason:'stale-authentication'};
  if(!valid(token))return {ok:false,reason:'authenticated-token-unavailable'};
  const guardedTransport=async({path,token:presented,body})=>{
   const assertCurrent=()=>{
    if(current!==generation||session?.token!==token||presented!==token||!isAuthCurrent())
     throw Error('stale-authenticated-studio-session');
   };
   assertCurrent();
   let latest;
   try{latest=await getAuthToken()}catch{
    assertCurrent();
    invalidate();onAuthInvalidated('authenticated-token-unavailable');throw Error('authenticated-token-unavailable');
   }
   assertCurrent();
   if(!valid(latest)){
    invalidate();onAuthInvalidated('authenticated-token-unavailable');throw Error('authenticated-token-unavailable');
   }
   const result=await transport({path,token:latest,body});
   assertCurrent();
   return result;
  };
  const app=createApplicationOwnedStudioServices({
   transport:guardedTransport,getToken:()=>current===generation?token:'',
   selectionVaultId,readLocalBytes,onSelection,onReadOnly,onEditable,onView
  });
  session={token,app};
  return {ok:true,services:app,revision:current};
 }
 const getServices=()=>session?.app||null;
 return Object.freeze({open,getServices,invalidate});
}
