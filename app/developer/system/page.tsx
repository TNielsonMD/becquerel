import {loadConsole} from '@/lib/developer-console/data';
import {ConsoleShell} from '@/components/DeveloperConsoleShared';
import {DeveloperSystem} from '@/components/DeveloperSystem';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const {data,filters}=await loadConsole(await searchParams,'system'),deployment={environment:process.env.VERCEL_ENV??process.env.NODE_ENV??"unknown",commit:process.env.VERCEL_GIT_COMMIT_SHA??null};
 return <ConsoleShell title="System" description="Health, latency and failures" data={data}>{data&&<DeveloperSystem data={data} filters={filters} deployment={deployment}/>}</ConsoleShell>;
}
