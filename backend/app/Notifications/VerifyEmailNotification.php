<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;

/**
 * The link opens the application, which then calls the signed API route with the same parameters.
 * The signature is relative, so it holds whatever host the request comes through.
 */
class VerifyEmailNotification extends VerifyEmail
{
    protected function verificationUrl($notifiable): string
    {
        $signed = URL::temporarySignedRoute(
            'verification.verify',
            Carbon::now()->addMinutes((int) config('auth.verification.expire', 60)),
            ['id' => $notifiable->getKey(), 'hash' => sha1($notifiable->getEmailForVerification())],
            absolute: false,
        );
        $parts = parse_url($signed);
        $segments = explode('/', $parts['path']);

        return rtrim((string) config('app.frontend_url'), '/').'/verify-email/'.$segments[count($segments) - 2].'/'.$segments[count($segments) - 1].'?'.$parts['query'];
    }

    public function toMail($notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Confirmez votre adresse e-mail')
            ->greeting('Bonjour,')
            ->line('Confirmez votre adresse e-mail pour sécuriser votre compte MolecuLab.')
            ->action('Confirmer mon adresse', $this->verificationUrl($notifiable))
            ->line('Ce lien expire dans '.(int) config('auth.verification.expire', 60)." minutes. Si vous n'avez pas créé de compte, ignorez ce message.")
            ->salutation("L'équipe MolecuLab");
    }
}
