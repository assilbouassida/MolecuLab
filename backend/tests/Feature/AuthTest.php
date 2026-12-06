<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_user_can_register_and_is_signed_in(): void
    {
        $this->postJson('/api/auth/register', [
            'name' => 'Ada', 'email' => 'Ada@Example.test',
            'password' => 'long-passphrase-1', 'password_confirmation' => 'long-passphrase-1',
        ])->assertCreated()->assertJsonPath('data.email', 'ada@example.test')->assertJsonMissingPath('data.password');

        $this->assertAuthenticated('web');
    }

    public function test_weak_passwords_are_refused(): void
    {
        $this->postJson('/api/auth/register', [
            'name' => 'Ada', 'email' => 'ada@example.test', 'password' => 'short', 'password_confirmation' => 'short',
        ])->assertJsonValidationErrors('password');
    }

    public function test_login_checks_the_password_and_is_rate_limited(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'password'])->assertOk();
        $this->postJson('/api/auth/logout')->assertNoContent();

        foreach (range(1, 4) as $_) {
            $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'wrong'])->assertUnprocessable();
        }
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'wrong'])->assertTooManyRequests();
    }

    public function test_guests_are_rejected(): void
    {
        $this->getJson('/api/labs')->assertUnauthorized();
        $this->get('/api/labs')->assertUnauthorized();
    }
}
