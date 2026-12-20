import {z} from 'zod';
export const appVersion='2.4.28';
export const historyPolicySchema=z.object({
 enabled:z.boolean().default(false),archive:z.boolean().default(true),directory:z.string().max(4096).default(''),
 template:z.string().trim().min(1).max(80).regex(/^[^<>:"/\\|?*\x00-\x1f]+$/u,'文件名不能包含特殊字符').default('Lumina-任务履历-{年月日}'),
 keep:z.number().int().min(1).max(100).default(10),
});
export type HistoryPolicy=z.infer<typeof historyPolicySchema>;
export const dataProtectionCommandSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('database.status')}),
 z.object({type:z.literal('database.preview'),directory:z.string().min(1).max(4096)}),
 z.object({type:z.literal('database.schedule'),token:z.string().uuid(),keep:z.boolean(),confirm:z.literal(true)}),
 z.object({type:z.literal('database.cancel')}),
 z.object({type:z.literal('backup.status')}),
 z.object({type:z.literal('backup.create'),directory:z.string().min(1).max(4096),preferences:z.record(z.string().max(65536)).default({})}),
 z.object({type:z.literal('backup.preview'),directory:z.string().min(1).max(4096)}),
 z.object({type:z.literal('backup.restore'),token:z.string().uuid()}),
 z.object({type:z.literal('backup.cancelRestore')}),
 z.object({type:z.literal('backup.consumePreferences')}),
 z.object({type:z.literal('backup.ackPreferences')}),
 z.object({type:z.literal('history.settings')}),
 z.object({type:z.literal('history.configure'),policy:historyPolicySchema}),
 z.object({type:z.literal('history.run')}),
 z.object({type:z.literal('history.export'),directory:z.string().min(1).max(4096)}),
 z.object({type:z.literal('history.open'),directory:z.string().min(1).max(4096)}),
 z.object({type:z.literal('history.close'),token:z.string().uuid()}),
 z.object({type:z.literal('history.page'),token:z.string().uuid(),query:z.string().max(200).default(''),kind:z.string().max(80).default(''),status:z.enum(['','completed','cancelled','failed']).default(''),limit:z.number().int().min(1).max(100).default(10),offset:z.number().int().min(0).default(0)}),
 z.object({type:z.literal('history.items'),token:z.string().uuid(),taskId:z.string().min(1).max(128),limit:z.number().int().min(1).max(100).default(20),offset:z.number().int().min(0).default(0)}),
]);




