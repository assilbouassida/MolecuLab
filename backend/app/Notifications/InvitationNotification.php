<?php

namespace App\Notifications;

use App\Models\Invitation;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class InvitationNotification extends Notification
{
    public function __construct(private readonly Invitation $invitation, public readonly string $token, private readonly string $inviter, private readonly string $laboratory) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = rtrim((string) config('app.frontend_url'), '/').'/invitation/'.$this->token;

        return (new MailMessage)
            ->subject("Invitation à rejoindre {$this->laboratory}")
            ->greeting('Bonjour,')
            ->line("{$this->inviter} vous invite à rejoindre le laboratoire « {$this->laboratory} » sur MolecuLab, avec le rôle de {$this->invitation->role->label()}.")
            ->action("Voir l'invitation", $url)
            ->line('Ce lien est valable '.Invitation::VALID_DAYS.' jours et ne peut être utilisé que par le titulaire de cette adresse e-mail.')
            ->salutation("L'équipe MolecuLab");
    }
}
