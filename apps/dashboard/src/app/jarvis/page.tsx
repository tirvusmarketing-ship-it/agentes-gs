import { JarvisConsole } from '../../components/jarvis-console';
import { dashboardApi } from '../../lib/api';

export const dynamic = 'force-dynamic';

export default async function JarvisPage() {
  const [pipelineResult, officeResult, handoffsResult, missionsResult, jobsResult] =
    await Promise.allSettled([
      dashboardApi.getPipelineSummary(),
      dashboardApi.getOfficeSnapshot(),
      dashboardApi.getHandoffs({
        sourceTeamCode: 'opportunities',
        targetTeamCode: 'creation',
      }),
      dashboardApi.getMissions(),
      dashboardApi.getJobs(),
    ]);

  const pipeline = pipelineResult.status === 'fulfilled' ? pipelineResult.value : null;
  const office = officeResult.status === 'fulfilled' ? officeResult.value : null;
  const handoffs = handoffsResult.status === 'fulfilled' ? handoffsResult.value.items : [];
  const missions = missionsResult.status === 'fulfilled' ? missionsResult.value.items.slice(0, 12) : [];
  const jobs = jobsResult.status === 'fulfilled' ? jobsResult.value.items.slice(0, 12) : [];

  return (
    <JarvisConsole
      pipeline={pipeline}
      office={office}
      handoffs={handoffs}
      missions={missions}
      jobs={jobs}
    />
  );
}
