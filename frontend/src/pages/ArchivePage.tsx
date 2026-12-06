import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/feedback';
import { Badge, Card, Empty, ErrorNotice, Loading, PageHeader } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { get, post } from '../lib/api';
import { formatDate } from '../lib/chem';

interface Archived { type: 'molecules' | 'projects' | 'reports' | 'measurements'; id: number; label: string; archived_at: string; can_restore: boolean }

const TYPE_LABELS: Record<Archived['type'], string> = { molecules: 'Molécule', projects: 'Projet', reports: 'Rapport', measurements: 'Mesure' };

export default function ArchivePage() {
  const { lab, api } = useLab();
  const client = useQueryClient();
  const toast = useToast();
  const items = useQuery({ queryKey: ['lab', String(lab.id), 'archive'], queryFn: () => get<Archived[]>(`${api}/archive`) });
  const restore = useMutation({
    mutationFn: (item: Archived) => post(`${api}/archive/${item.type}/${item.id}/restore`),
    onSuccess: () => { toast('Élément restauré.'); void client.invalidateQueries(); },
  });

  return (
    <>
      <PageHeader title="Archives" subtitle="Ce que vous « supprimez » est archivé, pas détruit : vous pouvez le restaurer ici." />
      <Card title="Éléments archivés">
        <ErrorNotice error={items.error ?? restore.error} />
        {items.isPending && <Loading />}
        {items.data?.length === 0 && <Empty title="Aucune archive">Les molécules, projets, rapports et mesures archivés apparaîtront ici.</Empty>}
        {items.data && items.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Type</th><th>Élément</th><th>Archivé le</th><th /></tr></thead>
              <tbody>
                {items.data.map((item) => (
                  <tr key={`${item.type}-${item.id}`}>
                    <td><Badge>{TYPE_LABELS[item.type]}</Badge></td>
                    <td className="font-medium">{item.label}</td>
                    <td>{formatDate(item.archived_at)}</td>
                    <td className="text-right">
                      {item.can_restore
                        ? <button type="button" className="cursor-pointer text-sm text-brand-700 hover:underline" disabled={restore.isPending} onClick={() => restore.mutate(item)}>Restaurer</button>
                        : <span className="text-xs text-slate-400">Réservé à son auteur ou à un administrateur</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
