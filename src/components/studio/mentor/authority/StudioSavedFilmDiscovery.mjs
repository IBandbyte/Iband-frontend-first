// Discovery is display-only. Selection and editing still require server authority.
export function verifySavedFilmDiscovery(value){
 if(value?.ok!==true||!Number.isSafeInteger(value.revision)||value.revision<0||!Array.isArray(value.films))throw Error('saved-films-unverified');
 const ids=new Set();
 const films=value.films.map(f=>{
  if(typeof f?.projectId!=='string'||!/^movie-project-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(f.projectId)||ids.has(f.projectId))throw Error('saved-film-identity-unverified');
  ids.add(f.projectId);return {projectId:f.projectId};
 });
 if(value.activeProjectId!==null&&!ids.has(value.activeProjectId))throw Error('saved-film-selection-unverified');
 return {films,activeProjectId:value.activeProjectId,revision:value.revision};
}
