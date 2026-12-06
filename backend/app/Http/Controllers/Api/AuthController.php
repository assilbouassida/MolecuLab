<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Rules\Recaptcha;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'captcha_token' => Recaptcha::enabled() ? [new Recaptcha] : ['nullable'],
        ]);
        unset($data['captcha_token']);

        $user = User::create($data);
        $user->sendEmailVerificationNotification();
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return response()->json(['data' => $this->present($user)], 201);
    }

    /** Tells the sign-up and sign-in forms whether to show the anti-robot check. The site key is public by design. */
    public function captcha(): JsonResponse
    {
        return response()->json(['data' => ['site_key' => Recaptcha::enabled() ? config('services.recaptcha.site_key') : null]]);
    }

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'captcha_token' => Recaptcha::enabled() ? [new Recaptcha] : ['nullable'],
        ]);
        unset($credentials['captcha_token']);
        $credentials['email'] = strtolower($credentials['email']);

        if (! Auth::guard('web')->attempt($credentials, $request->boolean('remember'))) {
            throw ValidationException::withMessages(['email' => 'Adresse e-mail ou mot de passe incorrect.']);
        }
        $request->session()->regenerate();

        return response()->json(['data' => $this->present(Auth::guard('web')->user())]);
    }

    public function user(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->present($request->user())]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $request->merge(['email' => strtolower(trim((string) $request->input('email', $user->email)))]);
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
            // Changing the address changes how the account is recovered, so the password is asked.
            'current_password' => [Rule::requiredIf($request->input('email') !== $user->email), 'nullable', 'current_password:web'],
        ]);

        $emailChanged = $data['email'] !== $user->email;
        $user->fill(array_filter(['name' => $data['name'] ?? null, 'email' => $data['email']], fn ($v) => $v !== null));
        if ($emailChanged) {
            $user->email_verified_at = null;
        }
        $user->save();
        if ($emailChanged) {
            $user->sendEmailVerificationNotification();
        }

        return response()->json(['data' => $this->present($user)]);
    }

    public function updatePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password:web'],
            'password' => ['required', 'confirmed', 'different:current_password', Password::defaults()],
        ]);

        $request->user()->update(['password' => $data['password']]);
        $request->session()->regenerate();

        return response()->json(['message' => 'Mot de passe modifié.']);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(null, 204);
    }

    private function present(User $user): array
    {
        return [...$user->only(['id', 'name', 'email']), 'email_verified' => $user->hasVerifiedEmail()];
    }
}
