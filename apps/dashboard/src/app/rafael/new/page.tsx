import { NewRafaelJobForm } from '../../../components/new-rafael-job-form';
import { PageIntro } from '../../../components/page-intro';
import {
  DashboardApiOfflineError,
  DashboardApiRequestError,
  getWorkflowCreationInfraState
} from '../../../lib/api';

export default async function NewRafaelJobPage() {
  let apiAvailable = false;
  let creationAvailable = false;
  let infraMessage = 'Infraestrutura indisponivel para abrir a missao do time de oportunidades.';

  try {
    const infraState = await getWorkflowCreationInfraState();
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
        eyebrow="Nova oportunidade"
        title="Abrir uma nova frente do time do Rafael."
        description="O formulario agora entra na mesma camada visual do produto: linguagem operacional, contexto claro e transicao direta para o pipeline de oportunidades."
      />
      <NewRafaelJobForm
        initialApiAvailable={apiAvailable}
        initialCreationAvailable={creationAvailable}
        initialInfraMessage={infraMessage}
      />
    </div>
  );
}
