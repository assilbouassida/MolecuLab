<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CaptchaTest extends TestCase
{
    use RefreshDatabase;

    private array $account = ['name' => 'Aya', 'email' => 'aya@example.com', 'password' => 'Motdepasse-2026', 'password_confirmation' => 'Motdepasse-2026'];

    private function enable(): void
    {
        config(['services.recaptcha.site_key' => 'site', 'services.recaptcha.secret' => 'secret']);
    }

    public function test_without_keys_the_check_is_off(): void
    {
        $this->getJson('/api/auth/captcha')->assertOk()->assertJsonPath('data.site_key', null);
        $this->postJson('/api/auth/register', $this->account)->assertCreated();
    }

    public function test_the_site_key_is_exposed_but_never_the_secret(): void
    {
        $this->enable();

        $this->getJson('/api/auth/captcha')->assertOk()->assertJsonPath('data.site_key', 'site')->assertJsonMissing(['secret']);
    }

    public function test_registration_needs_a_token_google_accepts(): void
    {
        $this->enable();
        Http::fake(['www.google.com/*' => Http::response(['success' => true])]);

        $this->postJson('/api/auth/register', $this->account)->assertUnprocessable()->assertJsonValidationErrors('captcha_token');
        $this->assertSame(0, User::count());

        $this->postJson('/api/auth/register', [...$this->account, 'captcha_token' => 'jeton'])->assertCreated();
        Http::assertSent(fn ($request) => $request['secret'] === 'secret' && $request['response'] === 'jeton');
    }

    public function test_a_rejected_or_unreachable_check_blocks_the_account(): void
    {
        $this->enable();
        Http::fake(['www.google.com/*' => Http::response(['success' => false, 'error-codes' => ['invalid-input-response']])]);
        $this->postJson('/api/auth/register', [...$this->account, 'captcha_token' => 'faux'])->assertUnprocessable()->assertJsonValidationErrors('captcha_token');

        Http::fake(['www.google.com/*' => fn () => throw new ConnectionException('hors ligne')]);
        $this->postJson('/api/auth/register', [...$this->account, 'captcha_token' => 'x'])->assertUnprocessable();
        $this->assertSame(0, User::count());
    }

    public function test_sign_in_needs_the_check_too(): void
    {
        $this->enable();
        Http::fake(['www.google.com/*' => Http::response(['success' => true])]);
        User::create(['name' => 'Aya', 'email' => 'aya@example.com', 'password' => 'Motdepasse-2026']);

        $this->postJson('/api/auth/login', ['email' => 'aya@example.com', 'password' => 'Motdepasse-2026'])
            ->assertUnprocessable()->assertJsonValidationErrors('captcha_token');
        $this->postJson('/api/auth/login', ['email' => 'aya@example.com', 'password' => 'Motdepasse-2026', 'captcha_token' => 'jeton'])->assertOk();
    }
}
