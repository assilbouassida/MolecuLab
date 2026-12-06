<?php

namespace Database\Seeders;

use App\Models\ActivityLog;
use App\Models\Laboratory;
use App\Models\Molecule;
use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

/**
 * Published values for the demonstration compounds, entered as measurements with their source.
 *
 * They were not measured in the laboratory: the method says so and the date is the day of entry.
 * Values come from the Hazardous Substances Data Bank (U.S. National Library of Medicine), read through
 * PubChem, except the melting point of (S)-ibuprofen, which comes from DrugBank. Safe to run twice.
 *
 * Run alone with: php artisan db:seed --class=LiteratureMeasurementsSeeder
 */
class LiteratureMeasurementsSeeder extends Seeder
{
    private const METHOD = 'Valeur de la littérature';

    private const NOTE = 'Valeur publiée, non mesurée au laboratoire ; la date est celle de la saisie.';

    /** @return array<string, list<array{string, float, string, string, string}>> property, value, unit, conditions, reference */
    private function data(): array
    {
        $water = fn (string $cid) => 'HSDB (NLM), via PubChem CID '.$cid;
        $solubility = fn (float $mgPerLitre, string $cid) => ['Solubilité dans l\'eau', $mgPerLitre, 'mg/L', 'Eau pure, 25 °C. '.self::NOTE, $water($cid)];
        $melting = fn (float $celsius, string $cid, string $detail = '') => ['Point de fusion', $celsius, '°C', trim($detail.' '.self::NOTE), $water($cid)];

        return [
            'Aspirine' => [$melting(135, '2244', 'Chauffage rapide.'), $solubility(4600, '2244')],
            'Acide salicylique' => [$melting(159, '338'), $solubility(2240, '338')],
            'Paracétamol' => [$melting(168, '1983'), $solubility(14000, '1983')],
            '(S)-Ibuprofène' => [['Point de fusion', 51.0, '°C', 'Intervalle publié : 49–53 °C ; la valeur est le milieu. '.self::NOTE, 'DrugBank (dexibuprofène), via PubChem CID 39912']],
            '(S)-Naproxène' => [$melting(155, '156391'), $solubility(15.9, '156391')],
            'Caféine' => [$melting(236.2, '2519'), $solubility(21600, '2519')],
            'L-Alanine' => [$melting(297, '5950', 'Avec décomposition.'), $solubility(164000, '5950')],
        ];
    }

    public function run(): void
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('Demo data may only be seeded in the local environment.');
        }
        $user = User::where('email', DatabaseSeeder::DEMO_EMAIL)->first();
        $laboratory = $user ? Laboratory::where('name', 'Laboratoire de démonstration')->first() : null;
        if (! $user || ! $laboratory) {
            return;
        }
        auth()->setUser($user);

        foreach ($this->data() as $name => $rows) {
            $molecule = Molecule::where('laboratory_id', $laboratory->id)->where('name', $name)->first();
            if (! $molecule) {
                continue;
            }
            foreach ($rows as [$property, $value, $unit, $conditions, $reference]) {
                $measurement = $molecule->measurements()->firstOrCreate(
                    ['property' => $property, 'reference' => $reference],
                    ['laboratory_id' => $laboratory->id, 'created_by' => $user->id, 'value' => $value, 'unit' => $unit,
                        'method' => self::METHOD, 'conditions' => $conditions, 'measured_on' => now()->toDateString()],
                );
                if ($measurement->wasRecentlyCreated) {
                    ActivityLog::record($laboratory, 'created', $measurement, "Mesure « {$property} » saisie pour {$molecule->name}");
                }
            }
        }
    }
}
