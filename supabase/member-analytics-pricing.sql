-- Member Management analytics only. Standard processing, USD / 1M tokens.
-- Verified against official model documentation on 2026-10-04:
-- https://developers.openai.com/api/docs/models/gpt-6.1-sol
-- https://developers.openai.com/api/docs/models/gpt-5.6-sol
-- Never modifies clinical model choices or existing priced usage.
insert into public.model_pricing(model,effective_from,input_usd_per_million,cached_input_usd_per_million,output_usd_per_million)
values
 ('gpt-6.1-sol','2026-10-04T00:00:00Z',2.00,0.10,10.00),
 ('gpt-5.6-sol','2026-10-04T00:00:00Z',4.00,0.40,20.00)
on conflict(model,effective_from) do nothing;
