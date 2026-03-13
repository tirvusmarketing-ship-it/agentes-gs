import { NewCaioJobForm } from '../../../components/new-caio-job-form';
import { PageIntro } from '../../../components/page-intro';
import {
  getCaioJobCreationInfraState,
  DashboardApiOfflineError,
  DashboardApiRequestError,
} from '../../../lib/api';

export default async function NewCaioJobPage() {
  let apiAvailable = false;
  let creationAvailable = false;
  let infraMessage = 'Infraestrutura indisponivel para abrir a missao do time de criacao.';

  try {
    const infraState = await getCaioJobCreationInfraState();
    apiAvailable = infraState.apiAvailable;
    creationAvailable = infraState.creationAvailable;
    infraMessage = infraState.message;
  } catch (error) {
    if (error instanceof DashboardApiOfflineError) {
      infraMessage = 'API indisponivel no momento.';
    } else if (error instanceof DashboardApiRequestError) {
      infraMessage = error.message;
    } else if (error instanceof Error) {
      infraMessage = error.message;
    }
  }

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Nova criacao"
        title="Abrir uma nova operacao do time do Caio."
        description="A interface de abertura de criacao agora segue a mesma linguagem premium do dashboard: clara, orientada por contexto e pronta para evoluir com o produto sem perder rigor operacional."
      />
      <NewCaioJobForm
        initialApiAvailable={apiAvailable}
        initialCreationAvailable={creationAvailable}
        initialInfraMessage={infraMessage}
      />
    </div>
  );
}
