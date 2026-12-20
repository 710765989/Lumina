import {z} from 'zod';
export const capabilities=['upload','editMetadata','editTags','editAlbums','deleteMedia','download','export','copy','manageHiddenTags','manageHiddenMedia','manageHiddenDirectories'] as const;
export type Capability=typeof capabilities[number];
export const capabilitySchema=z.object({upload:z.boolean().default(false),editMetadata:z.boolean(),editTags:z.boolean(),editAlbums:z.boolean(),deleteMedia:z.boolean(),download:z.boolean(),export:z.boolean(),copy:z.boolean(),manageHiddenTags:z.boolean().default(false),manageHiddenMedia:z.boolean().default(false),manageHiddenDirectories:z.boolean().default(false)});
export type Capabilities=z.infer<typeof capabilitySchema>;
export const rolePresets:Record<'parent'|'family'|'guest',Capabilities>={
 parent:{upload:true,editMetadata:true,editTags:true,editAlbums:true,deleteMedia:true,download:true,export:true,copy:true,manageHiddenTags:false,manageHiddenMedia:false,manageHiddenDirectories:false},
 family:{upload:true,editMetadata:true,editTags:true,editAlbums:true,deleteMedia:false,download:true,export:true,copy:true,manageHiddenTags:false,manageHiddenMedia:false,manageHiddenDirectories:false},
 guest:{upload:false,editMetadata:false,editTags:false,editAlbums:false,deleteMedia:false,download:false,export:false,copy:false,manageHiddenTags:false,manageHiddenMedia:false,manageHiddenDirectories:false},
};
export type PermissionProfile={id:string;name:string;permissions:Capabilities;builtIn:boolean};
export const permissionProfileSchema=z.object({id:z.string().min(1).max(128),name:z.string().trim().min(1).max(40),permissions:capabilitySchema,builtIn:z.boolean()});
export const sameCapabilities=(left:Capabilities,right:Capabilities)=>capabilities.every(key=>left[key]===right[key]);
const username=z.string().trim().min(1).max(64).regex(/^[\p{L}\p{N}_. -]+$/u,'账号名只能包含文字、数字、空格、点、横线和下划线').refine(value=>value.normalize('NFKC').toLowerCase()!=='root','root 为系统救援保留名称');
const displayName=z.string().trim().min(1).max(64);
const password=z.string().min(8,'密码至少需要8个字符').max(128);
const id=z.string().min(1).max(128);
export const securityCommandSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('security.status')}),
 z.object({type:z.literal('security.setup'),username,password,displayName:displayName.optional()}),
 z.object({type:z.literal('security.login'),username,password:z.string().max(128),expectedAccountId:id.optional(),expectedAuthVersion:z.number().int().positive().optional()}),
 z.object({type:z.literal('security.logout')}),
 z.object({type:z.literal('security.sessionStamp')}),
 z.object({type:z.literal('security.disable'),password:z.string().min(1).max(128)}),
 z.object({type:z.literal('security.enable'),username,password:z.string().min(1).max(128)}),
 z.object({type:z.literal('security.changePassword'),oldPassword:z.string().max(128),password}),
 z.object({type:z.literal('security.accounts')}),
 z.object({type:z.literal('security.profiles')}),
 z.object({type:z.literal('security.saveProfile'),id:id.optional(),name:z.string().trim().min(1).max(40),permissions:capabilitySchema}),
 z.object({type:z.literal('security.deleteProfile'),id}),
 z.object({type:z.literal('security.create'),albumAccessMode:z.enum(['all','selected']).optional(),username,password,displayName:displayName.optional(),role:z.enum(['admin','member']).default('member'),confirmAdmin:z.boolean().default(false)}),
 z.object({type:z.literal('security.update'),id,displayName:displayName.optional(),enabled:z.boolean(),permissions:capabilitySchema,role:z.enum(['admin','member']),confirmAdmin:z.boolean().default(false),permissionProfileId:id.nullable().optional(),albumAccessMode:z.enum(['all','selected']).optional(),albumRules:z.array(z.object({albumId:id,view:z.boolean(),export:z.boolean(),navigationOnly:z.boolean().optional()})).max(10000)}),
 z.object({type:z.literal('security.resetPassword'),id,password}),
 z.object({type:z.literal('security.delete'),id}),
 z.object({type:z.literal('security.audit'),query:z.string().max(200).default(''),result:z.enum(['','success','denied','failed']).default(''),limit:z.number().int().min(1).max(100).default(10),offset:z.number().int().min(0).default(0)}),
 z.object({type:z.literal('security.auditItems'),id:z.number().int().positive(),limit:z.number().int().min(1).max(100).default(20),offset:z.number().int().min(0).default(0)}),
 z.object({type:z.literal('security.verifyAudit')}),
 z.object({type:z.literal('access.external'),action:z.enum(['copy','copy-original','drag','show-file','open-original']),mediaIds:z.array(id).min(1).max(10000)}),
]);
export type SecurityCommand=z.infer<typeof securityCommandSchema>;
export type PublicAccount={id:string;username:string;displayName:string;role:'admin'|'member';enabled:boolean;permissions:Capabilities;version:number;primaryAdmin?:boolean};
export type SecurityStatus={enabled:boolean;configured:boolean;user:PublicAccount|null;expiresAt:number|null};
