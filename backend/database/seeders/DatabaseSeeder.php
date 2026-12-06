<?php

namespace Database\Seeders;

use App\Enums\LabRole;
use App\Models\Laboratory;
use App\Models\User;
use App\Services\MoleculeRegistry;
use Illuminate\Database\Seeder;
use RuntimeException;

/**
 * Local demonstration data. Structures are real compounds processed by the running science service.
 * Measurements are limited to published values with their source (see LiteratureMeasurementsSeeder); nothing is invented.
 */
class DatabaseSeeder extends Seeder
{
    public const DEMO_EMAIL = 'demo@moleculab.test';

    public const DEMO_PASSWORD = 'MolecuLab-demo-2026';

    public function run(MoleculeRegistry $registry): void
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('Demo data may only be seeded in the local environment.');
        }
        if (User::where('email', self::DEMO_EMAIL)->exists()) {
            return;
        }

        $user = new User(['name' => 'Chercheur Démo', 'email' => self::DEMO_EMAIL, 'password' => self::DEMO_PASSWORD]);
        $user->email_verified_at = now();
        $user->save();
        auth()->setUser($user);

        $laboratory = Laboratory::create([
            'name' => 'Laboratoire de démonstration',
            'description' => 'Bibliothèque exemple de composés connus.',
        ]);
        $laboratory->memberships()->create(['user_id' => $user->id, 'role' => LabRole::Owner]);
        $project = $laboratory->projects()->create([
            'name' => 'Squelettes analgésiques',
            'description' => 'Comparaison structurale de composés analgésiques et anti-inflammatoires courants.',
            'status' => 'active',
            'created_by' => $user->id,
        ]);

        $compounds = [
            'Aspirine' => 'CC(=O)Oc1ccccc1C(=O)O',
            'Acide salicylique' => 'OC(=O)c1ccccc1O',
            'Paracétamol' => 'CC(=O)Nc1ccc(O)cc1',
            '(S)-Ibuprofène' => 'CC(C)Cc1ccc([C@H](C)C(=O)O)cc1',
            '(S)-Naproxène' => 'COc1ccc2cc([C@H](C)C(=O)O)ccc2c1',
            'Caféine' => 'Cn1c(=O)c2c(ncn2C)n(C)c1=O',
            'L-Alanine' => 'C[C@H](N)C(=O)O',
        ];
        foreach ($compounds as $name => $smiles) {
            $molecule = $registry->register($laboratory, $user->id, ['name' => $name, 'structure' => $smiles, 'format' => 'smiles']);
            if (! in_array($name, ['Caféine', 'L-Alanine'], true)) {
                $project->molecules()->attach($molecule->id);
            }
        }

        $this->call(LiteratureMeasurementsSeeder::class);
    }
}
