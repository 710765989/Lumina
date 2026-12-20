import {z} from 'zod';
export const publicOriginSchema=z.string().trim().max(253).refine(value=>{
 try{
  if(!/^https:\/\/[^/?#@\\\s]+\/?$/iu.test(value))return false;
  const url=new URL(value);
  if(!url.hostname.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/iu.test(part)))return false;
  return !url.hostname.endsWith('.localhost')&&url.port!=='0'&&url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/'&&url.hostname.includes('.')&&!url.hostname.endsWith('.local')&&url.hostname!=='localhost'&&!/[\[\]:]/u.test(url.hostname)&&!/^[\d.]+$/u.test(url.hostname)&&/^[a-z0-9.-]+$/iu.test(url.hostname);}catch{return false;}
},'请输入完整的 HTTPS 公网域名，不包含路径、参数或账号信息').transform(value=>new URL(value).origin);
export const publicAccessPreferencesSchema=z.object({origin:z.union([z.literal(''),publicOriginSchema]).default(''),port:z.number().int().min(1024).max(65535).default(8766),autoStart:z.boolean().default(false),allowEdits:z.boolean().default(false),allowUploads:z.boolean().default(false),allowShares:z.boolean().default(false)}).strict();
export type PublicAccessPreferences=z.infer<typeof publicAccessPreferencesSchema>;
export type PublicAccessStatus={running:boolean;starting:boolean;startupError:string|null;hasSecret:boolean;accountsEnabled:boolean;preferences:PublicAccessPreferences;backendUrl:string|null;devices:{id:string;name:string;accountName:string;expiresAt:number}[]};
export const publicAccessCommandSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('lan.publicDisconnect'),id:z.string().uuid()}),z.object({type:z.literal('lan.publicStatus')}),z.object({type:z.literal('lan.publicConfigure'),...publicAccessPreferencesSchema.partial().shape}),
 z.object({type:z.literal('lan.publicRotateSecret')}),z.object({type:z.literal('lan.publicStart')}),z.object({type:z.literal('lan.publicStop')})
]);
