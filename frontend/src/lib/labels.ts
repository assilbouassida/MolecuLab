import type { ProjectStatus, Role } from './types';

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Propriétaire', admin: 'Administrateur', researcher: 'Chercheur', viewer: 'Lecteur',
};

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'En préparation', active: 'Actif', on_hold: 'En pause', completed: 'Terminé', archived: 'Archivé',
};
