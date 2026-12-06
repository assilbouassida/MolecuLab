<?php

namespace App\Policies;

use App\Enums\LabRole;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/** Shared rules for records that carry a laboratory_id and a created_by column. */
class LabRecordPolicy
{
    public function update(User $user, Model $record): bool
    {
        return (bool) $user->roleIn($record->laboratory_id)?->atLeast(LabRole::Researcher);
    }

    public function delete(User $user, Model $record): bool
    {
        $role = $user->roleIn($record->laboratory_id);

        return $role !== null
            && ($role->atLeast(LabRole::Admin) || ($role->atLeast(LabRole::Researcher) && $record->created_by === $user->id));
    }
}
