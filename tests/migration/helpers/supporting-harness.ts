import { RouteHarness, EXPOSURE, USER_A, USER_B, requireLocal } from './route-harness';
export const SECOND_EXPOSURE = '00000000-0000-4000-8000-000000000009';
export const ARTICLE = '00000000-0000-4000-8000-000000000010';
export const SEARCH_ROW = { article_id: ARTICLE, title: 'Synthetic literature', authors: ['Synthetic Author'], publication_date: '2024-01-01', doi: '10.synthetic/article', rsna_url: 'https://example.invalid/article', summary: 'Synthetic educational summary', matched_concepts: ['renal_mass'], relevance_score: .9, semantic_score: .8, concept_score: 1 };
export function supportingHarness() {
  const h = new RouteHarness().install();
  h.tables.second_look_exposures.push({ id: EXPOSURE, user_id: USER_A }, { id: SECOND_EXPOSURE, user_id: USER_B });
  h.tables.second_look_feedback_events = []; h.tables.second_look_user_utility_state = [];
  h.tables.radiographics_articles.push({ id: ARTICLE, enrichment_status: 'complete', embedding_status: 'complete', abstract: 'Synthetic abstract excerpt.' });
  const embeddingCalls: { params: any; options: any }[] = [];
  const client = requireLocal('./lib/ai/client.ts').getOpenAIClient(), original = client.embeddings.create;
  client.embeddings.create = async (params: any, options: any) => { embeddingCalls.push({ params, options }); return { model: params.model, data: [{ embedding: Array(1536).fill(0) }], usage: { prompt_tokens: 3, total_tokens: 3 } }; };
  h.rpc = async (name, body) => {
    if (name === 'search_radiographics_articles') return [structuredClone(SEARCH_ROW)];
    if (name !== 'record_second_look_feedback') throw new Error('Unexpected supporting test RPC');
    if (!h.tables.second_look_exposures.some(row => row.id === body.p_exposure_id && row.user_id === body.p_user_id)) throw new Error('Synthetic owner denial');
    if (h.tables.second_look_feedback_events.some(row => row.client_event_id === body.p_client_event_id)) return null;
    h.tables.second_look_feedback_events.push({ client_event_id: body.p_client_event_id, user_id: body.p_user_id, exposure_id: body.p_exposure_id, feedback_type: body.p_feedback_type });
    const state = h.tables.second_look_user_utility_state.find(row => row.user_id === body.p_user_id && row.exposure_id === body.p_exposure_id);
    if (state) state.utility_state = body.p_feedback_type; else h.tables.second_look_user_utility_state.push({ user_id: body.p_user_id, exposure_id: body.p_exposure_id, utility_state: body.p_feedback_type });
    return null;
  };
  return { h, client, embeddingCalls, async close() { client.embeddings.create = original; await h.close(); } };
}
