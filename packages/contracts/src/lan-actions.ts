import {watermarkSchema} from './watermark.js';
import {z} from 'zod';
const resource=z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/u);
export const lanUploadSchema=z.object({clientId:z.string().uuid(),name:z.string().min(1).max(200).refine(v=>!/[<>:"/\\|?*\x00-\x1f]/u.test(v)&&!/[. ]$/u.test(v)&&!/^\./u.test(v)),size:z.number().int().min(1).max(20*1024**3),lastModified:z.number().nonnegative().optional(),albumId:resource.optional(),tags:z.array(z.array(resource).min(1).max(5)).max(30).default([])}).strict();
export const lanWriteSettingsSchema=z.object({directory:z.string().min(1).max(4096),reviewMembers:z.boolean(),maxMB:z.number().int().min(1).max(20480)}).strict();
const batchIds=z.array(resource).min(1).max(100).refine(ids=>new Set(ids).size===ids.length);
export const lanEditSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('media.commonTags'),mediaIds:batchIds}).strict(),
 z.object({type:z.literal('media.batchTag'),mediaIds:batchIds,pathIds:z.array(resource).min(1).max(5),action:z.enum(['add','remove'])}).strict(),
 z.object({type:z.literal('albums.create'),parentId:resource.nullable().optional(),name:z.string().trim().min(1).max(200),description:z.string().max(2000).optional()}).strict(),
 z.object({type:z.literal('albums.move'),id:resource,parentId:resource.nullable()}).strict(),
 z.object({type:z.literal('albums.deletePreview'),id:resource}).strict(),
 z.object({type:z.literal('albums.delete'),id:resource,revision:z.string().regex(/^[a-f0-9]{64}$/u),confirm:z.literal(true)}).strict(),
 z.object({type:z.literal('albums.setCover'),id:resource,mediaId:resource.nullable()}).strict(),
 z.object({type:z.literal('albums.update'),id:resource,name:z.string().trim().min(1).max(200),description:z.string().max(2000).optional()}).strict(),
 z.object({type:z.literal('media.addTag'),id:resource,tagName:z.string().trim().min(1).max(100),pathIds:z.array(resource).min(1).max(5)}).strict(),z.object({type:z.literal('media.removeTag'),id:resource,tagName:z.string().min(1).max(100),pathIds:z.array(resource).min(1).max(5)}).strict(),
 z.object({type:z.literal('albums.addMedia'),id:resource,mediaIds:z.array(resource).min(1).max(100)}).strict(),z.object({type:z.literal('albums.removeMedia'),id:resource,mediaIds:z.array(resource).min(1).max(100)}).strict(),
 z.object({type:z.literal('jobs.start'),kind:z.literal('delete'),requestId:z.string().uuid().optional(),deleteMode:z.literal('software'),mediaIds:batchIds,confirm:z.literal(true)}).strict()
]);
export const lanShareSchema=z.object({mediaIds:z.array(resource).min(1).max(200),password:z.string().min(8).max(128),hours:z.number().int().min(1).max(168),download:z.boolean(),includeLive:z.boolean().optional(),watermark:watermarkSchema.optional()}).strict();
