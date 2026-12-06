<?php

namespace App\Policies;

use App\Enums\LabRole;
use App\Models\Laboratory;
use App\Models\User;

class LaboratoryPolicy
{
    public function view(User $user, Laboratory $laboratory): bool
    {
        return $user->roleIn($laboratory->id) !== null;
    }

    public function contribute(User $user, Laboratory $laboratory): bool
    {
        return (bool) $user->roleIn($laboratory->id)?->atLeast(LabRole::Researcher);
    }

    public function update(User $user, Laboratory $laboratory): bool
    {
        return (bool) $user->roleIn($laboratory->id)?->atLeast(LabRole::Admin);
    }

    public function manageMembers(User $user, Laboratory $laboratory): bool
    {
        return $this->update($user, $laboratory);
    }

    public function delete(User $user, Laboratory $laboratory): bool
    {
        return $user->roleIn($laboratory->id) === LabRole::Owner;
    }
}
