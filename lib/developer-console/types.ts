export type ConsoleFilters = { scope:'beta'|'all'; range:string; grain:'daily'|'weekly'|'monthly'; page:number; sort:string; workflow:string };
export type SeriesRow = { becqi_requests?:number;becqi_users?:number;bucket:string; full_count:number; impression_count:number; full_users:number; impression_users:number; active_users:number; requests:number; reviews:number; cost:number; unknown:number; average_latency:number|null; p90_latency:number|null };
export type CostWindow = { label:string; requests:number; reviews:number; active_users:number; cost:number; unknown:number };
export type Workflow = { feature:string; requests:number; cost:number; unknown:number; success:number; failed:number; pending:number; average_latency:number|null; p50_latency:number|null; p90_latency:number|null; p95_latency:number|null; max_latency:number|null };
export type Model = { model:string; requests:number; input_tokens:number|null; cached_input_tokens:number|null; output_tokens:number|null; tokens_incomplete:boolean; cost:number; unknown:number; success:number; average_latency:number|null; p90_latency:number|null };
export type ConsoleMember = { id:string;name:string;user_id:string|null;developer:boolean;reviews:number;recent:number;days:number;product_days:number;full_count:number;impression_count:number;cost:number;month_cost:number;unknown:number;month_unknown:number;exposures:number;interactions:number;engagement:number|null };
export type Snapshot = { signed_up:number;active_users:number;cost30:number;unknown:number;observed_days:number };
export type BecqiMetrics = {
 requests:number;users:number;active_users:number;sessions:number;average_turns_per_session:number|null;average_turn_depth:number|null;
 context_requests:number;general_requests:number;search_requests:number;rate_limited:number;success:number;failed:number;pending:number;
 input_tokens:number|null;cached_input_tokens:number|null;output_tokens:number|null;reasoning_tokens:number|null;usage_requests:number;tokens_incomplete:boolean;
 cost:number;unknown:number;spend_share:number|null;monthly_cost_per_user:number|null;average_latency:number|null;p50_latency:number|null;p90_latency:number|null;p95_latency:number|null;
 series:{bucket:string;requests:number;users:number;cost:number;unknown:number;latency:number|null}[];
};
export type ConsoleData = {
 becqi?: BecqiMetrics;
 meta:{now:string;tracking:string|null;since:string;grain:string;scope:string;members:number;signed_up:number;member_pages:number;highest_cost_member:{id:string;name:string;cost:number;unknown:number}|null};
 kpis:{dau:number;wau:number;mau:number;reviews:number;reviews7:number;reviews30:number;full_count:number;impression_count:number;review_users:number};
 series:SeriesRow[];costs:CostWindow[];workflows:Workflow[];models:Model[];members:ConsoleMember[];
 leaders:Record<string,{id:string;name:string;value:number|null}[]>;
 distribution:{users:number;reviews:number;mean:number|null;quantiles:number[]|null;top10:number|null;top25:number|null};
 study:{reviews:number;mix:{dimension:string;label:string;count:number}[]};
 second_look:{exposures:number;interactions:number;useful:number;negative:number;concepts:{id:string;name:string;exposures:number;interactions:number;useful:number;negative:number;rate:number}[]};
 adoption:{feature:string;users:number}[];
 growth:{series:{bucket:string;approvals:number;first_logins:number|null;cumulative:number}[];confirmed_logins:number;observed_first_logins:number;average_hours:number|null};
 snapshot:Snapshot;health:{requests:number;success:number;failed:number;pending:number;average_latency:number|null;p50_latency:number|null;p90_latency:number|null;p95_latency:number|null};
 failures:{started_at:string;feature:string;http_status:number|null;category:string;duration_ms:number;model:string|null}[];
 unattributed_cost:number;
};
