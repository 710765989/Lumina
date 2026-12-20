import {z} from 'zod';
const resourceId=z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/u);
export const lanQuerySchema=z.object({query:z.string().max(200).default(''),albumId:resourceId.optional(),tagId:resourceId.optional(),tagPath:z.string().max(1000).optional(),offset:z.coerce.number().int().min(0).max(10000000).default(0),sort:z.enum(['desc','asc']).default('desc'),sortBy:z.enum(['fileTime','capturedAt','name','size']).default('fileTime'),kind:z.enum(['photo','video']).optional(),liveOnly:z.enum(['true','false']).optional()}).strict();
export const lanPairSchema=z.object({code:z.string().regex(/^\d{6}$/u),name:z.string().trim().min(1).max(40).default('手机浏览器')}).strict();
export const lanLoginSchema=z.object({username:z.string().trim().min(1).max(64),password:z.string().min(1).max(128),name:z.string().trim().min(1).max(40).default('手机浏览器'),rememberPassword:z.boolean().default(false),autoLogin:z.boolean().default(false)}).strict();
export const lanSavedLoginSchema=z.object({name:z.string().trim().min(1).max(40).default('手机浏览器'),automatic:z.boolean().default(false),autoLogin:z.boolean().default(false)}).strict();
export const lanPlaybackSchema=z.object({action:z.enum(['prepare','remux','pause']),session:z.string().uuid()}).strict();
export const lanPlaybackSessionSchema=z.string().uuid();
export const lanTagPathSchema=z.array(resourceId).min(1).max(5);
export const lanPreferencesSchema=z.object({autoStart:z.boolean().default(false),https:z.boolean().default(false),address:z.string().trim().max(64).default(''),port:z.number().int().min(1024).max(65535).default(8765),accountId:z.string().trim().max(128).default('')}).strict();
export type LanPreferences=z.infer<typeof lanPreferencesSchema>;
export const lanCommandSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('lan.status')}),
 z.object({type:z.literal('lan.writeSettings')}),z.object({type:z.literal('lan.configureWrites'),directory:z.string().min(1).max(4096),reviewMembers:z.boolean(),maxMB:z.number().int().min(1).max(20480)}),z.object({type:z.literal('lan.uploads')}),z.object({type:z.literal('lan.reviewUpload'),id:z.string().uuid(),approve:z.boolean()}),
 z.object({type:z.literal('lan.configure'),...lanPreferencesSchema.partial().shape}),
 z.object({type:z.literal('lan.start'),address:z.string().min(1).max(64),port:z.number().int().min(1024).max(65535).default(8765),accountId:z.string().min(1).max(128).optional(),https:z.boolean().optional()}),
 z.object({type:z.literal('lan.stop')}),
 z.object({type:z.literal('lan.certificate')}),
 z.object({type:z.literal('lan.pair'),accountId:z.string().min(1).max(128)}),
 z.object({type:z.literal('lan.revoke'),id:z.string().min(1).max(128)}),
]);
export type LanStatus={running:boolean;starting:boolean;startupError:string|null;preferences:LanPreferences;url:string|null;certificate:{fingerprint:string;expiresAt:string;setupUrl:string|null}|null;addresses:{address:string;name:string}[];pairing:{code:string;expiresAt:number;accountName:string}|null;devices:{id:string;name:string;address:string;accountName:string;expiresAt:number}[];accounts:{id:string;name:string}[]};
