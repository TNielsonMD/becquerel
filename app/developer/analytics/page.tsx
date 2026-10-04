import {loadConsole} from '@/lib/developer-console/data';
import {ConsoleShell} from '@/components/DeveloperConsoleShared';
import {DeveloperAnalytics} from '@/components/DeveloperAnalytics';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const {data,filters}=await loadConsole(await searchParams,'analytics');
 return <ConsoleShell title="Analytics" description="Product usage and retention" data={data}>{data&&<DeveloperAnalytics data={data} filters={filters}/>}</ConsoleShell>;
}
