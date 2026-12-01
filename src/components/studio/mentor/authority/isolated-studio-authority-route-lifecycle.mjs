// Isolated Studio route lifetime gate. No React or browser dependency;
// the disposable JSX route shell drives this controller from auth events.
export function createStudioAuthorityRouteLifecycle({
  getAuthState,subscribeAuth,createSession,onReady,onDenied
}={}){
 if([getAuthState,subscribeAuth,createSession,onReady,onDenied].some(x=>typeof x!=='function'))
  throw Error('studio-route-lifecycle-dependencies-required');
 let epoch=0,identity=null,session=null,readyServices=null,unsubscribe=null,active=false;
 const eligible=state=>state?.isLoaded===true&&state?.isSignedIn===true
   &&Boolean(state.sessionId)&&Boolean(state.userId)&&typeof state.getToken==='function';
 const sameSession=(a,b)=>eligible(a)&&eligible(b)&&a.sessionId===b.sessionId&&a.userId===b.userId;
 const clear=()=>{
   epoch++;identity=null;
   const prior=session;session=null;readyServices=null;
   try{prior?.invalidate()}catch{}
   onReady(null);
 };
 async function refresh(){
   if(!active)return;
   let state;
   try{state=getAuthState()}catch{clear();onDenied('auth-state-unavailable');return;}
   if(sameSession(identity,state))return;
   clear();
   if(!eligible(state)){onDenied('creator-authentication-required');return;}
   const own=epoch;
   const isAuthCurrent=()=>active&&own===epoch&&sameSession(state,getAuthState());
   const getAuthToken=async()=>{
    while(isAuthCurrent()){
     const {getToken}=getAuthState();
     try{
      const token=await getToken();
      if(isAuthCurrent()&&getAuthState().getToken===getToken)return token;
     }catch(error){
      if(isAuthCurrent()&&getAuthState().getToken===getToken)throw error;
     }
    }
    throw Error('creator-session-changed');
   };
   let candidate;
   try{candidate=createSession({getAuthToken,isAuthCurrent,onAuthInvalidated:reason=>{
     if(!active||own!==epoch||session!==candidate)return;
     clear();onDenied(reason);
   }});}
   catch{onDenied('studio-composition-unavailable');return;}
   if(!candidate||typeof candidate.open!=='function'||
      typeof candidate.invalidate!=='function'){
     onDenied('studio-composition-invalid');return;
   }
   identity=state;session=candidate;
   let result;
   try{result=await candidate.open()}catch{result={ok:false,reason:'studio-auth-unavailable'}}
   if(!active||own!==epoch||session!==candidate){
     try{candidate.invalidate()}catch{};return;
   }
   let current=false;
   try{current=isAuthCurrent()}catch{}
   if(!current){
     clear();onDenied('creator-session-changed');return;
   }
   if(result?.ok!==true||!result.services){
     clear();onDenied('studio-auth-unverified');return;
   }
   readyServices=result.services;
   onReady(readyServices);
 }
 function start(){
   if(active)throw Error('studio-route-already-started');
   active=true;
   unsubscribe=subscribeAuth(()=>{void refresh()});
   if(typeof unsubscribe!=='function'){
     active=false;throw Error('studio-route-unsubscribe-required');
   }
   void refresh();
   return stop;
 }
 function stop(){
   active=false;
   const cleanup=unsubscribe;unsubscribe=null;
   try{cleanup?.()}finally{clear()}
 }
 return Object.freeze({start,stop,getCurrent:()=>readyServices});
}
