<?php

namespace App\Http\Controllers\Api;

use App\Enums\LabRole;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Membership;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MemberController extends Controller
{
    public function index(Laboratory $laboratory): JsonResponse
    {
        return response()->json([
            'data' => $laboratory->memberships()->with('user')->orderBy('id')->get()->map($this->present(...)),
        ]);
    }

    public function store(Request $request, Laboratory $laboratory): JsonResponse
    {
        Gate::authorize('manageMembers', $laboratory);
        $data = $request->validate([
            'email' => ['required', 'email'],
            'role' => ['required', Rule::enum(LabRole::class)],
        ]);
        $this->assertCanManage($request, $laboratory, LabRole::from($data['role']));

        $user = User::where('email', strtolower($data['email']))->first();
        if (! $user) {
            throw ValidationException::withMessages(['email' => 'Aucun utilisateur inscrit ne possède cette adresse e-mail.']);
        }
        if ($user->roleIn($laboratory->id) !== null) {
            throw ValidationException::withMessages(['email' => 'Cet utilisateur est déjà membre.']);
        }

        $membership = $laboratory->memberships()->create(['user_id' => $user->id, 'role' => $data['role']]);
        ActivityLog::record($laboratory, 'member_added', $membership, "{$user->name} : ajout comme {$membership->role->label()}");

        return response()->json(['data' => $this->present($membership->load('user'))], 201);
    }

    public function update(Request $request, Laboratory $laboratory, Membership $membership): JsonResponse
    {
        Gate::authorize('manageMembers', $laboratory);
        $role = LabRole::from($request->validate(['role' => ['required', Rule::enum(LabRole::class)]])['role']);
        $this->assertCanManage($request, $laboratory, $membership->role);
        $this->assertCanManage($request, $laboratory, $role);

        DB::transaction(function () use ($laboratory, $membership, $role) {
            if ($membership->role === LabRole::Owner && $role !== LabRole::Owner) {
                $this->assertNotLastOwner($laboratory);
            }
            $membership->update(['role' => $role]);
        });
        $membership->load('user');
        ActivityLog::record($laboratory, 'member_updated', $membership, "{$membership->user->name} : nouveau rôle {$role->label()}");

        return response()->json(['data' => $this->present($membership)]);
    }

    public function destroy(Request $request, Laboratory $laboratory, Membership $membership): JsonResponse
    {
        // Anyone may leave; removing somebody else needs the matching authority.
        if ($membership->user_id !== $request->user()->id) {
            Gate::authorize('manageMembers', $laboratory);
            $this->assertCanManage($request, $laboratory, $membership->role);
        }

        $name = $membership->load('user')->user->name;
        DB::transaction(function () use ($laboratory, $membership) {
            if ($membership->role === LabRole::Owner) {
                $this->assertNotLastOwner($laboratory);
            }
            $membership->delete();
        });
        ActivityLog::record($laboratory, 'member_removed', $membership, "{$name} : retrait du laboratoire");

        return response()->json(null, 204);
    }

    private function assertCanManage(Request $request, Laboratory $laboratory, LabRole $target): void
    {
        abort_unless($request->user()->roleIn($laboratory->id)->canManage($target), 403, 'Votre rôle ne permet pas de gérer ce rôle.');
    }

    private function assertNotLastOwner(Laboratory $laboratory): void
    {
        $owners = $laboratory->memberships()->where('role', LabRole::Owner->value)->lockForUpdate()->get();
        if ($owners->count() <= 1) {
            throw ValidationException::withMessages(['role' => 'Un laboratoire doit conserver au moins un propriétaire.']);
        }
    }

    private function present(Membership $membership): array
    {
        return [
            'id' => $membership->id,
            'role' => $membership->role->value,
            'user' => $membership->user->only(['id', 'name', 'email']),
        ];
    }
}
