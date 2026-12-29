'use strict';

// Each document, its list entry and the active pointer commit together.
// Reading the library never needs to deserialize every arrangement.
async function openProjects(initial,examples=[]){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('riffroom.projects',1);
    req.onupgradeneeded=()=>{
      for(const name of ['documents','catalog','settings'])req.result.createObjectStore(name);
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  db.onversionchange=()=>db.close();
  function transaction(work){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['documents','catalog','settings'],'readwrite');
      const [docs,info,settings]=['documents','catalog','settings'].map(name=>tx.objectStore(name));
      let result,error;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(error||tx.error||Error('Transaction failed'));
      const read=(req,fn)=>{
        req.onsuccess=()=>{
          try{fn(req.result)}catch(err){error=err;tx.abort()}
        };
      };
      const write=(id,data,modified=Date.now())=>{
        const {project,mode,loopEnabled}=data;
        const {title,untitled,bpm,guitar}=project;
        const item={id,title,untitled,bpm,guitar,mode,modified,revision:crypto.randomUUID()};
        docs.put({project:Music.portable(project),mode,loopEnabled},id);
        info.put(item,id);
        return item;
      };
      work({docs,info,settings,read,write,done:value=>result=value});
    });
  }
  const uuid=()=>crypto.randomUUID();
  const unpack=(data,patterns)=>({...data,project:Music.mergeLibrary(Music.parse(data.project),patterns)});
  let current=null;
  const start=await transaction(({docs,info,settings,read,write,done})=>{
    read(settings.get('active'),id=>{
      if(id===undefined){
        current=write(uuid(),initial);
        settings.put(current.id,'active');
        settings.put(initial.project.customPatterns,'patterns');
        for(const raw of examples){
          const project=Music.parse(raw);
          if(JSON.stringify(Music.portable(initial.project))!==JSON.stringify(project))
            write(uuid(),{project,mode:raw.mode,loopEnabled:false},Date.now()-1);
        }
        done(initial);
        return;
      }
      read(settings.get('patterns'),patterns=>{
        if(id===null){
          done({project:{...Music.defaultProject(),sequence:[],customPatterns:patterns},mode:'chords',loopEnabled:false});
          return;
        }
        read(info.get(id),item=>current=item);
        read(docs.get(id),data=>done(unpack(data,patterns)));
      });
    });
  });
  const verify=(a,b)=>{
    if(!a||a.revision!==b.revision)throw Error('Project changed in another window');
  };
  async function save(data){
    const item=await transaction(({info,settings,read,write,done})=>{
      const commit=()=>{
        const row=write(current?.id||uuid(),data);
        settings.put(row.id,'active');
        settings.put(data.project.customPatterns,'patterns');
        done(row);
      };
      if(!current)return commit();
      read(info.get(current.id),row=>{verify(row,current);commit()});
    });
    current=item;
  }
  async function create(...batch){
    current=await transaction(({settings,write,done})=>{
      const data=batch.at(-1);
      const item=batch.map(doc=>write(uuid(),doc)).at(-1);
      settings.put(item.id,'active');
      settings.put(data.project.customPatterns,'patterns');
      done(item);
    });
  }
  async function load(id){
    const {item,data}=await transaction(({info,docs,settings,read,done})=>{
      read(info.get(id),item=>{
        if(!item)throw Error('Missing project');
        read(settings.get('patterns'),patterns=>read(docs.get(id),doc=>{
          const data=unpack(doc,patterns);
          settings.put(id,'active');
          settings.put(data.project.customPatterns,'patterns');
          done({item,data});
        }));
      });
    });
    current=item;return data;
  }
  async function remove(item){
    await transaction(({info,docs,settings,read})=>{
      read(info.get(item.id),row=>{
        verify(row,item);
        info.delete(item.id);docs.delete(item.id);
        read(settings.get('active'),id=>{if(id===item.id)settings.put(null,'active')});
      });
    });
    if(current?.id===item.id)current=null;
  }
  const list=()=>transaction(({info,read,done})=>read(info.getAll(),rows=>done(rows.sort((a,b)=>b.modified-a.modified))));
  // Saving a part leaves the active document and its revision untouched.
  const savePart=data=>transaction(({write,done})=>done(write(uuid(),data)));
  return {start,save,savePart,create,load,remove,list,get current(){return current}};
}

