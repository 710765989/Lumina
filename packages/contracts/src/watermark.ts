import {z} from 'zod';
export const watermarkSchema=z.object({
 text:z.string().trim().min(1).max(80),
 position:z.enum(['bottom-right','bottom-left','top-right','top-left','center']).default('bottom-right'),
 opacity:z.number().min(.1).max(1).default(.55),
 scale:z.number().min(.02).max(.1).default(.045),
}).strict();
export type Watermark= z.infer<typeof watermarkSchema>;
