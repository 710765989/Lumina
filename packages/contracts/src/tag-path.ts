import {z} from 'zod';

export const tagPathSchema=z.array(z.string().min(1).max(128)).min(1).max(5);
export const tagFilterSchema=z.object({tagId:z.string().min(1).max(128),pathIds:tagPathSchema.optional(),exact:z.boolean().optional()}).refine(value=>!value.pathIds||value.pathIds.at(-1)===value.tagId,{message:'标签路径与标签不一致'});
export type TagFilter=z.infer<typeof tagFilterSchema>;
export const tagSearchFields={tagFilters:z.array(tagFilterSchema).max(100).optional(),excludeTagFilters:z.array(tagFilterSchema).max(100).optional()};
