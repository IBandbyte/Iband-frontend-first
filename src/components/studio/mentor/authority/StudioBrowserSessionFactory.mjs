import {createApplicationStudioSessionFactory} from './isolated-application-studio-session-factory.mjs';
export function createStudioBrowserSessionFactory({baseUrl,fetchImpl=(...args)=>globalThis.fetch(...args),storage=globalThis.localStorage}={}){
 const base=typeof baseUrl==='string'?baseUrl.trim().replace(/\/$/,''):'';
 const transport=async({path,token,body})=>{
  if(!base||!/^https?:\/\//.test(base)||typeof token!=='string'||!token||!(/^\/studio\/[a-z-]+$/.test(path)||path==='/api/movie-mentor/projects'))throw Error('studio-transport-unavailable');
  let response;
  try{response=await fetchImpl(base+(path==='/api/movie-mentor/projects'?'/studio/native-project-establish':path),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',redirect:'error'});}catch{throw Error('studio-transport-network-failed')}
  let result;try{result=await response.json()}catch{throw Error('studio-transport-response-invalid')}
  if(!response.ok&&!(path==='/studio/selection-vault'&&response.status===403&&result?.ok===false))throw Error('studio-http-denied');
  return result;
 };
 const resolveSelectionVaultId=async({getAuthToken})=>{
  let proof=await transport({path:'/studio/selection-vault',token:await getAuthToken(),body:{}});
  if(proof?.ok!==true)proof=await transport({path:'/studio/selection-vault-create',token:await getAuthToken(),body:{}});
  return proof?.ok===true?proof.vaultId:null;
 };
 const readLocalBytes=()=>JSON.stringify(Array.from({length:storage.length},(_,i)=>storage.key(i)).sort().map(key=>[key,storage.getItem(key)]));
 return createApplicationStudioSessionFactory({transport,resolveSelectionVaultId,readLocalBytes});
}
