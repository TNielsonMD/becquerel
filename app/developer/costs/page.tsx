import {loadConsole} from '@/lib/developer-console/data';
import {ConsoleShell} from '@/components/DeveloperConsoleShared';
import {DeveloperCosts} from '@/components/DeveloperCosts';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const {data,filters}=await loadConsole(await searchParams,'costs');
 return <ConsoleShell title="Costs" description="Usage spend and unit economics" data={data}>{data&&<DeveloperCosts data={data} filters={filters}/>}</ConsoleShell>;
}
