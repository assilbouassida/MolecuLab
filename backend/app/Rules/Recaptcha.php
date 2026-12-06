<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/** Checks a reCAPTCHA v2 token with Google. Refuses when Google cannot be reached: failing open would defeat the check. */
class Recaptcha implements ValidationRule
{
    /** Runs even when the token is missing, which is exactly the case to refuse. */
    public bool $implicit = true;

    public static function enabled(): bool
    {
        return filled(config('services.recaptcha.site_key')) && filled(config('services.recaptcha.secret'));
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || $value === '') {
            $fail('Confirmez que vous n\'êtes pas un robot.');

            return;
        }

        try {
            $response = Http::asForm()->timeout(8)->post('https://www.google.com/recaptcha/api/siteverify', [
                'secret' => config('services.recaptcha.secret'),
                'response' => $value,
                'remoteip' => request()->ip(),
            ]);
        } catch (ConnectionException) {
            $fail('La vérification anti-robot est indisponible. Réessayez dans un instant.');

            return;
        }

        if (! $response->ok() || $response->json('success') !== true) {
            $fail('La vérification anti-robot a échoué ou a expiré. Cochez la case à nouveau.');
        }
    }
}
