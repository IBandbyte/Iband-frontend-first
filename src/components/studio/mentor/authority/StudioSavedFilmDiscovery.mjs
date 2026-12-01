export function normalizeFilmTitle(value){
 if(typeof value!=='string'||!value.trim()||value.trim().length>120||/[\x00-\x1f\x7f]/.test(value))throw Error('film-title-invalid');
 return value.trim();
}
// Discovery is display-only. Selection and editing still require server authority.
export function verifySavedFilmDiscovery(value){
 if(value?.ok!==true||!Number.isSafeInteger(value.revision)||value.revision<0||!Array.isArray(value.films))throw Error('saved-films-unverified');
 const ids=new Set();
 const films=value.films.map(f=>{
  if(typeof f?.projectId!=='string'||!/^movie-project-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(f.projectId)||ids.has(f.projectId))throw Error('saved-film-identity-unverified');
  ids.add(f.projectId);
  if(f.title!==undefined&&normalizeFilmTitle(f.title)!==f.title)throw Error('saved-film-title-unverified');
  return {projectId:f.projectId,...(f.title===undefined?{}:{title:f.title}),...(f.brief===undefined?{}:{brief:normalizeFilmBrief(f.brief)})};
 });
 if(value.activeProjectId!==null&&!ids.has(value.activeProjectId))throw Error('saved-film-selection-unverified');
 return {films,activeProjectId:value.activeProjectId,revision:value.revision};
}

// A film brief is user-authored planning metadata, never an execution grant.
export function normalizeFilmBrief(value){
 if(!value||value.mode!=='ai-movie'||typeof value.prompt!=='string'||value.prompt.length>12000||value.prompt.includes(String.fromCharCode(0)))throw Error('film-brief-invalid');
 return {mode:'ai-movie',prompt:value.prompt};
}
