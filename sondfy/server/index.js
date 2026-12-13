const express=require('express');
const cors=require('cors');
const fs=require('fs');
const path=require('path');
const multer=require('multer');
const bcrypt=require('bcryptjs');
const jwt=require('jsonwebtoken');
require('dotenv').config?.();
const app=express();
const PORT=process.env.PORT||3001;
const ROOT=path.join(__dirname,'..');
const DATA=path.join(ROOT,'data','db.json');
const UP=path.join(ROOT,'uploads');
fs.mkdirSync(path.dirname(DATA),{recursive:true});fs.mkdirSync(UP,{recursive:true});
if(!fs.existsSync(DATA))fs.writeFileSync(DATA,JSON.stringify({users:[],playlists:[],favorites:[],tracks:[],friendRequests:[],friendships:[],messages:[],posts:[]},null,2));
const EMPTY_DB=()=>({users:[],playlists:[],favorites:[],tracks:[],friendRequests:[],friendships:[],messages:[],posts:[]});
const read=()=>{const d=JSON.parse(fs.readFileSync(DATA,'utf8'));for(const k of Object.keys(EMPTY_DB()))if(!Array.isArray(d[k]))d[k]=[];return d};
const write=d=>{const tmp=DATA+'.tmp';fs.writeFileSync(tmp,JSON.stringify(d,null,2));fs.renameSync(tmp,DATA)};
app.use(cors());app.use(express.json({limit:'2mb'}));app.use('/uploads',express.static(UP));app.use(express.static(path.join(ROOT,'dist')));
app.get('/api/health',(req,res)=>res.json({ok:true,service:'sondfy',time:new Date().toISOString()}));
const secret=process.env.JWT_SECRET||'sondfy-local-dev-secret-change-me';
const tokenFor=u=>jwt.sign({id:u.id},secret,{expiresIn:'30d'});
function auth(req,res,next){const h=req.headers.authorization||'';try{req.user=jwt.verify(h.replace(/^Bearer\s+/i,''),secret);next()}catch{return res.status(401).json({error:'Требуется авторизация'})}}
const safe=u=>({id:u.id,nick:u.nick,email:u.email,bio:u.bio||'',avatar:u.avatar||'',banner:u.banner||'',createdAt:u.createdAt});
app.post('/api/auth/register',async(req,res)=>{const {nick,email,password}=req.body||{};if(!nick||!email||!password||password.length<6)return res.status(400).json({error:'Укажи ник, email и пароль от 6 символов'});const d=read();if(d.users.some(u=>u.email.toLowerCase()===email.toLowerCase()))return res.status(409).json({error:'Этот email уже зарегистрирован'});const u={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),nick:String(nick).slice(0,30),email:String(email).toLowerCase(),password:await bcrypt.hash(password,10),bio:'',avatar:'',banner:'',createdAt:new Date().toISOString()};d.users.push(u);write(d);res.json({token:tokenFor(u),user:safe(u)});});
app.post('/api/auth/login',async(req,res)=>{const {email,password}=req.body||{};const u=read().users.find(x=>x.email===String(email||'').toLowerCase());if(!u||!await bcrypt.compare(password||'',u.password))return res.status(401).json({error:'Неверный email или пароль'});res.json({token:tokenFor(u),user:safe(u)});});
app.get('/api/me',auth,(req,res)=>{const u=read().users.find(x=>x.id===req.user.id);if(!u)return res.status(404).json({error:'Пользователь не найден'});res.json(safe(u));});
const storage=multer.diskStorage({destination:(req,file,cb)=>cb(null,UP),filename:(req,file,cb)=>cb(null,Date.now()+'-'+Math.random().toString(36).slice(2,8)+path.extname(file.originalname).toLowerCase())});
const upload=multer({storage,limits:{fileSize:80*1024*1024},fileFilter:(req,file,cb)=>{const ok=/\.(mp3|wav|ogg|m4a|flac|jpg|jpeg|png|webp)$/i.test(file.originalname);cb(ok?null:new Error('Неподдерживаемый формат'),ok)}});
app.put('/api/profile',auth,upload.fields([{name:'avatar',maxCount:1},{name:'banner',maxCount:1}]),(req,res)=>{const d=read(),u=d.users.find(x=>x.id===req.user.id);if(!u)return res.status(404).json({error:'Пользователь не найден'});const {nick,bio}=req.body;if(nick)u.nick=String(nick).slice(0,30);if(bio!==undefined)u.bio=String(bio).slice(0,300);if(req.files?.avatar)u.avatar='/uploads/'+req.files.avatar[0].filename;if(req.files?.banner)u.banner='/uploads/'+req.files.banner[0].filename;write(d);res.json(safe(u));});
app.get('/api/playlists',auth,(req,res)=>res.json(read().playlists.filter(p=>p.userId===req.user.id)));
app.post('/api/playlists',auth,(req,res)=>{const name=String(req.body.name||'Новый плейлист').slice(0,60);const d=read(),p={id:Date.now().toString(36),userId:req.user.id,name,description:'',tracks:[],createdAt:new Date().toISOString()};d.playlists.push(p);write(d);res.json(p)});
app.put('/api/playlists/:id',auth,(req,res)=>{const d=read(),p=d.playlists.find(x=>x.id===req.params.id&&x.userId===req.user.id);if(!p)return res.status(404).json({error:'Плейлист не найден'});if(req.body.name)p.name=String(req.body.name).slice(0,60);if(req.body.tracks)p.tracks=req.body.tracks;write(d);res.json(p)});
app.delete('/api/playlists/:id',auth,(req,res)=>{const d=read();d.playlists=d.playlists.filter(p=>!(p.id===req.params.id&&p.userId===req.user.id));write(d);res.json({ok:true})});
app.get('/api/favorites',auth,(req,res)=>res.json(read().favorites.filter(f=>f.userId===req.user.id).map(f=>f.track)));
app.post('/api/favorites',auth,(req,res)=>{const track=req.body.track;if(!track?.id)return res.status(400).json({error:'Некорректный трек'});const d=read(),i=d.favorites.findIndex(f=>f.userId===req.user.id&&String(f.track.id)===String(track.id));if(i>=0)d.favorites.splice(i,1);else d.favorites.push({userId:req.user.id,track});write(d);res.json({favorite:i<0})});
app.post('/api/uploads/track',auth,upload.single('audio'),(req,res)=>{if(!req.file)return res.status(400).json({error:'Выбери аудиофайл'});if(!/^audio\//i.test(req.file.mimetype)&&! /\.(mp3|wav|ogg|m4a|flac)$/i.test(req.file.originalname)){fs.unlink(req.file.path,()=>{});return res.status(415).json({error:'Загрузи аудиофайл MP3, WAV, OGG, M4A или FLAC'});}const d=read(),t={id:'local-'+Date.now(),title:String(req.body.title||path.parse(req.file.originalname).name).slice(0,100),artist:req.user.id,artistName:d.users.find(u=>u.id===req.user.id)?.nick||'sondfy user',artwork:'',duration:0,streamUrl:'/uploads/'+req.file.filename,source:'local',userId:req.user.id};d.tracks.push(t);write(d);res.json(t)});
app.get('/api/uploads/tracks',auth,(req,res)=>{const d=read();res.json(d.tracks.filter(t=>t.userId===req.user.id))});

// Social network: friend requests, private messages and photo/music posts.
app.get('/api/social/users',auth,(req,res)=>{const q=String(req.query.q||'').trim().toLowerCase();const d=read();res.json(d.users.filter(u=>u.id!==req.user.id&&(!q||u.nick.toLowerCase().includes(q))).slice(0,30).map(safe));});
app.get('/api/social/friends',auth,(req,res)=>{const d=read();const ids=d.friendships.filter(x=>x.users.includes(req.user.id)).map(x=>x.users.find(id=>id!==req.user.id));res.json(ids.map(id=>d.users.find(u=>u.id===id)).filter(Boolean).map(safe));});
app.get('/api/social/requests',auth,(req,res)=>{const d=read();res.json(d.friendRequests.filter(x=>x.to===req.user.id&&x.status==='pending').map(x=>({...x,from:safe(d.users.find(u=>u.id===x.from))})).filter(x=>x.from));});
app.post('/api/social/requests',auth,(req,res)=>{const to=String(req.body.userId||'');if(!to||to===req.user.id)return res.status(400).json({error:'Выбери другого пользователя'});const d=read();if(!d.users.some(u=>u.id===to))return res.status(404).json({error:'Пользователь не найден'});if(d.friendships.some(x=>x.users.includes(req.user.id)&&x.users.includes(to)))return res.status(409).json({error:'Вы уже друзья'});if(d.friendRequests.some(x=>x.from===req.user.id&&x.to===to&&x.status==='pending'))return res.json({ok:true,exists:true});d.friendRequests.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),from:req.user.id,to,status:'pending',createdAt:new Date().toISOString()});write(d);res.json({ok:true});});
app.post('/api/social/requests/:id/accept',auth,(req,res)=>{const d=read(),r=d.friendRequests.find(x=>x.id===req.params.id&&x.to===req.user.id&&x.status==='pending');if(!r)return res.status(404).json({error:'Заявка не найдена'});r.status='accepted';d.friendships.push({users:[r.from,r.to],createdAt:new Date().toISOString()});write(d);res.json({ok:true});});
app.delete('/api/social/friends/:id',auth,(req,res)=>{const d=read();d.friendships=d.friendships.filter(x=>!(x.users.includes(req.user.id)&&x.users.includes(req.params.id)));write(d);res.json({ok:true});});
app.get('/api/social/messages/:friendId',auth,(req,res)=>{const d=read(),friend=req.params.friendId;const isFriend=d.friendships.some(x=>x.users.includes(req.user.id)&&x.users.includes(friend));if(!isFriend)return res.status(403).json({error:'Добавь пользователя в друзья, чтобы переписываться'});res.json(d.messages.filter(m=>(m.from===req.user.id&&m.to===friend)||(m.from===friend&&m.to===req.user.id)).slice(-150).map(m=>({...m,own:m.from===req.user.id})));});
app.post('/api/social/messages/:friendId',auth,(req,res)=>{const text=String(req.body.text||'').trim(),track=req.body.track||null,friend=req.params.friendId;const d=read();const isFriend=d.friendships.some(x=>x.users.includes(req.user.id)&&x.users.includes(friend));if(!isFriend)return res.status(403).json({error:'Добавь пользователя в друзья'});if(!text&&!track)return res.status(400).json({error:'Напиши сообщение или прикрепи трек'});const m={id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),from:req.user.id,to:friend,text:text.slice(0,1000),track,createdAt:new Date().toISOString()};d.messages.push(m);write(d);res.json({...m,own:true});});
app.get('/api/social/posts',auth,(req,res)=>{const d=read(),friendIds=d.friendships.filter(x=>x.users.includes(req.user.id)).map(x=>x.users.find(id=>id!==req.user.id));const allowed=new Set([req.user.id,...friendIds]);res.json(d.posts.filter(p=>allowed.has(p.userId)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,100).map(p=>({...p,user:safe(d.users.find(u=>u.id===p.userId))})));});
app.post('/api/social/posts',auth,upload.single('photo'),(req,res)=>{const caption=String(req.body.caption||'').slice(0,1000);let track=null;try{track=req.body.track?JSON.parse(req.body.track):null}catch{}if(!req.file&&!caption&&!track)return res.status(400).json({error:'Добавь фото, текст или музыку'});if(req.file&&!/^image\//.test(req.file.mimetype))return res.status(400).json({error:'Для публикации можно загрузить только изображение'});const d=read(),post={id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),userId:req.user.id,caption,photo:req.file?'/uploads/'+req.file.filename:'',track,createdAt:new Date().toISOString()};d.posts.push(post);write(d);res.json({...post,user:safe(d.users.find(u=>u.id===req.user.id))});});

// Same-origin Audius stream proxy: preserves byte ranges so browser seeking works and avoids cross-origin media restrictions.
app.get('/api/music/stream/:id', async (req,res) => {
  const id=String(req.params.id||'');
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(id)) return res.status(400).json({error:'Некорректный ID трека'});
  try {
    const upstreamUrl=new URL(`https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(id)}/stream`);
    upstreamUrl.searchParams.set('app_name','sondfy');
    const headers={};
    if(req.headers.range) headers.Range=req.headers.range;
    if(process.env.AUDIUS_API_KEY) headers['x-api-key']=process.env.AUDIUS_API_KEY;
    const upstream=await fetch(upstreamUrl,{headers,redirect:'follow',signal:AbortSignal.timeout(25000)});
    if(!upstream.ok){
      const status=[400,401,403,404,416,429].includes(upstream.status)?upstream.status:502;
      return res.status(status).json({error:upstream.status===404?'Трек недоступен у музыкального источника':'Музыкальный источник временно недоступен',providerStatus:upstream.status});
    }
    res.status(upstream.status);
    for(const key of ['content-type','content-length','content-range','accept-ranges','last-modified']){
      const value=upstream.headers.get(key); if(value) res.setHeader(key,value);
    }
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Access-Control-Allow-Origin','*');
    if(!upstream.body) return res.end();
    const {Readable}=require('node:stream');
    const stream=Readable.fromWeb(upstream.body);
    stream.on('error',err=>{console.error('Audius stream pipe error:',err.message);if(!res.headersSent)res.status(502);res.end();});
    req.on('close',()=>{if(!res.writableEnded)stream.destroy();});
    stream.pipe(res);
  } catch(err) {
    console.error('Audius stream proxy error:',err.message);
    if(!res.headersSent)res.status(err.name==='TimeoutError'?504:502).json({error:err.name==='TimeoutError'?'Музыкальный источник долго не отвечает':'Не удалось получить аудиопоток'});
    else res.end();
  }
});

// Unified music discovery API. Optional provider credentials are read only on the server.
let spotifyTokenCache={token:'',expires:0};
async function spotifyToken(){
  const id=process.env.SPOTIFY_CLIENT_ID,secret=process.env.SPOTIFY_CLIENT_SECRET;
  if(!id||!secret)return null;
  if(spotifyTokenCache.token&&spotifyTokenCache.expires>Date.now()+60000)return spotifyTokenCache.token;
  const basic=Buffer.from(`${id}:${secret}`).toString('base64');
  const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{Authorization:`Basic ${basic}`,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
  if(!r.ok)throw new Error('Spotify OAuth недоступен');const j=await r.json();spotifyTokenCache={token:j.access_token,expires:Date.now()+j.expires_in*1000};return j.access_token;
}
app.get('/api/music/search',async(req,res)=>{
  const q=String(req.query.q||'').trim();if(!q)return res.json({tracks:[],artists:[],albums:[],sources:[]});
  const limit=Math.min(50,Math.max(1,Number(req.query.limit)||30));
  const result={tracks:[],artists:[],albums:[],sources:[]};
  const jobs=[];
  jobs.push((async()=>{try{const u=new URL('https://discoveryprovider.audius.co/v1/tracks/search');u.searchParams.set('query',q);u.searchParams.set('limit',String(limit));u.searchParams.set('sort_method','relevant');u.searchParams.set('app_name','sondfy');const h=process.env.AUDIUS_API_KEY?{'x-api-key':process.env.AUDIUS_API_KEY}:{};const r=await fetch(u,{headers:h});if(!r.ok)throw 0;const j=await r.json();result.tracks.push(...(j.data||[]).map(t=>({id:String(t.id),title:t.title,artist:t.user?.name||'Неизвестный исполнитель',artistId:t.user?.id,artwork:typeof t.artwork==='string'?t.artwork:(t.artwork?.['480x480']||t.artwork?.['150x150']||t.artwork?.['1000x1000']||t.album_art||''),duration:t.duration||0,streamUrl:`/api/music/stream/${encodeURIComponent(String(t.id))}`,source:'Audius',playable:true})));result.sources.push('Audius')}catch{}})());
  jobs.push((async()=>{try{const token=await spotifyToken();if(!token)return;const u=new URL('https://api.spotify.com/v1/search');u.searchParams.set('q',q);u.searchParams.set('type','track,artist,album');u.searchParams.set('limit',String(Math.min(10,limit)));const r=await fetch(u,{headers:{Authorization:`Bearer ${token}`}});if(!r.ok)throw 0;const j=await r.json();for(const t of j.tracks?.items||[])result.tracks.push({id:`spotify-${t.id}`,title:t.name,artist:t.artists?.map(a=>a.name).join(', '),artwork:t.album?.images?.[0]?.url||'',duration:Math.round(t.duration_ms/1000),streamUrl:null,source:'Spotify',playable:false,externalUrl:t.external_urls?.spotify});for(const a of j.artists?.items||[])result.artists.push({id:a.id,name:a.name,image:a.images?.[0]?.url||'',source:'Spotify',externalUrl:a.external_urls?.spotify});for(const a of j.albums?.items||[])result.albums.push({id:a.id,name:a.name,artist:a.artists?.map(x=>x.name).join(', '),image:a.images?.[0]?.url||'',releaseDate:a.release_date,source:'Spotify',externalUrl:a.external_urls?.spotify});result.sources.push('Spotify')}catch{}})());
  jobs.push((async()=>{try{const u=new URL('https://musicbrainz.org/ws/2/artist/');u.searchParams.set('query',q);u.searchParams.set('fmt','json');u.searchParams.set('limit','8');const r=await fetch(u,{headers:{'User-Agent':'Sondfy/1.0 (music discovery app)'}});if(!r.ok)throw 0;const j=await r.json();for(const a of j.artists||[])result.artists.push({id:a.id,name:a.name,disambiguation:a.disambiguation||'',country:a.country||'',source:'MusicBrainz'});result.sources.push('MusicBrainz')}catch{}})());
  jobs.push((async()=>{try{const key=process.env.SOUNDCLOUD_CLIENT_ID;if(!key)return;const u=new URL('https://api.soundcloud.com/tracks');u.searchParams.set('q',q);u.searchParams.set('limit',String(Math.min(50,limit)));u.searchParams.set('access','playable');u.searchParams.set('client_id',key);const r=await fetch(u);if(!r.ok)throw 0;const j=await r.json();for(const t of j||[]){const playable=!!t.streamable;result.tracks.push({id:`soundcloud-${t.id}`,title:t.title,artist:t.user?.username||'SoundCloud',artwork:(t.artwork_url||'').replace('-large.','-t500x500.'),duration:Math.round((t.duration||0)/1000),streamUrl:playable?`https://api.soundcloud.com/tracks/${t.id}/stream?client_id=${encodeURIComponent(key)}`:null,source:'SoundCloud',playable,externalUrl:t.permalink_url})}result.sources.push('SoundCloud')}catch{}})());
  await Promise.all(jobs);
  // Prefer playable Audius tracks first; remove duplicate title/artist pairs.
  const seen=new Set();result.tracks=result.tracks.filter(t=>{const k=(t.title+'|'+t.artist).toLowerCase();if(seen.has(k))return false;seen.add(k);return true}).slice(0,limit*2);
  res.json(result);
});
app.get('/api/music/trending',async(req,res)=>{try{const u=new URL('https://discoveryprovider.audius.co/v1/tracks/trending');u.searchParams.set('limit',String(Math.min(50,Number(req.query.limit)||30)));u.searchParams.set('app_name','sondfy');const r=await fetch(u,{headers:process.env.AUDIUS_API_KEY?{'x-api-key':process.env.AUDIUS_API_KEY}:{}});if(!r.ok)throw 0;const j=await r.json();res.json((j.data||[]).map(t=>({id:String(t.id),title:t.title,artist:t.user?.name||'Неизвестный исполнитель',artistId:t.user?.id,artwork:typeof t.artwork==='string'?t.artwork:(t.artwork?.['480x480']||t.artwork?.['150x150']||t.artwork?.['1000x1000']||t.album_art||''),duration:t.duration||0,streamUrl:`/api/music/stream/${encodeURIComponent(String(t.id))}`,source:'Audius',playable:true})));}catch{res.status(502).json({error:'Не удалось загрузить музыкальный каталог'})}});

app.use((err,req,res,next)=>res.status(400).json({error:err.message||'Ошибка запроса'}));
app.get('*',(req,res)=>{const index=path.join(ROOT,'dist','index.html');if(fs.existsSync(index))return res.sendFile(index);res.status(404).send('Сначала соберите клиент: npm run build');});
app.listen(PORT,'0.0.0.0',()=>console.log(`sondfy API запущен на порту ${PORT}`));
