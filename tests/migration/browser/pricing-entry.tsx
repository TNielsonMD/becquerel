// Real React workspace/session/transport. Only Supabase identity and fetch are synthetic.
import {createRoot} from 'react-dom/client';
import {PrivilegedSessionProvider} from '../../../lib/developer-database/browser-session';
import {DeveloperAnalyticsWorkspace} from '../../../components/DeveloperAnalyticsWorkspace';
import {identity} from './pricing-auth';
const root=createRoot(document.getElementById('root')!);
const render=()=>root.render(<PrivilegedSessionProvider key={identity.owner} userId={identity.owner}><DeveloperAnalyticsWorkspace kind="members"/></PrivilegedSessionProvider>);
(window as any).pricingUI={signout:identity.signout,switchAccount(){identity.switchAccount();render();},unmount(){root.unmount();}};
render();
