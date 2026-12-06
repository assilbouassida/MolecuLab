<?php

namespace Tests\Feature;

use App\Enums\LabRole;
use App\Models\Molecule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Factory;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class MoleculeTest extends TestCase
{
    use RefreshDatabase;

    private $lab;

    private string $base;

    protected function setUp(): void
    {
        parent::setUp();
        $this->lab = $this->laboratory();
        $this->base = "/api/labs/{$this->lab->id}";
        $this->actingAs($this->member($this->lab, LabRole::Owner));
    }

    private function register(array $overrides = [])
    {
        return $this->postJson("{$this->base}/molecules", [
            'name' => 'Ethanol', 'structure' => 'CCO', 'format' => 'smiles', ...$overrides,
        ]);
    }

    public function test_descriptors_come_from_the_science_service_not_the_client(): void
    {
        $this->fakeScience();

        $this->register(['molecular_weight' => 999, 'logp' => 99])
            ->assertCreated()
            ->assertJsonPath('data.descriptors.molecular_weight', 46.069)
            ->assertJsonPath('data.descriptor_source.type', 'calculated')
            ->assertJsonCount(1, 'data.revisions');
    }

    public function test_molfile_whitespace_reaches_the_service_untouched(): void
    {
        $this->fakeScience();
        $molfile = "\n  header\n\nbody\n";

        $this->register(['structure' => $molfile, 'format' => 'molfile'])->assertCreated();

        Http::assertSent(fn ($request) => $request['structure'] === $molfile);
    }

    public function test_the_same_structure_cannot_be_registered_twice(): void
    {
        $this->fakeScience();
        $this->register()->assertCreated();
        $this->register(['name' => 'Again'])->assertJsonValidationErrors('structure');
    }

    public function test_invalid_structures_are_reported_and_not_saved(): void
    {
        Http::fake(['*' => Http::response(['error' => 'Chemical sanitization failed.', 'problems' => ['AtomValenceException']], 422)]);

        $this->register()->assertUnprocessable()->assertJsonPath('errors.structure.1', 'AtomValenceException');
        $this->assertSame(0, Molecule::count());
    }

    public function test_an_unavailable_service_gives_503_and_saves_nothing(): void
    {
        Http::fake(['*' => Http::response('boom', 500)]);

        $this->register()->assertStatus(503);
        $this->assertSame(0, Molecule::count());
    }

    public function test_a_prediction_is_returned_but_never_stored(): void
    {
        $this->fakeScience();
        $id = $this->register()->json('data.id');
        $before = Molecule::find($id)->getAttributes();
        Http::swap(new Factory);
        Http::fake(['*/v1/predictions/solubility' => Http::response(['property' => 'LogS', 'value' => -1.5])]);

        $this->postJson("{$this->base}/molecules/{$id}/predictions/solubility")->assertOk()->assertJsonPath('data.value', -1.5);

        Http::assertSent(fn ($request) => $request['structure'] === $before['canonical_smiles']);
        $this->assertSame($before, Molecule::find($id)->getAttributes());
    }

    public function test_predictions_are_closed_to_other_laboratories(): void
    {
        $this->fakeScience();
        $id = $this->register()->json('data.id');
        $other = $this->laboratory();
        $this->actingAs($this->member($other, LabRole::Owner));

        $this->postJson("{$this->base}/molecules/{$id}/predictions/solubility")->assertNotFound();
        $this->postJson("/api/labs/{$other->id}/molecules/{$id}/predictions/solubility")->assertNotFound();
    }

    public function test_a_missing_model_is_explained(): void
    {
        $this->fakeScience();
        $id = $this->register()->json('data.id');
        Http::swap(new Factory);
        Http::fake(['*' => Http::response(['error' => 'Modèle non installé.'], 503)]);

        $this->postJson("{$this->base}/molecules/{$id}/predictions/solubility")
            ->assertStatus(503)->assertJsonPath('message', 'Modèle non installé.');
    }

    public function test_structure_is_locked_once_measurements_exist(): void
    {
        $this->fakeScience();
        $id = $this->register()->json('data.id');

        $this->patchJson("{$this->base}/molecules/{$id}", ['structure' => 'CCN', 'format' => 'smiles'])
            ->assertOk()->assertJsonCount(2, 'data.revisions');

        $this->postJson("{$this->base}/molecules/{$id}/measurements", [
            'property' => 'Melting point', 'value' => 12.5, 'unit' => '°C', 'method' => 'DSC', 'measured_on' => '2026-01-10',
        ])->assertCreated();

        $this->patchJson("{$this->base}/molecules/{$id}", ['structure' => 'CCCl', 'format' => 'smiles'])
            ->assertJsonValidationErrors('structure');
        $this->patchJson("{$this->base}/molecules/{$id}", ['name' => 'Renamed'])->assertOk();
    }

    public function test_reports_keep_the_data_as_it_was(): void
    {
        $this->fakeScience();
        $a = $this->register()->json('data.id');
        $b = $this->register(['name' => 'Other', 'structure' => 'CCN'])->json('data.id');
        $report = $this->postJson("{$this->base}/reports", ['title' => 'Study', 'molecule_ids' => [$b, $a]])
            ->assertCreated()->json('data.id');

        $this->deleteJson("{$this->base}/molecules/{$a}")->assertNoContent();

        $this->getJson("{$this->base}/reports/{$report}")
            ->assertOk()
            ->assertJsonPath('data.snapshot.molecules.0.name', 'Other')
            ->assertJsonPath('data.snapshot.molecules.1.name', 'Ethanol');
    }

    public function test_library_filters_and_csv_export(): void
    {
        $this->fakeScience();
        $this->register(['name' => '=HYPERLINK("x")']);

        $this->getJson("{$this->base}/molecules?search=HYPER&mw_max=50")->assertOk()->assertJsonCount(1, 'data');
        $this->getJson("{$this->base}/molecules?mw_min=100")->assertOk()->assertJsonCount(0, 'data');

        $csv = $this->get("{$this->base}/molecules/export")->assertOk()->streamedContent();
        $this->assertStringContainsString('molecular_weight (calculé)', $csv);
        $this->assertStringContainsString("'=HYPERLINK", $csv);
    }

    public function test_a_structure_can_be_analysed_without_saving(): void
    {
        $this->fakeScience();

        $this->postJson("{$this->base}/structures/analyze", ['structure' => 'CCO', 'format' => 'smiles'])
            ->assertOk()->assertJsonPath('data.canonical_smiles', 'CCO');
        $this->assertSame(0, Molecule::count());
    }

    public function test_similarity_search_ranks_library_hits(): void
    {
        $this->fakeScience();
        $first = $this->register()->json('data.id');
        $second = $this->register(['name' => 'Amine', 'structure' => 'CCN'])->json('data.id');
        Http::swap(new Factory);
        Http::fake(['*' => Http::response(['query_smiles' => 'CCN', 'scores' => [0.4, 1.0], 'parameters' => []])]);

        $this->postJson("{$this->base}/structures/search", ['structure' => 'CCN', 'format' => 'smiles'])
            ->assertOk()
            ->assertJsonPath('data.hits.0.molecule.id', $second)
            ->assertJsonPath('data.hits.1.molecule.id', $first);
    }

    public function test_the_conformer_is_generated_once(): void
    {
        $this->fakeScience();
        $id = $this->register()->json('data.id');
        Http::swap(new Factory);
        Http::fake(['*' => Http::response(['molblock_3d' => 'x'])]);

        $this->postJson("{$this->base}/molecules/{$id}/conformer")->assertOk();
        $this->postJson("{$this->base}/molecules/{$id}/conformer")->assertOk()->assertJsonPath('data.molblock_3d', 'x');
        Http::assertSentCount(1);
    }

    public function test_not_found_answers_reveal_nothing(): void
    {
        config(['app.debug' => true]);

        $this->getJson("{$this->base}/molecules/9999")->assertNotFound()->assertExactJson(['message' => 'Introuvable.']);
    }

    public function test_dashboard_counts(): void
    {
        $this->fakeScience();
        $this->register();

        $this->getJson("{$this->base}/dashboard")->assertOk()
            ->assertJsonPath('data.counts.molecules', 1)
            ->assertJsonPath('data.counts.without_measurements', 1)
            ->assertJsonPath('data.counts.without_project', 1)
            ->assertJsonPath('data.latest_molecules.0.name', 'Ethanol')
            ->assertJsonPath('data.molecular_weight_distribution.0.count', 1);
    }
}
