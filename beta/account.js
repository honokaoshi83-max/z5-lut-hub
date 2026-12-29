const snapshot=[];
const community=fetch('/api/luts').then(r=>r.json()).then(({userLuts})=>{
  snapshot.push(...userLuts);
}).catch(()=>{ /* Built-in presets remain available. */ });
const Accounts=(()=>{
 const key='nikon.preview.people.v1',session='nikon.preview.session';
 const read=()=>JSON.parse(localStorage.getItem(key)||'[]');
 const write=list=>localStorage.setItem(key,JSON.stringify(list));
 const current=()=>read().find(u=>u.id===sessionStorage.getItem(session));
 const norm=s=>s.trim().normalize('NFKC').toLowerCase();
 const creators=()=>[...window.Z5_SEED_LUTS,...snapshot].map(x=>x.author);
 function checkName(name,except){
   if(!/^[\p{L}\p{N}_ .-]{2,18}$/u.test(name)) throw Error('用户名需要 2–18 个字符，可使用中文、字母、数字和常用分隔符。');
   if(creators().some(n=>norm(n)===norm(name))||read().some(u=>u.id!==except&&norm(u.name)===norm(name)))throw Error('这个用户名已被使用，请换一个。');
 }
 async function hash(password,salt){
   const bytes=new TextEncoder();
   const k=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveBits']);
   const result=await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes.encode(salt),iterations:600000,hash:'SHA-256'},k,256);
   return btoa(String.fromCharCode(...new Uint8Array(result)));
 }
 async function sign(mode,account,password,name,bio){
   account=norm(account);name=name.trim();bio=bio.trim();
   let user=read().find(u=>u.account===account);
   if(mode==='edit'){
     user=current();if(!user)throw Error('请重新登录。');
     checkName(name,user.id);
     write(read().map(u=>u.id===user.id?{...u,name,bio}:u));return;
   }
   if(mode==='register'){
     if(!/^[a-z0-9_]{4,24}$/.test(account))throw Error('账号请填写 4–24 位字母、数字或下划线。');
     if(user)throw Error('账号已注册，请直接登录。');
     checkName(name);
     if(password.length<8||!password.trim())throw Error('密码至少需要 8 个字符。');
     const salt=crypto.randomUUID(),digest=await hash(password,salt);
     user={account,name,salt,digest,bio,id:crypto.randomUUID()};
     if(read().some(u=>u.account===account))throw Error('账号已注册。');
     checkName(name);
     write([...read(),user]);
   }else if(!user||await hash(password,user.salt)!==user.digest)throw Error('账号或密码不正确，请重试。');
   sessionStorage.setItem(session,user.id);
 }
 return {current,sign,bio:id=>read().find(u=>u.id===id)?.bio,logout:()=>sessionStorage.removeItem(session),name:id=>read().find(u=>u.id===id)?.name};
})();
async function sourceOf(item){
 if(item.sourceKey)return Z5Storage.LocalR2.get(item.sourceKey);
 const resp=await fetch(item.sourceUrl);
 if(!resp.ok)throw Error('预设源文件暂时无法读取');
 return resp.blob();
}
