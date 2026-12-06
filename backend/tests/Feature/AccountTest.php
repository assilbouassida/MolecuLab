<?php

namespace Tests\Feature;

use App\Enums\LabRole;
use App\Models\Invitation;
use App\Models\User;
use App\Notifications\InvitationNotification;
use App\Notifications\ResetPasswordNotification;
use App\Notifications\VerifyEmailNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class AccountTest extends TestCase
{
    use RefreshDatabase;

    private function unverified(): User
    {
        return User::factory()->unverified()->create(['email' => 'ada@example.test']);
    }

    private function verificationLink(User $user, ?string $hash = null): string
    {
        return URL::temporarySignedRoute('verification.verify', now()->addHour(), ['id' => $user->id, 'hash' => $hash ?? sha1($user->email)], absolute: false);
    }

    public function test_registering_sends_a_confirmation_e_mail_and_reports_the_state(): void
    {
        Notification::fake();

        $this->postJson('/api/auth/register', [
            'name' => 'Ada', 'email' => 'ada@example.test', 'password' => 'long-passphrase-1', 'password_confirmation' => 'long-passphrase-1',
        ])->assertCreated()->assertJsonPath('data.email_verified', false);

        Notification::assertSentTo(User::first(), VerifyEmailNotification::class);
    }

    public function test_the_confirmation_link_verifies_only_its_owner(): void
    {
        $ada = $this->unverified();
        $other = User::factory()->unverified()->create();

        $this->actingAs($other)->postJson($this->verificationLink($ada))->assertForbidden();
        $this->actingAs($ada)->postJson($this->verificationLink($ada, 'wrong'))->assertForbidden();
        $this->assertFalse($ada->fresh()->hasVerifiedEmail());

        $this->actingAs($ada)->postJson($this->verificationLink($ada))->assertOk();
        $this->assertTrue($ada->fresh()->hasVerifiedEmail());
    }

    public function test_a_tampered_or_expired_link_is_refused_in_french(): void
    {
        $ada = $this->unverified();

        $this->actingAs($ada)->postJson($this->verificationLink($ada).'0')->assertForbidden()->assertJsonPath('message', 'Ce lien est invalide ou a expiré.');
        $expired = URL::temporarySignedRoute('verification.verify', now()->subMinute(), ['id' => $ada->id, 'hash' => sha1($ada->email)], absolute: false);
        $this->actingAs($ada)->postJson($expired)->assertForbidden();
    }

    public function test_the_forgotten_password_answer_does_not_reveal_accounts(): void
    {
        Notification::fake();
        $ada = $this->unverified();

        $known = $this->postJson('/api/auth/forgot-password', ['email' => 'ADA@example.test'])->assertOk()->json('message');
        $unknown = $this->postJson('/api/auth/forgot-password', ['email' => 'nobody@example.test'])->assertOk()->json('message');

        $this->assertSame($known, $unknown);
        Notification::assertSentTo($ada, ResetPasswordNotification::class);
        Notification::assertCount(1);
    }

    public function test_a_password_can_be_reset_once_with_a_valid_link(): void
    {
        $ada = $this->unverified();
        $token = Password::createToken($ada);
        $payload = ['token' => $token, 'email' => 'ada@example.test', 'password' => 'brand-new-pass-9', 'password_confirmation' => 'brand-new-pass-9'];

        $this->postJson('/api/auth/reset-password', [...$payload, 'token' => 'bad'])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/auth/reset-password', $payload)->assertOk();
        $this->assertTrue($ada->fresh()->hasVerifiedEmail());
        $this->postJson('/api/auth/reset-password', $payload)->assertUnprocessable();

        $this->postJson('/api/auth/login', ['email' => 'ada@example.test', 'password' => 'brand-new-pass-9'])->assertOk();
    }

    public function test_the_name_can_change_freely_but_the_address_needs_the_password(): void
    {
        Notification::fake();
        $ada = User::factory()->create(['email' => 'ada@example.test']);
        $this->actingAs($ada);

        $this->patchJson('/api/auth/profile', ['name' => 'Ada L.'])->assertOk()->assertJsonPath('data.name', 'Ada L.');
        $this->patchJson('/api/auth/profile', ['email' => 'new@example.test'])->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->patchJson('/api/auth/profile', ['email' => 'new@example.test', 'current_password' => 'wrong'])->assertUnprocessable();

        $this->patchJson('/api/auth/profile', ['email' => 'NEW@example.test', 'current_password' => 'password'])
            ->assertOk()->assertJsonPath('data.email', 'new@example.test')->assertJsonPath('data.email_verified', false);
        Notification::assertSentTo($ada->fresh(), VerifyEmailNotification::class);
    }

    public function test_an_address_already_used_is_refused(): void
    {
        User::factory()->create(['email' => 'taken@example.test']);

        $this->actingAs(User::factory()->create())
            ->patchJson('/api/auth/profile', ['email' => 'taken@example.test', 'current_password' => 'password'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
    }

    public function test_the_password_change_checks_the_current_one_and_the_rules(): void
    {
        $ada = User::factory()->create(['email' => 'ada@example.test']);
        $this->actingAs($ada);
        $new = ['password' => 'brand-new-pass-9', 'password_confirmation' => 'brand-new-pass-9'];

        $this->putJson('/api/auth/password', [...$new, 'current_password' => 'wrong'])->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->putJson('/api/auth/password', ['current_password' => 'password', 'password' => 'short', 'password_confirmation' => 'short'])->assertUnprocessable();
        $this->putJson('/api/auth/password', [...$new, 'current_password' => 'password'])->assertOk();

        $this->assertTrue(password_verify('brand-new-pass-9', $ada->fresh()->password));
    }

    private function invitedBy(LabRole $role, LabRole $invited = LabRole::Researcher, string $email = 'ada@example.test'): array
    {
        Notification::fake();
        $lab = $this->laboratory();
        $this->actingAs($this->member($lab, $role));
        $response = $this->postJson("/api/labs/{$lab->id}/invitations", ['email' => $email, 'role' => $invited->value]);
        $token = null;
        Notification::assertSentOnDemand(InvitationNotification::class, function (InvitationNotification $n) use (&$token) {
            $token = $n->token;

            return true;
        });

        return [$lab, $response, $token];
    }

    public function test_an_admin_can_invite_by_e_mail_and_only_a_hash_is_stored(): void
    {
        [$lab, $response, $token] = $this->invitedBy(LabRole::Admin);

        $response->assertCreated()->assertJsonPath('data.email', 'ada@example.test')->assertJsonMissingPath('data.token_hash');
        $this->assertDatabaseMissing('invitations', ['token_hash' => $token]);
        $this->assertDatabaseHas('invitations', ['laboratory_id' => $lab->id, 'token_hash' => Invitation::hashToken($token)]);
        $this->getJson("/api/labs/{$lab->id}/invitations")->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_invitation_rights_follow_the_member_rules(): void
    {
        $lab = $this->laboratory();
        $payload = ['email' => 'ada@example.test', 'role' => 'researcher'];

        $this->actingAs($this->member($lab, LabRole::Researcher))->postJson("/api/labs/{$lab->id}/invitations", $payload)->assertForbidden();
        $this->actingAs($this->member($lab, LabRole::Admin))->postJson("/api/labs/{$lab->id}/invitations", [...$payload, 'role' => 'admin'])->assertForbidden();
        $this->actingAs(User::factory()->create())->postJson("/api/labs/{$lab->id}/invitations", $payload)->assertNotFound();
    }

    public function test_the_invited_person_sees_the_offer_and_joins_with_the_matching_account(): void
    {
        [$lab, , $token] = $this->invitedBy(LabRole::Owner);
        $this->getJson("/api/invitations/{$token}")->assertOk()->assertJsonPath('data.role', 'researcher')->assertJsonPath('data.email', 'ada@example.test');

        $ada = $this->unverified();
        $this->actingAs(User::factory()->create())->postJson("/api/invitations/{$token}/accept")->assertForbidden();
        $this->actingAs($ada)->postJson("/api/invitations/{$token}/accept")->assertOk()->assertJsonPath('data.laboratory_id', $lab->id);

        $this->assertSame(LabRole::Researcher, $ada->fresh()->roleIn($lab->id));
        $this->assertTrue($ada->fresh()->hasVerifiedEmail());
        $this->postJson("/api/invitations/{$token}/accept")->assertNotFound();
    }

    public function test_the_offer_can_be_read_without_an_account(): void
    {
        $lab = $this->laboratory('Labo Test');
        Invitation::create(['laboratory_id' => $lab->id, 'email' => 'ada@example.test', 'role' => LabRole::Viewer, 'token_hash' => Invitation::hashToken('secret-token'), 'expires_at' => now()->addDay()]);

        $this->getJson('/api/invitations/secret-token')->assertOk()->assertJsonPath('data.laboratory', 'Labo Test')->assertJsonPath('data.role', 'viewer');
        $this->postJson('/api/invitations/secret-token/accept')->assertUnauthorized();
        $this->getJson('/api/invitations/another-token')->assertNotFound();
    }

    public function test_a_new_invitation_replaces_the_previous_link(): void
    {
        [$lab, , $first] = $this->invitedBy(LabRole::Owner);
        $this->postJson("/api/labs/{$lab->id}/invitations", ['email' => 'ada@example.test', 'role' => 'viewer'])->assertCreated();

        $this->getJson("/api/invitations/{$first}")->assertNotFound()->assertJsonPath('message', 'Cette invitation est invalide, expirée ou déjà utilisée.');
        $this->assertSame(1, Invitation::count());
    }

    public function test_expired_and_cancelled_invitations_stop_working(): void
    {
        [$lab, , $token] = $this->invitedBy(LabRole::Owner);
        $invitation = Invitation::first();

        $this->travel(Invitation::VALID_DAYS + 1)->days();
        $this->getJson("/api/invitations/{$token}")->assertNotFound();
        $this->travelBack();

        $this->getJson("/api/invitations/{$token}")->assertOk();
        $this->deleteJson("/api/labs/{$lab->id}/invitations/{$invitation->id}")->assertNoContent();
        $this->getJson("/api/invitations/{$token}")->assertNotFound();
    }

    public function test_someone_already_a_member_cannot_be_invited(): void
    {
        $lab = $this->laboratory();
        $this->actingAs($this->member($lab, LabRole::Owner));
        $member = $this->member($lab, LabRole::Viewer);

        $this->postJson("/api/labs/{$lab->id}/invitations", ['email' => $member->email, 'role' => 'viewer'])->assertUnprocessable()->assertJsonValidationErrors('email');
    }
}
