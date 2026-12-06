<?php

namespace App\Enums;

enum LabRole: string
{
    case Owner = 'owner';
    case Admin = 'admin';
    case Researcher = 'researcher';
    case Viewer = 'viewer';

    public function label(): string
    {
        return match ($this) {
            self::Owner => 'propriétaire',
            self::Admin => 'administrateur',
            self::Researcher => 'chercheur',
            self::Viewer => 'lecteur',
        };
    }

    private function rank(): int
    {
        return match ($this) {
            self::Owner => 4,
            self::Admin => 3,
            self::Researcher => 2,
            self::Viewer => 1,
        };
    }

    public function atLeast(self $other): bool
    {
        return $this->rank() >= $other->rank();
    }

    /** Whether a holder of this role may grant, change or revoke the given role. */
    public function canManage(self $target): bool
    {
        return $this === self::Owner || ($this === self::Admin && ! $target->atLeast(self::Admin));
    }
}
