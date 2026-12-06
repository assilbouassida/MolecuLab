<?php

namespace App\Http\Controllers\Api;

use App\Enums\LabRole;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Invitation;
use App\Models\Laboratory;
use App\Models\User;
use App\Notifications\InvitationNotification;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class InvitationController extends Controller
{
    public function index(Laboratory $laboratory): JsonResponse
    {
        Gate::authorize('manageMembers', $laboratory);

        return response()->json([
            'data' => $laboratory->invitations()->pending()->with('inviter:id,name')->orderBy('id')->get()->map($this->present(...)),
        ]);
    }

    public function store(Request $request, Laboratory $laboratory): JsonResponse
    {
        Gate::authorize('manageMembers', $laboratory);
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'email' => ['required', 'email', 'max:190'],
            'role' => ['required', Rule::enum(LabRole::class)],
        ]);
        $role = LabRole::from($data['role']);
        abort_unless($request->user()->roleIn($laboratory->id)->canManage($role), 403, 'Votre rôle ne permet pas de gérer ce rôle.');

        $existing = User::where('email', $data['email'])->first();
        if ($existing && $existing->roleIn($laboratory->id) !== null) {
            throw ValidationException::withMessages(['email' => 'Cet utilisateur est déjà membre.']);
        }

        $token = Str::random(48);
        $invitation = DB::transaction(function () use ($laboratory, $request, $data, $role, $token) {
            // A new invitation replaces the previous one for the same address, so only the latest link works.
            $laboratory->invitations()->pending()->where('email', $data['email'])->delete();

            return $laboratory->invitations()->create([
                'email' => $data['email'],
                'role' => $role,
                'token_hash' => Invitation::hashToken($token),
                'invited_by' => $request->user()->id,
                'expires_at' => now()->addDays(Invitation::VALID_DAYS),
            ]);
        });

        Notification::route('mail', $data['email'])
            ->notify(new InvitationNotification($invitation, $token, $request->user()->name, $laboratory->name));
        ActivityLog::record($laboratory, 'member_invited', $invitation, "Invitation envoyée à {$data['email']} comme {$role->label()}");

        return response()->json(['data' => $this->present($invitation->load('inviter:id,name'))], 201);
    }

    public function destroy(Request $request, Laboratory $laboratory, Invitation $invitation): JsonResponse
    {
        Gate::authorize('manageMembers', $laboratory);
        abort_unless($request->user()->roleIn($laboratory->id)->canManage($invitation->role), 403, 'Votre rôle ne permet pas de gérer ce rôle.');
        ActivityLog::record($laboratory, 'invitation_cancelled', $invitation, "Invitation annulée pour {$invitation->email}");
        $invitation->delete();

        return response()->json(null, 204);
    }

    /** Public: lets the invited person see what they are being offered before signing in. */
    public function show(string $token): JsonResponse
    {
        $invitation = $this->find($token);

        return response()->json(['data' => [
            'laboratory' => $invitation->laboratory->name,
            'role' => $invitation->role->value,
            'email' => $invitation->email,
            'invited_by' => $invitation->inviter?->name,
            'expires_at' => $invitation->expires_at,
        ]]);
    }

    public function accept(Request $request, string $token): JsonResponse
    {
        $invitation = $this->find($token);
        $user = $request->user();
        if (strtolower($user->email) !== strtolower($invitation->email)) {
            abort(403, 'Cette invitation est destinée à une autre adresse e-mail. Connectez-vous avec le bon compte.');
        }

        DB::transaction(function () use ($invitation, $user) {
            if ($user->roleIn($invitation->laboratory_id) === null) {
                $membership = $invitation->laboratory->memberships()->create(['user_id' => $user->id, 'role' => $invitation->role]);
                ActivityLog::record($invitation->laboratory, 'member_added', $membership, "{$user->name} : ajout comme {$invitation->role->label()} (invitation)");
            }
            // The link was e-mailed to this address, so using it proves the address is theirs.
            if (! $user->hasVerifiedEmail()) {
                $user->markEmailAsVerified();
            }
            $invitation->forceFill(['accepted_at' => now()])->save();
        });

        return response()->json(['data' => ['laboratory_id' => $invitation->laboratory_id]]);
    }

    private function find(string $token): Invitation
    {
        $invitation = Invitation::pending()->with(['laboratory', 'inviter:id,name'])->where('token_hash', Invitation::hashToken($token))->first();
        if (! $invitation) {
            throw new HttpResponseException(response()->json(['message' => 'Cette invitation est invalide, expirée ou déjà utilisée.'], 404));
        }

        return $invitation;
    }

    private function present(Invitation $invitation): array
    {
        return [
            'id' => $invitation->id,
            'email' => $invitation->email,
            'role' => $invitation->role->value,
            'expires_at' => $invitation->expires_at,
            'invited_by' => $invitation->inviter?->name,
        ];
    }
}
