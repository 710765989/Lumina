import {createServer,type Server,type IncomingMessage,type ServerResponse} from 'node:http';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {publicAccessPreferencesSchema,type PublicAccessPreferences,type PublicAccessStatus} from '@lumina/contracts';
import type {LuminaDatabase} from '@lumina/storage';
export type PublicRequestContext={origin:string;public:true;scope:string;current:()=>boolean;allowEdits:boolean;allowUploads:boolean;allowShares:boolean};
const digest=(value:string)=>createHash('sha256').update(value).digest();
/** A separate loopback listener. Forwarded headers never establish trust. The
 * TLS terminator must overwrite Host and the 256-bit proxy credential. */
export class PublicAccess{
 private server?:Server;private starting=false;private generation=0;private startupError:string|null=null;private timer?:ReturnType<typeof setInterval>;
 private failedKeys=0;private keyWindow=0;private authCount=0;private authWindow=0;private authBusy=false;
 constructor(private db:LuminaDatabase,private accountsEnabled:()=>boolean,private handler:(request:IncomingMessage,response:ServerResponse,context:PublicRequestContext)=>Promise<void>,private revoked:()=>void,
  private refreshDevices:()=>PublicAccessStatus['devices']){}
 get running(){return Boolean(this.server);}
 private save(value:PublicAccessPreferences){
  this.db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('public-access-preferences',?)").run(JSON.stringify(value));
 }
 accountChanged(){
  if(this.accountsEnabled())return;
  if(this.running||this.starting)this.shutdown();
  const preferences=this.saved();
  if(preferences.autoStart)this.save({...preferences,autoStart:false});
 }
 private saved(){try{return publicAccessPreferencesSchema.parse(JSON.parse((this.db.prepare("SELECT value_json AS value FROM settings WHERE key='public-access-preferences'").get() as {value:string}|undefined)?.value??'{}'));}catch{return publicAccessPreferencesSchema.parse({});}}
 private secretHash(){const stored=(this.db.prepare("SELECT CASE WHEN json_valid(value_json) THEN json_extract(value_json,'$') END AS value FROM settings WHERE key='public-access-proxy-hash'").get() as {value:string}|undefined)?.value;return stored&&/^[a-f0-9]{64}$/u.test(stored)?stored:undefined;}
 status():PublicAccessStatus{const port=(this.server?.address() as {port:number}|null)?.port;return {devices:this.refreshDevices(),running:Boolean(this.server),starting:this.starting,startupError:this.startupError,hasSecret:Boolean(this.secretHash()),accountsEnabled:this.accountsEnabled(),preferences:this.saved(),backendUrl:port?`http://127.0.0.1:${port}`:null};}
 configure(changes:Partial<PublicAccessPreferences>){if(this.server||this.starting)throw Error('请先关闭公网访问，再修改设置');const value=publicAccessPreferencesSchema.parse({...this.saved(),...changes});if(value.autoStart)this.assertReady(value);this.save(value);this.startupError=null;return this.status();}
 rotate(){if(this.server||this.starting)throw Error('请先关闭公网访问，再更换代理密钥');const secret=randomBytes(32).toString('hex');this.db.prepare("INSERT OR REPLACE INTO settings(key,value_json) VALUES('public-access-proxy-hash',?)").run(JSON.stringify(digest(secret).toString('hex')));this.revoked();this.failedKeys=0;return {status:this.status(),secret};}
 private assertReady(value:PublicAccessPreferences){if(!this.accountsEnabled())throw Error('公网访问需要先启用账号登录');if(!value.origin)throw Error('请先设置 HTTPS 公网域名');if(!this.secretHash())throw Error('请先生成代理密钥并配置反向代理');}
 async start(){if(this.server||this.starting)throw Error('公网访问已开启或正在切换');const preferences=this.saved();this.assertReady(preferences);this.starting=true;const generation=++this.generation;
  const expected=Buffer.from(this.secretHash()!,'hex');
  const context:PublicRequestContext={...preferences,public:true,scope:digest(preferences.origin+':'+expected.toString('hex')).toString('hex'),current:()=>generation===this.generation&&this.running&&this.db.open&&this.accountsEnabled()};
  let server:Server|undefined;
  try{server=createServer((request,response)=>{void this.request(request,response,context,expected).catch(()=>response.destroy());});server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxConnections=32;server.maxHeadersCount=64;
   await new Promise<void>((resolve,reject)=>{server!.once('error',reject);server!.listen(preferences.port,'127.0.0.1',()=>{server!.removeListener('error',reject);resolve();});});
   if(generation!==this.generation||!this.accountsEnabled())throw Error('公网访问已取消');this.server=server;this.startupError=null;this.starting=false;
   this.timer=setInterval(()=>{if(!this.db.open){this.shutdown();return;}if(!this.accountsEnabled())this.accountChanged();else this.refreshDevices();},1000);
   this.timer.unref();return this.status();
  }catch(error){
   if(server&&server===this.server)this.shutdown();
   else{server?.closeAllConnections();server?.close();}
   if(generation!==this.generation&&!this.server&&this.starting)throw Error('公网访问已取消');
   this.startupError=(error as NodeJS.ErrnoException).code==='EADDRINUSE'?'公网后端端口已被占用，请更换端口':'公网访问启动失败，请检查账号和端口';throw Error(this.startupError);}finally{this.starting=false;}
 }
 async restore(){if(!this.saved().autoStart||this.server||this.starting)return;try{await this.start();}catch(error){if((error as Error).message!=='公网访问已取消')this.startupError=(error as Error).message;}}
 stop(){this.shutdown();this.startupError=null;return this.status();}
 shutdown(){this.generation++;clearInterval(this.timer);this.timer=undefined;this.server?.closeAllConnections();this.server?.close();this.server=undefined;this.authBusy=false;this.revoked();}
 private reject(response:ServerResponse,status:number,message:string){response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...status===429?{'Retry-After':'60'}:{}});response.end(JSON.stringify({error:message}));}
 private async request(request:IncomingMessage,response:ServerResponse,context:PublicRequestContext,expected:Buffer){
  const peer=request.socket.remoteAddress;if(peer!=='127.0.0.1'&&peer!=='::ffff:127.0.0.1')return this.reject(response,403,'公网后端仅接受本机代理连接');
  if(!context.current())return this.reject(response,503,'公网访问已关闭或账号登录不可用');
  const now=Date.now();if(now-this.keyWindow>60000){this.keyWindow=now;this.failedKeys=0;}if(this.failedKeys>=60)return this.reject(response,429,'代理验证请求过多，请稍后重试');
  const key=request.headers['x-lumina-proxy-key'];if(typeof key!=='string'||key.length!==64||!timingSafeEqual(digest(key),expected)){this.failedKeys++;return this.reject(response,403,'代理验证失败');}
  const origin=new URL(context.origin);if(request.headers.host!==origin.host||request.headers.origin&&request.headers.origin!==origin.origin)return this.reject(response,403,'公网请求来源无效');
  if(request.headers['sec-fetch-site']&&!['same-origin','none'].includes(String(request.headers['sec-fetch-site']))&&!(request.method==='GET'&&request.url==='/'&&request.headers['sec-fetch-mode']==='navigate'))return this.reject(response,403,'公网请求来源无效');
  if(['POST','PATCH'].includes(request.method??'')&&request.headers.origin!==origin.origin)return this.reject(response,403,'公网请求来源无效');
  if(!request.url?.startsWith('/')||request.url.startsWith('//'))return this.reject(response,400,'请求地址无效');
  const url=new URL(request.url,origin);
  if(url.origin!==origin.origin)return this.reject(response,400,'请求地址无效');
  const pathname=url.pathname;
  if(pathname==='/api/pair'||pathname==='/api/https-setup'||pathname==='/Lumina-LAN-CA.cer')return this.reject(response,403,'公网访问仅支持账号登录，不提供局域网配对或证书');
  if(!context.allowUploads&&pathname.startsWith('/api/uploads'))return this.reject(response,403,'公网上传未开启');
  if(!context.allowEdits&&pathname==='/api/edit')return this.reject(response,403,'公网编辑未开启');
  if(!context.allowShares&&(pathname.startsWith('/api/shares')||pathname.startsWith('/api/shared/')))return this.reject(response,403,'公网分享未开启');
  // Aggregate at the trusted proxy boundary; never let spoofed forwarded IPs
  // create unlimited independent rate-limit buckets or parallel password KDFs.
  const authenticating=request.method==='POST'&&['/api/login','/api/login-saved','/api/shared/access'].includes(pathname);
  if(authenticating){if(now-this.authWindow>60000){this.authWindow=now;this.authCount=0;}if(this.authBusy||this.authCount>=20)return this.reject(response,429,'公网登录请求过多，请稍后重试');this.authCount++;this.authBusy=true;}
  response.setHeader('Strict-Transport-Security','max-age=86400');response.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  try{await this.handler(request,response,context);}catch{if(!response.headersSent)this.reject(response,500,'公网请求未完成，请稍后重试');else response.destroy();}finally{if(authenticating&&this.server&&context.current())this.authBusy=false;}
 }
}
