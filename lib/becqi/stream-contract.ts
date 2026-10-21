import {z} from 'zod';
const text=z.string().max(100_000),optional=text.optional();
const source=z.object({title:text,url:optional,doi:optional,journal:optional,publicationYear:z.number().finite().optional(),sourceType:z.enum(['paper','guideline','website']).optional(),librarySource:z.enum(['radiographics','radiopaedia','acr','paper']).optional(),sourceId:optional}).strict();
const resource=z.object({id:text,type:z.enum(['radiographics_article','radiopaedia','learn_topic','paper']),title:text,relevanceScore:z.number().finite(),doi:optional,pmid:optional,url:optional,journal:optional,publicationYear:z.number().finite().optional(),canonicalConceptKeys:z.array(text).max(200),matchedConcepts:z.array(text).max(200),saveable:z.boolean()}).strict();
export const becqiStreamEventSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('delta'),text}).strict(),
 z.object({type:z.literal('resources'),sources:z.array(source).max(100),topics:z.array(z.object({topicKey:text,title:text}).strict()).max(100),resources:z.array(resource).max(100).optional()}).strict(),
 z.object({type:z.literal('done')}).strict(),
 z.object({type:z.literal('error'),code:z.string().max(100),message:text}).strict(),
]);
