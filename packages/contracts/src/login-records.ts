import {z} from 'zod';
export type LoginRecord={accountId:string;username:string;displayName:string;rememberPassword:boolean;autoLogin:boolean;lastUsed:number};
export type LoginRecordState={items:LoginRecord[];canRememberPassword:boolean;warning?:string};
export const loginRecordRequestSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('list')}),
 z.object({action:z.literal('login'),username:z.string().trim().min(1).max(64),password:z.string().max(128).default(''),rememberPassword:z.boolean().default(false),autoLogin:z.boolean().default(false),useSavedPassword:z.boolean().default(false)}),
 z.object({action:z.literal('auto')}),
 z.object({action:z.literal('forget'),accountId:z.string().min(1).max(128)}),
 z.object({action:z.literal('forgetPassword'),accountId:z.string().min(1).max(128)}),
 z.object({action:z.literal('disableAuto'),accountId:z.string().min(1).max(128)}),
]);
export type LoginRecordRequest=z.infer<typeof loginRecordRequestSchema>;

export const storedLoginRecordSchema=z.object({accountId:z.string().min(1).max(128),username:z.string().min(1).max(64),displayName:z.string().min(1).max(64),lastUsed:z.number().int().nonnegative(),autoLogin:z.boolean(),credential:z.string().max(8192).optional()});
export type StoredLoginRecord=z.infer<typeof storedLoginRecordSchema>;
export const savedLoginRecordsSchema=z.object({version:z.literal(1),items:z.array(storedLoginRecordSchema).max(50)});
export const rememberedCredentialSchema=z.object({accountId:z.string().min(1),authVersion:z.number().int().positive(),password:z.string().min(1).max(128)});
