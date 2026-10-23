import {z} from 'zod';
import {ReviewModelSchema} from '../ai/schemas/review';
import {ImpressionOnlyModelSchema} from '../ai/schemas/impression';
import type {ReviewResponse,ImpressionOnlyResponse} from '../types';
const reviewSchema=ReviewModelSchema.extend({
 secondLook:ReviewModelSchema.shape.secondLook.element.extend({id:z.string().min(1),feedbackId:z.string().min(1),contextScope:z.string().optional(),utilityState:z.enum(['unrated','useful','not_useful']).optional()}).array().max(4),
 edits:ReviewModelSchema.shape.edits.element.extend({id:z.string().min(1)}).array(),studyTags:z.array(z.string()),
});
/** Validate the existing contract; return original JSON so optional/extension fields are never stripped. */
export function validateClinicalResponse(operation:'review'|'impression',value:unknown):ReviewResponse|ImpressionOnlyResponse {
 if(!value||typeof value!=='object'||Object.hasOwn(value,'error'))throw new Error('Invalid clinical response.');
 if(!(operation==='review'?reviewSchema:ImpressionOnlyModelSchema.passthrough()).safeParse(value).success)throw new Error('Invalid clinical response.');
 return value as ReviewResponse|ImpressionOnlyResponse;
}
