import {LanSavedLogin} from './lan-saved-login.js';
import {LanPlayback,type LanPlaybackTools} from './lan-playback.js';
import {createServer,type IncomingMessage,type Server,type ServerResponse} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import {LanCertificates,type LanCertificate} from './lan-certificates.js';
import {certificatePage} from './lan-certificate-page.js';
import {networkInterfaces} from 'node:os';
import {createHash,randomBytes,randomInt,randomUUID,timingSafeEqual,X509Certificate} from 'node:crypto';
import {readFile,open} from 'node:fs/promises';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {gzipSync} from 'node:zlib';
import {albumCatalogHiding,mediaTagAssignments,rawMedia,searchMedia,tagFamilySql,validateTagPath,queryRevision,type LuminaDatabase} from '@lumina/storage';
import {appVersion,lanSavedLoginSchema,lanPlaybackSchema,lanPlaybackSessionSchema,lanQuerySchema,lanPairSchema,lanLoginSchema,lanTagPathSchema,lanPreferencesSchema,type LanPreferences,type LanStatus} from '@lumina/contracts';
import {AccountReader} from './account-reader.js';
import type {LocalSecurity} from './local-security.js';
import {existingDirectoryAlbums} from './directory-album-visibility.js';
import {LivePhotos} from './live-photo.js';

type Grant={id:string;name:string;stamp:string};
type Device={id:string;name:string;address:string;grant:Grant;expiresAt:number;reader:AccountReader;requests:number;method?:'account'|'pair';catalogs?:Map<string,{revision:number;work:Promise<any>}>};
type FileKind='thumbnail'|'preview'|'preview-full'|'video';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const cookieName='lumina_lan';
const mediaDto=(media:any)=>({id:media.id,name:String(media.metadata?.displayName||media.absolutePath?.replaceAll('\\','/').split('/').pop()||''),kind:media.kind,sizeBytes:media.sizeBytes,modifiedAtMs:media.modifiedAtMs,capturedAtMs:media.capturedAtMs??null,width:Number(media.metadata?.width)||null,height:Number(media.metadata?.height)||null,duration:Number(media.metadata?.duration)||null});
export function privateIPv4(address:string){const parts=address.replace(/^::ffff:/u,'').split('.').map(Number);return parts.length===4&&parts.every(part=>Number.isInteger(part)&&part>=0&&part<=255)&&(parts[0]===127||parts[0]===10||parts[0]===192&&parts[1]===168||parts[0]===172&&parts[1]!>=16&&parts[1]!<=31);}
export function lanAddresses(){return Object.entries(networkInterfaces()).flatMap(([name,rows])=>(rows??[]).filter(row=>row.family==='IPv4'&&!row.internal&&privateIPv4(row.address)).map(row=>({name,address:row.address})));}
class HttpError extends Error{constructor(readonly status:number,message:string){super(message);}}
export function byteRange(value:string|undefined,size:number){
 if(!value)return undefined;const match=/^bytes=(\d*)-(\d*)$/u.exec(value);if(!match||!size||!match[1]&&!match[2])throw new HttpError(416,'请求的媒体范围无效');
 const suffix=match[1]==='',start=suffix?Math.max(0,size-Number(match[2])):Number(match[1]),end=suffix||!match[2]?size-1:Math.min(size-1,Number(match[2]));
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)throw new HttpError(416,'请求的媒体范围无效');return {start,end};
}
const mime=(file:string)=>({'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.mp4':'video/mp4','.m4v':'video/mp4','.webm':'video/webm','.mov':'video/quicktime'} as Record<string,string>)[path.extname(file).toLowerCase()];

export class LanSharing{
 private certificates:LanCertificates;private certificate?:LanCertificate;private setupServer?:Server;private setupUrl:string|null=null;
 private server?:Server;private url:string|null=null;private generation=0;private busy=false;
 private pairing?:{code:string;expiresAt:number;grant:Grant;failures:number};
 private devices=new Map<string,Device>();private streams=new Map<ServerResponse,{device:Device;mediaId:string;companionId?:string}>();
 private savedLogin:LanSavedLogin;private livePhotos:LivePhotos;private playback?:LanPlayback;
 private startupError:string|null=null;private restoring=false;
 private timer?:ReturnType<typeof setInterval>;private inFlight=0;
 private timings=new WeakMap<ServerResponse,{start:number;gzip:boolean}>();private assets=new Map<string,{plain:Buffer;gzip:Buffer}>();
 constructor(private db:LuminaDatabase,private security:LocalSecurity,private assetRoot:string,private file:(id:string,kind:FileKind)=>Promise<string>,private unavailable:()=>boolean=()=>false,playback?:LanPlaybackTools){this.savedLogin=new LanSavedLogin(db);this.livePhotos=new LivePhotos(db,()=>{});this.certificates=new LanCertificates(path.join(path.dirname(db.name),'lan-https'));if(playback)this.playback=new LanPlayback(db,playback);}
 private preferences():LanPreferences{
  try{const row=this.db.prepare("SELECT value_json AS value FROM settings WHERE key='lan-view-preferences'").get() as {value:string}|undefined;return lanPreferencesSchema.parse(row?JSON.parse(row.value):{});}catch{return lanPreferencesSchema.parse({});}
 }
 private savePreferences(value:LanPreferences){this.db.prepare("INSERT INTO settings(key,value_json) VALUES('lan-view-preferences',?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json").run(JSON.stringify(value));}
 configure(changes:Partial<LanPreferences>){
  const current=this.preferences(),next=lanPreferencesSchema.parse({...current,...changes});
  if(this.busy||this.restoring)throw new Error('局域网服务正在切换，请稍候');
  if(this.server&&(next.address!==current.address||next.port!==current.port||next.https!==current.https))throw new Error('请先关闭局域网查看，再更改网络地址、端口或 HTTPS');
  // Preferences remain editable if a saved network/account has disappeared;
  // enabling automatic startup requires a currently usable explicit scope.
  if(changes.autoStart===true){this.assertAddress(next.address);this.grant(next.accountId);}
  if(changes.accountId!==undefined&&next.accountId)this.grant(next.accountId);
  this.savePreferences(next);if(next.accountId!==current.accountId)this.pairing=undefined;this.startupError=null;return this.status();
 }
 private assertAddress(address:string){if(!['127.0.0.1',...lanAddresses().map(row=>row.address)].includes(address))throw new Error('上次选择的网络地址当前不可用，请重新选择本机局域网地址');}
 async restore(){
  const preferences=this.preferences();if(!preferences.autoStart||this.restoring||this.server||this.busy)return;
  const generation=this.generation;this.restoring=true;this.startupError=null;
  try{this.assertAddress(preferences.address);this.grant(preferences.accountId);await this.start(preferences.address,preferences.port);}
  catch(error){if(this.db.open&&generation===this.generation)this.startupError=(error as Error).message;}
  finally{this.restoring=false;}
 }
 private grant(id:string):Grant{
  if(id==='local'){if(this.security.enabled())throw new Error('请选择要授权的账号');return {id,name:'本机图库',stamp:'local'};}
  if(!this.security.enabled())throw new Error('账号登录已关闭，请重新选择授权范围');
  const row=this.db.prepare('SELECT id,display_name AS name,auth_version AS auth,policy_version AS policy FROM accounts WHERE id=? AND enabled=1').get(id) as {id:string;name:string;auth:number;policy:number}|undefined;
  if(!row)throw new Error('授权账号不存在或已停用');return {id:row.id,name:row.name,stamp:`${row.auth}:${row.policy}`};
 }
 private valid(device:Device){try{return !this.unavailable()&&device.expiresAt>Date.now()&&this.grant(device.grant.id).stamp===device.grant.stamp;}catch{return false;}}
 private revoke(token:string){const device=this.devices.get(token);if(!device)return;this.devices.delete(token);this.playback?.revoke(device.id);for(const [response,stream] of this.streams)if(stream.device===device)response.destroy();device.reader.close();}
 revalidate(){if(!this.db.open)return;this.playback?.revalidate((deviceId,id)=>{const device=[...this.devices.values()].find(value=>value.id===deviceId);try{return Boolean(device&&this.valid(device)&&device.reader.visible(id));}catch{return false;}});for(const [token,device] of this.devices)if(!this.valid(device))this.revoke(token);for(const [response,stream] of this.streams)try{if(!stream.device.reader.db.open||!stream.device.reader.visible(stream.mediaId)||stream.companionId&&!stream.device.reader.visible(stream.companionId))response.destroy();}catch{response.destroy();}}
 status():LanStatus{
  this.revalidate();if(this.pairing&&this.pairing.expiresAt<=Date.now())this.pairing=undefined;
  const accounts=this.security.enabled()?(this.db.prepare('SELECT id,display_name AS name FROM accounts WHERE enabled=1 ORDER BY display_name').all() as {id:string;name:string}[]):[{id:'local',name:'本机图库'}];
  return {running:Boolean(this.server),starting:this.busy||this.restoring,startupError:this.startupError,preferences:this.preferences(),url:this.url,certificate:this.certificate?{fingerprint:this.certificate.fingerprint,expiresAt:this.certificate.expiresAt,setupUrl:this.setupUrl}:null,addresses:lanAddresses(),pairing:this.pairing?{code:this.pairing.code,expiresAt:this.pairing.expiresAt,accountName:this.pairing.grant.name}:null,devices:[...this.devices.values()].map(device=>({id:device.id,name:device.name,address:device.address,accountName:device.grant.name,expiresAt:device.expiresAt})),accounts};
 }
 pair(accountId:string){if(!this.server)throw new Error('请先开启局域网查看');const grant=this.grant(accountId);this.savePreferences({...this.preferences(),accountId});this.pairing={code:String(randomInt(0,1000000)).padStart(6,'0'),expiresAt:Date.now()+5*60000,grant,failures:0};return this.status();}
 async start(address:string,port:number,https=this.preferences().https){
  if(this.busy||this.server)throw new Error('局域网服务已开启或正在切换');this.assertAddress(address);
  const generation=this.generation;this.busy=true;let server:Server|undefined;
  try{
   await readFile(path.join(this.assetRoot,'index.html'));
   const material=https?await this.certificates.prepare(address):undefined;
   if(generation!==this.generation)throw new Error('局域网服务已取消');
   server=material?createHttpsServer({key:material.key,cert:material.certificate,minVersion:'TLSv1.2'},(request,response)=>{void this.request(request,response);}):createServer((request,response)=>{void this.request(request,response);});
   server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxConnections=32;
   await new Promise<void>((resolve,reject)=>{server!.once('error',reject);server!.listen(port,address,()=>{server!.removeListener('error',reject);resolve();});});
   if(generation!==this.generation)throw new Error('局域网服务已取消');
   const info=server.address() as {port:number};this.url=`${https?'https':'http'}://${address}:${info.port}`;
   if(material)await this.startCertificateSetup(address,material);
   if(generation!==this.generation)throw new Error('局域网服务已取消');
   this.savePreferences({...this.preferences(),address,port:info.port,https});this.server=server;this.certificate=material;this.generation++;this.startupError=null;this.timer=setInterval(()=>this.revalidate(),1000);this.timer.unref();return this.status();
  }catch(error){server?.closeAllConnections();server?.close();this.setupServer?.closeAllConnections();this.setupServer?.close();this.setupServer=undefined;this.setupUrl=null;this.url=null;if((error as NodeJS.ErrnoException).code==='EADDRINUSE')throw new Error('端口已被占用，请更换端口');if((error as Error).message.includes('HTTPS')||(error as Error).message.includes('局域网服务已取消'))throw error;throw new Error('局域网服务启动失败，请检查网络地址和端口');}finally{this.busy=false;}
 }
 private async startCertificateSetup(address:string,material:LanCertificate){
  const token=randomBytes(24).toString('hex'),route='/setup/'+token,certificate=new X509Certificate(material.ca).raw,url=this.url!;
  const server=createServer((request,response)=>{
   response.setHeader('Cache-Control','no-store');response.setHeader('X-Content-Type-Options','nosniff');response.setHeader('Referrer-Policy','no-referrer');response.setHeader('X-Frame-Options','DENY');response.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
   const host=`${address}:${(server.address() as {port:number})?.port}`;
   if(!privateIPv4(request.socket.remoteAddress??'')||request.headers.host!==host||request.headers.origin&&request.headers.origin!==`http://${host}`){response.writeHead(403);response.end();return;}
   if(request.method!=='GET'&&request.method!=='HEAD'){response.writeHead(405);response.end();return;}
   const pathname=new URL(request.url??'/',`http://${host}`).pathname;
   if(pathname===route+'/Lumina-LAN-CA.cer'){response.writeHead(200,{'Content-Type':'application/x-x509-ca-cert','Content-Disposition':'attachment; filename="Lumina-LAN-CA.cer"','Content-Length':certificate.length});response.end(request.method==='HEAD'?undefined:certificate);return;}
   if(pathname!==route){response.writeHead(404);response.end();return;}
   const html=Buffer.from(certificatePage(url,route+'/Lumina-LAN-CA.cer',material.fingerprint,request.headers['accept-language']??''));response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':html.length});response.end(request.method==='HEAD'?undefined:html);
  });
  server.requestTimeout=10000;server.headersTimeout=8000;server.keepAliveTimeout=3000;server.maxConnections=8;
  this.setupServer=server;await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,address,()=>{server.removeListener('error',reject);resolve();});});this.setupUrl=`http://${address}:${(server.address() as {port:number}).port}${route}`;
 }
 close(){this.generation++;this.startupError=null;this.pairing=undefined;clearInterval(this.timer);for(const token of this.devices.keys())this.revoke(token);this.server?.closeAllConnections();this.server?.close();this.server=undefined;this.setupServer?.closeAllConnections();this.setupServer?.close();this.setupServer=undefined;this.setupUrl=null;this.url=null;this.certificate=undefined;this.livePhotos.clear();this.playback?.close();}
 control(input:any){switch(input.type){case 'lan.status':return this.status();case 'lan.configure':{const {type,...changes}=input;return this.configure(changes);}case 'lan.start':if(input.accountId){this.grant(input.accountId);this.savePreferences({...this.preferences(),accountId:input.accountId});}return this.start(input.address,input.port,input.https);case 'lan.stop':this.close();return this.status();case 'lan.certificate':if(!this.certificate)throw new Error('请先开启 HTTPS 局域网查看');return {certificate:new X509Certificate(this.certificate.ca).raw.toString('base64'),fingerprint:this.certificate.fingerprint};case 'lan.pair':return this.pair(input.accountId);case 'lan.revoke':for(const [token,device] of this.devices)if(device.id===input.id)this.revoke(token);return this.status();}}
 private savedCredential(request:IncomingMessage){
  if(!this.url?.startsWith('https:')||!this.security.enabled())return undefined;const saved=this.savedLogin.read(request.headers.cookie);if(!saved)return undefined;
  try{if(this.grant(saved.accountId).stamp===saved.stamp)return saved;}catch{}this.savedLogin.forget(request.headers.cookie);return undefined;
 }
 private openAccount(request:IncomingMessage,response:ServerResponse,grant:Grant,name:string){
  this.revalidate();const oldToken=/(?:^|;\s*)lumina_lan=([a-f0-9]{64})(?:;|$)/u.exec(request.headers.cookie??'')?.[1];if(this.devices.size-(oldToken&&this.devices.has(hash(oldToken))?1:0)>=8)throw new HttpError(409,'已连接 8 台设备，请先在电脑上断开旧设备');
  // Replacing this browser's old session never leaves an extra device slot.
  const previous=/(?:^|;\s*)lumina_lan=([a-f0-9]{64})(?:;|$)/u.exec(request.headers.cookie??'')?.[1];if(previous)this.revoke(hash(previous));
  const token=randomBytes(32).toString('hex'),reader=new AccountReader(this.db,grant.id,{publicOnly:true}),device:Device={id:randomUUID(),name,address:request.socket.remoteAddress??'',grant,expiresAt:Date.now()+8*3600000,reader,requests:0,method:'account'};this.devices.set(hash(token),device);response.setHeader('Set-Cookie',`${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${this.url?.startsWith('https:')?'; Secure':''}`);return {accountName:grant.name,expiresAt:device.expiresAt,method:'account' as const};
 }
 private timing(response:ServerResponse){const value=this.timings.get(response);if(value)response.setHeader('Server-Timing',`app;dur=${(performance.now()-value.start).toFixed(1)}`);}
 private json(response:ServerResponse,status:number,value:unknown){
  let bytes=Buffer.from(JSON.stringify(value));const timing=this.timings.get(response);
  if(timing?.gzip&&bytes.length>2048){const compressed=gzipSync(bytes,{level:1});if(compressed.length<bytes.length){bytes=compressed;response.setHeader('Content-Encoding','gzip');}}
  response.setHeader('Vary','Accept-Encoding');response.setHeader('Content-Length',bytes.length);this.timing(response);response.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});response.end(bytes);
 }
 private async catalog<T>(device:Device,key:string,read:()=>T|Promise<T>):Promise<T>{
  const revision=queryRevision(this.db),catalogs=device.catalogs??=new Map(),cached=catalogs.get(key);
  if(cached?.revision===revision)return cached.work;
  const work=Promise.resolve().then(read);catalogs.set(key,{revision,work});
  try{return await work;}catch(error){if(catalogs.get(key)?.work===work)catalogs.delete(key);throw error;}
 }
 private tags(reader:AccountReader,counts=true){
  // The mobile tree needs edges, not every possible root-to-leaf path, aliases,
  // colors and edit metadata. Avoid expanding a shared tag graph into all paths.
  const db=reader.db,parents=new Map<string,string[]>();
  for(const row of db.prepare('SELECT parent_id AS parent,child_id AS child FROM tag_edges ORDER BY parent_id').all() as {parent:string;child:string}[])parents.set(row.child,[...(parents.get(row.child)??[]),row.parent]);
  if(!counts){const rows=db.prepare('SELECT id,name,english_name AS englishName,root_reference AS rootReference FROM tags ORDER BY name COLLATE NOCASE,id').all() as {id:string;name:string;englishName:string;rootReference:number}[];return {items:rows.map(row=>({...row,parentIds:parents.get(row.id)??[],rootReference:Boolean(row.rootReference)}))};}
  const rows=db.prepare(`SELECT t.id,t.name,t.english_name AS englishName,t.root_reference AS rootReference,COALESCE(counts.total,0) AS count FROM tags t LEFT JOIN (
   SELECT mt.tag_id AS tagId,COUNT(DISTINCT mt.media_id) AS total FROM (
    SELECT media_id,tag_id FROM media_tags UNION SELECT mt.media_id,f.ancestor AS tag_id FROM media_tags mt LEFT JOIN media_tag_origins o ON o.media_id=mt.media_id AND o.tag_id=mt.tag_id JOIN (${tagFamilySql}) f ON f.id=mt.tag_id WHERE COALESCE(o.source,'user')<>'ancestor'
   ) mt GROUP BY mt.tag_id
  ) counts ON counts.tagId=t.id ORDER BY t.name COLLATE NOCASE,t.id`).all() as {id:string;name:string;englishName:string;rootReference:number;count:number}[];
  return {items:rows.map(row=>({...row,parentIds:parents.get(row.id)??[],rootReference:Boolean(row.rootReference)}))};
 }
 private async body(request:IncomingMessage){if(!request.headers['content-type']?.startsWith('application/json'))throw new HttpError(415,'请使用正确的请求格式');let size=0;const chunks:Buffer[]=[];for await(const chunk of request){size+=chunk.length;if(size>2048)throw new HttpError(413,'请求内容过大');chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new HttpError(400,'请求内容无效');}}
 private session(request:IncomingMessage){const token=/(?:^|;\s*)lumina_lan=([a-f0-9]{64})(?:;|$)/u.exec(request.headers.cookie??'')?.[1],device=token?this.devices.get(hash(token)):undefined;if(!device||!this.valid(device)){if(token)this.revoke(hash(token));throw new HttpError(401,'连接已失效，请在电脑上重新获取配对码');}return {device,token:hash(token!)};}
 private async request(request:IncomingMessage,response:ServerResponse){
  const generation=this.generation;let device:Device|undefined;this.timings.set(response,{start:performance.now(),gzip:/\bgzip\b/u.test(request.headers['accept-encoding']??'')});
  response.setHeader('Cache-Control','no-store');response.setHeader('X-Content-Type-Options','nosniff');response.setHeader('Referrer-Policy','no-referrer');response.setHeader('X-Frame-Options','DENY');response.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  this.inFlight++;
  try{
   if(this.inFlight>24)throw new HttpError(429,'请求较多，请稍后重试');
   if(!this.url||!privateIPv4(request.socket.remoteAddress??'')||request.headers.host!==new URL(this.url).host)throw new HttpError(403,'仅允许通过本机局域网地址访问');
   if(this.unavailable())throw new HttpError(503,'电脑正在维护图库，请稍后重新连接');
   const url=new URL(request.url??'/',this.url),method=request.method??'GET';
   if(!['GET','HEAD','POST'].includes(method))throw new HttpError(405,'手机查看端不支持此操作');
   if(request.headers.origin&&request.headers.origin!==this.url||method==='POST'&&request.headers.origin!==this.url)throw new HttpError(403,'请求来源无效');
   // Public certificate onboarding must work before pairing or account login.
   // Only the public CA is exposed; keys and library data remain inaccessible.
   if((method==='GET'||method==='HEAD')&&(url.pathname==='/api/https-setup'||url.pathname==='/Lumina-LAN-CA.cer')){
    if(!this.certificate||!this.url.startsWith('https:'))throw new HttpError(404,'请先开启 HTTPS 局域网查看');
    if(url.pathname==='/api/https-setup'){this.json(response,200,{fingerprint:this.certificate.fingerprint,setupUrl:this.setupUrl,downloadPath:'/Lumina-LAN-CA.cer'});return;}
    const bytes=new X509Certificate(this.certificate.ca).raw;response.writeHead(200,{'Content-Type':'application/x-x509-ca-cert','Content-Disposition':'attachment; filename="Lumina-LAN-CA.cer"','Content-Length':bytes.length});response.end(method==='HEAD'?undefined:bytes);return;
   }
   if(url.pathname==='/api/login-options'&&method==='GET'){
    const saved=this.savedCredential(request);this.json(response,200,{rememberAvailable:this.url.startsWith('https:'),saved:saved?{username:saved.username,autoLogin:saved.autoLogin,expiresAt:saved.expiresAt}:null});return;
   }
   if(method==='POST'&&url.pathname==='/api/logout'){this.savedLogin.disableAuto(request.headers.cookie);const token=/(?:^|;\s*)lumina_lan=([a-f0-9]{64})(?:;|$)/u.exec(request.headers.cookie??'')?.[1];if(token)this.revoke(hash(token));response.setHeader('Set-Cookie',`${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${this.url?.startsWith('https:')?'; Secure':''}`);this.json(response,200,{ok:true});return;}
   if(url.pathname==='/api/forget-login'&&method==='POST'){response.setHeader('Set-Cookie',this.savedLogin.forget(request.headers.cookie));this.json(response,200,{ok:true});return;}
   if(url.pathname==='/api/login-saved'&&method==='POST'){
    const input=lanSavedLoginSchema.parse(await this.body(request)),saved=this.savedCredential(request);if(!saved||input.automatic&&!saved.autoLogin)throw new HttpError(401,'已保存的登录已失效，请重新输入密码');
    const grant=this.grant(saved.accountId);const result=this.openAccount(request,response,grant,input.name);if(!input.automatic)this.db.prepare('UPDATE lan_saved_logins SET auto_login=? WHERE token_hash=?').run(Number(input.autoLogin),saved.hash);this.json(response,200,result);return;
   }
   // Does not touch the library, account catalog, media cache or filesystem.
   if(method==='GET'&&url.pathname==='/api/ping'){this.json(response,200,{ok:true});return;}
   if(method==='POST'&&(url.pathname==='/api/pair'||url.pathname==='/api/login')){
    const pairLogin=url.pathname==='/api/pair',data=pairLogin?lanPairSchema.parse(await this.body(request)):lanLoginSchema.parse(await this.body(request));let grant:Grant;
    if(pairLogin){
     const pairingData=lanPairSchema.parse(data);
     const pair=this.pairing;if(!pair||pair.expiresAt<=Date.now()||pair.failures>=5)throw new HttpError(401,'配对码已失效，请在电脑上重新生成');
     if(!timingSafeEqual(Buffer.from(pairingData.code),Buffer.from(pair.code))){pair.failures++;if(pair.failures>=5)this.pairing=undefined;throw new HttpError(401,'配对码不正确');}
     if(this.grant(pair.grant.id).stamp!==pair.grant.stamp){this.pairing=undefined;throw new HttpError(401,'账号权限已变化，请重新生成配对码');}grant=pair.grant;
     this.revalidate();const oldToken=/(?:^|;\s*)lumina_lan=([a-f0-9]{64})(?:;|$)/u.exec(request.headers.cookie??'')?.[1];if(this.devices.size-(oldToken&&this.devices.has(hash(oldToken))?1:0)>=8)throw new HttpError(409,'已连接 8 台设备，请先在电脑上断开旧设备');
     const token=randomBytes(32).toString('hex'),reader=new AccountReader(this.db,grant.id,{publicOnly:true});device={id:randomUUID(),name:pairingData.name,address:request.socket.remoteAddress??'',grant,expiresAt:Date.now()+8*3600000,reader,requests:0};this.devices.set(hash(token),device);this.pairing=undefined;response.setHeader('Set-Cookie',`${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${this.url?.startsWith('https:')?'; Secure':''}`);this.json(response,200,{accountName:device.grant.name,expiresAt:device.expiresAt});return;
    }else{
     if(!this.security.enabled())throw new HttpError(403,'此设备未启用账号密码登录，请在电脑上使用配对码');
     const loginData=lanLoginSchema.parse(data);let account;try{account=await this.security.authenticateLan(loginData.username,loginData.password);}catch(error){const message=(error as Error).message;throw new HttpError(message.includes('5分钟')?429:401,message);}grant=this.grant(account.id);
     if((loginData.rememberPassword||loginData.autoLogin)&&!this.url.startsWith('https:'))throw new HttpError(400,'记住密码和自动登录需要可信 HTTPS 连接');
     const result=this.openAccount(request,response,grant,loginData.name),cookies=response.getHeader('Set-Cookie') as string;
     const saved=loginData.rememberPassword||loginData.autoLogin?this.savedLogin.save(request.headers.cookie,grant.id,grant.stamp,account.username,loginData.autoLogin):this.savedLogin.forget(request.headers.cookie);response.setHeader('Set-Cookie',[cookies,saved]);this.json(response,200,result);return;
    }
   }
   if(url.pathname.startsWith('/api/')){
    const session=this.session(request);device=session.device;if(++device.requests>16)throw new HttpError(429,'正在加载其他内容，请稍后重试');
    const playbackRoute=/^\/api\/media\/([a-zA-Z0-9_-]{1,128})\/(playback|playback-status)$/u.exec(url.pathname);
    if(playbackRoute){
     const id=playbackRoute[1]!,reader=device.reader;reader.refresh();if(!reader.visible(id))throw new HttpError(404,'媒体不存在或当前账号无权查看');if(rawMedia(reader.db,id)?.kind!=='video')throw new HttpError(415,'媒体类型不支持此预览');if(!this.playback)throw new HttpError(503,'兼容播放暂不可用');
     if(method==='POST'&&playbackRoute[2]==='playback'){
      const data=lanPlaybackSchema.parse(await this.body(request));reader.refresh();if(generation!==this.generation||!this.valid(device)||!reader.visible(id))throw new HttpError(401,'媒体权限或连接已变化');
      const value=data.action==='prepare'?this.playback.prepare(device.id,id,data.session):this.playback.pause(device.id,id,data.session);this.json(response,200,value);return;
     }
     if(method!=='GET'&&method!=='HEAD')throw new HttpError(405,'手机端当前仅支持查看');if([...url.searchParams.keys()].some(key=>key!=='session'))throw new HttpError(400,'查询信息无效');const viewer=lanPlaybackSessionSchema.parse(url.searchParams.get('session'));
     if(playbackRoute[2]==='playback-status'){const state=this.playback.status(device.id,id,viewer);if(!state)throw new HttpError(404,'视频准备已结束，请重新打开');this.json(response,200,state);return;}
     const file=await this.playback.file(device.id,id,viewer);if(!file)throw new HttpError(409,'兼容视频尚未就绪，请稍后重试');reader.refresh();if(generation!==this.generation||!this.valid(device)||!reader.visible(id))throw new HttpError(401,'媒体权限或连接已变化');await this.sendFile(request,response,file,device,id);return;
    }
    if(method!=='GET'&&method!=='HEAD')throw new HttpError(405,'手机端当前仅支持查看');
    if(url.pathname==='/api/server-info'){this.json(response,200,{name:'Lumina',version:appVersion,access:'view-only'});return;}
    const reader=device.reader;reader.refresh();
    if(url.pathname==='/api/session'){this.json(response,200,{accountName:device.grant.name,expiresAt:device.expiresAt,method:device.method??'pair'});return;}
    if(url.pathname==='/api/media'){
     const query=lanQuerySchema.parse(Object.fromEntries(url.searchParams));if(query.albumId&&!reader.albumVisible(query.albumId))throw new HttpError(404,'相册不存在或当前账号无权查看');
     const tagPath=query.tagPath?lanTagPathSchema.parse(JSON.parse(query.tagPath)):undefined;if(tagPath)validateTagPath(reader.db,tagPath.at(-1)!,tagPath);
     const rows=searchMedia(reader.db,query.query,{...query,liveOnly:query.liveOnly==='true',collapseLive:true,limit:61,...tagPath?{tagFilters:[{tagId:tagPath.at(-1)!,pathIds:tagPath}]}:{}});this.json(response,200,{items:rows.slice(0,60).map(mediaDto),hasMore:rows.length>60,nextOffset:query.offset+Math.min(rows.length,60)});return;
    }
    if(url.pathname==='/api/albums'){
     const revision=queryRevision(this.db),result=await this.catalog(device,'albums',async()=>{
     const albums=await existingDirectoryAlbums(this.db,await reader.albums());if(!this.valid(session.device)||generation!==this.generation)throw new HttpError(401,'连接已失效');reader.refresh();
     const visible=albumCatalogHiding(reader.db,albums).filter(album=>!album.hiddenByVisibility&&reader.albumVisible(album.id)),ids=new Set(visible.map(album=>album.id)),childCounts=new Map<string,number>();for(const album of visible)if(album.parentId)childCounts.set(album.parentId,(childCounts.get(album.parentId)??0)+1);return {items:visible.map(album=>({id:album.id,name:album.name,parentId:ids.has(album.parentId)?album.parentId:null,kind:album.kind,mediaCount:album.mediaCount,childCount:childCounts.get(album.id)??0,coverId:album.cover&&reader.visible(album.cover.id)?album.cover.id:null}))};});
     if(!this.valid(device)||generation!==this.generation)throw new HttpError(401,'连接已失效');if(queryRevision(this.db)!==revision)throw new HttpError(409,'图库内容已变化，请重试');this.json(response,200,result);return;
    }
    if(url.pathname==='/api/tags'){if([...url.searchParams.keys()].some(key=>key!=='counts')||url.searchParams.has('counts')&&!['0','1'].includes(url.searchParams.get('counts')!))throw new HttpError(400,'查询信息无效');const counts=url.searchParams.get('counts')!=='0',revision=queryRevision(this.db),result=await this.catalog(device,counts?'tags':'tags-tree',()=>this.tags(reader,counts));if(!this.valid(device)||generation!==this.generation)throw new HttpError(401,'连接已失效');if(queryRevision(this.db)!==revision)throw new HttpError(409,'图库内容已变化，请重试');this.json(response,200,result);return;}
    const mediaRoute=/^\/api\/media\/([a-zA-Z0-9_-]{1,128})\/(thumbnail|preview|preview-full|video|details|live-info|live)$/u.exec(url.pathname);
    if(mediaRoute){const id=mediaRoute[1]!,kind=mediaRoute[2]!;if(!reader.visible(id))throw new HttpError(404,'媒体不存在或当前账号无权查看');
     if(kind==='live-info'||kind==='live'){
      const clip=await this.livePhotos.read(id);
      if(generation!==this.generation||!this.valid(device)||!reader.visible(id))throw new HttpError(401,'媒体权限或连接已变化');
      const allowed=clip&&(!clip.videoId||reader.visible(clip.videoId));
      if(kind==='live-info'){this.json(response,200,{live:Boolean(allowed),...allowed&&clip?.videoId?{companionId:clip.videoId}:{}});return;}
      if(!allowed||!clip)throw new HttpError(404,'没有可播放的实况片段');
      await this.sendFile(request,response,clip.absolutePath,device,id,{offset:clip.offset,length:clip.length,companionId:clip.videoId});return;
     }
     if(kind==='details'){const media=rawMedia(reader.db,id);this.json(response,200,{...mediaDto(media),tags:mediaTagAssignments(reader.db,[id]).filter(tag=>!tag.coveredByDescendants).map(tag=>({name:tag.path,pathIds:tag.pathIds}))});return;}
     const media=rawMedia(reader.db,id)!;if(kind==='video'&&media.kind!=='video'||(kind==='preview'||kind==='preview-full')&&media.kind!=='photo')throw new HttpError(415,'媒体类型不支持此预览');
     if(kind==='video'&&!['.mp4','.webm','.m4v','.mov'].includes(path.extname(media.absolutePath).toLowerCase()))throw new HttpError(415,'此视频格式建议在电脑上使用其他播放器打开');
     const file=await this.file(id,kind as FileKind);if(generation!==this.generation||!this.valid(device)||!reader.visible(id))throw new HttpError(401,'媒体权限或连接已变化');await this.sendFile(request,response,file,device,id);return;
    }
    throw new HttpError(404,'没有找到此内容');
   }
   if(method==='POST')throw new HttpError(405,'此页面不支持提交');
   const publicFiles:Record<string,string>={'/':'index.html','/app.js':'app.js','/app.css':'app.css','/manifest.webmanifest':'manifest.webmanifest','/icons/app-180.png':'icons/app-180.png','/icons/app-192.png':'icons/app-192.png','/icons/app-512.png':'icons/app-512.png','/icons/app-maskable-512.png':'icons/app-maskable-512.png'};const file=publicFiles[url.pathname];if(!file)throw new HttpError(404,'没有找到此页面');
   let asset=this.assets.get(file);if(!asset){const plain=await readFile(path.join(this.assetRoot,file));asset={plain,gzip:gzipSync(plain,{level:3})};this.assets.set(file,asset);}const compressed=this.timings.get(response)?.gzip&&asset.gzip.length<asset.plain.length,bytes=compressed?asset.gzip:asset.plain;if(compressed)response.setHeader('Content-Encoding','gzip');response.setHeader('Vary','Accept-Encoding');response.setHeader('Content-Length',bytes.length);this.timing(response);response.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'text/javascript; charset=utf-8':file.endsWith('.webmanifest')?'application/manifest+json; charset=utf-8':file.endsWith('.png')?'image/png':'text/css; charset=utf-8');response.end(method==='HEAD'?undefined:bytes);
  }catch(error){if(response.headersSent){response.destroy();}else{const status=error instanceof HttpError?error.status:(error as Error).name==='ZodError'||error instanceof SyntaxError?400:500;this.json(response,status,{error:status===500?'暂时无法加载，请稍后重试':status===400?'查询或配对信息无效':(error as Error).message});}}
  finally{this.inFlight--;if(device)device.requests=Math.max(0,device.requests-1);}
 }
 private async sendFile(request:IncomingMessage,response:ServerResponse,file:string,device:Device,id:string,clip?:{offset:number;length:number;companionId?:string}){
  const handle=await open(file,'r');try{const info=await handle.stat();if(!info.isFile())throw new HttpError(404,'媒体文件不可用');const contentType=clip?'video/mp4':mime(file);if(!contentType)throw new HttpError(415,'浏览器无法预览此格式');const size=clip?.length??info.size,offset=clip?.offset??0;
   if(offset<0||size<=0||offset+size>info.size)throw new HttpError(404,'实况片段已变化，请刷新后重试');
   let range;try{range=byteRange(request.headers.range,size);}catch(error){response.setHeader('Content-Range',`bytes */${size}`);throw error;}
   const etag=`"${hash(`${path.basename(file)}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`)}"`;
   this.timing(response);response.setHeader('ETag',etag);if(!clip&&!request.headers.range&&request.headers['if-none-match']===etag){response.writeHead(304);response.end();return;}
   response.setHeader('Content-Type',contentType);response.setHeader('Accept-Ranges','bytes');response.setHeader('Content-Length',range?range.end-range.start+1:size);if(range){response.statusCode=206;response.setHeader('Content-Range',`bytes ${range.start}-${range.end}/${size}`);}if(request.method==='HEAD'){response.end();return;}
   this.streams.set(response,{device,mediaId:id,companionId:clip?.companionId});try{await pipeline(handle.createReadStream({start:offset+(range?.start??0),end:offset+(range?.end??size-1),autoClose:false}),response);}finally{this.streams.delete(response);}
  }finally{await handle.close();}
 }
}
