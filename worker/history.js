// Only follow the first-parent chain from the signed vault snapshot. A cursor
// belongs to that snapshot and cannot be used as a file or write ticket.
async function deletionHistory(session,env,scope,cursor){
  const user=JSON.stringify(['deleted-notes',session.sid,scope.repo,scope.branch,scope.sha])
  const start=cursor===null?scope:await checkScope(env,user,cursor)
  if(!start)return fail('expired',403)
  let sha=start.sha,offset=start.offset||0,checked=0,skipped=0,bytes=0,reads=0
  const history=[]
  while(sha&&checked<8&&reads<8&&bytes<3000000){
    const commit=await repoCall(session,scope.repo,'commits/'+sha)
    if(commit.sha!==sha||!Array.isArray(commit.parents)||!Array.isArray(commit.files))throw fail('partial_tree',502)
    const parent=commit.parents[0]?.sha
    if(!parent){sha=null;break}
    if(!hex(parent))throw fail('partial_tree',502)
    const removed=commit.files.filter(f=>f.status==='removed'&&isText(f.filename)&&pathOK(f.filename))
    // Very large diffs may be paginated. Never infer a deletion from a missing row.
    if(commit.files.length>=300)skipped++
    if(removed.length){
      const prior=await repoCall(session,scope.repo,'git/commits/'+parent)
      if(prior.sha!==parent||!hex(prior.tree?.sha))throw fail('partial_tree',502)
      const tree=await snapshotTree(session,scope.repo,{commit:prior})
      const files=tree.tree.filter(f=>f.type==='blob'&&['100644','100755'].includes(f.mode)&&
        pathOK(f.path)&&hex(f.sha)&&(isText(f.path)||isImage(f.path)||isDocument(f.path)))
        .map(({path,sha})=>({path,sha}))
      const byPath=new Map(files.map(f=>[f.path,f.sha])),notes=[]
      for(;offset<removed.length&&reads<8&&bytes<3000000;offset++){
        const {filename:path,sha:id}=removed[offset]
        if(!hex(id)||byPath.get(path)!==id){skipped++;continue}
        reads++
        try{
          const text=await getContent(session,{repo:scope.repo,sha:parent},path,id,false)
          bytes+=bytesFor(text).length
          notes.push({path,sha:id,text})
        }catch(e){
          if(e instanceof Response&&e.status===422){skipped++;continue}
          throw e
        }
      }
      if(notes.length)history.push({files,notes})
      if(offset<removed.length)break
      // Only one full historical catalog per response, including on large vaults.
      if(notes.length){checked++;sha=parent;offset=0;break}
    }
    checked++;sha=parent;offset=0
  }
  const next=sha?await signScope(env,user,{repo:scope.repo,branch:scope.branch,sha,offset}):null
  return reply({ok:true,history,next,checked,skipped})
}
