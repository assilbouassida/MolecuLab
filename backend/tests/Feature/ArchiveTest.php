<?php

namespace Tests\Feature;

use App\Enums\LabRole;
use App\Models\Molecule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ArchiveTest extends TestCase
{
    use RefreshDatabase;

    private function molecule($lab, string $smiles = 'CCO'): int
    {
        return $this->postJson("/api/labs/{$lab->id}/molecules", ['name' => "M {$smiles}", 'structure' => $smiles, 'format' => 'smiles'])->assertCreated()->json('data.id');
    }

    public function test_deleting_archives_and_the_record_can_be_restored(): void
    {
        $this->fakeScience();
        $lab = $this->laboratory();
        $this->actingAs($this->member($lab, LabRole::Owner));
        $id = $this->molecule($lab);

        $this->deleteJson("/api/labs/{$lab->id}/molecules/{$id}")->assertNoContent();

        $this->assertSoftDeleted('molecules', ['id' => $id]);
        $this->assertSame(1, Molecule::withTrashed()->count());
        $this->getJson("/api/labs/{$lab->id}/molecules/{$id}")->assertNotFound();
        $this->getJson("/api/labs/{$lab->id}/molecules")->assertJsonCount(0, 'data');
        $this->getJson("/api/labs/{$lab->id}/archive")->assertOk()->assertJsonPath('data.0.type', 'molecules')->assertJsonPath('data.0.can_restore', true);

        $this->postJson("/api/labs/{$lab->id}/molecules", ['name' => 'Encore', 'structure' => 'CCO', 'format' => 'smiles'])
            ->assertUnprocessable()->assertJsonValidationErrors('structure');

        $this->postJson("/api/labs/{$lab->id}/archive/molecules/{$id}/restore")->assertNoContent();
        $this->getJson("/api/labs/{$lab->id}/molecules/{$id}")->assertOk();
        $this->getJson("/api/labs/{$lab->id}/archive")->assertJsonCount(0, 'data');
    }

    public function test_restoring_follows_the_same_rights_as_deleting(): void
    {
        $this->fakeScience();
        $lab = $this->laboratory();
        $owner = $this->member($lab, LabRole::Owner);
        $viewer = $this->member($lab, LabRole::Viewer);
        $this->actingAs($owner);
        $id = $this->molecule($lab);
        $this->deleteJson("/api/labs/{$lab->id}/molecules/{$id}")->assertNoContent();

        $this->actingAs($viewer)->postJson("/api/labs/{$lab->id}/archive/molecules/{$id}/restore")->assertForbidden();
        $outsider = $this->member($this->laboratory('Autre'), LabRole::Owner);
        $this->actingAs($outsider)->getJson("/api/labs/{$lab->id}/archive")->assertNotFound();
        $this->assertSoftDeleted('molecules', ['id' => $id]);
    }

    public function test_an_archived_laboratory_disappears_and_only_an_owner_restores_it(): void
    {
        $this->fakeScience();
        $lab = $this->laboratory('Labo');
        $owner = $this->member($lab, LabRole::Owner);
        $admin = $this->member($lab, LabRole::Admin);
        $this->actingAs($owner);
        $id = $this->molecule($lab);

        $this->deleteJson("/api/labs/{$lab->id}", ['confirm_name' => 'Labo'])->assertNoContent();

        $this->assertSoftDeleted('laboratories', ['id' => $lab->id]);
        $this->getJson('/api/labs')->assertJsonCount(0, 'data');
        $this->getJson("/api/labs/{$lab->id}")->assertNotFound();
        $this->getJson('/api/labs/archived')->assertJsonPath('data.0.name', 'Labo');

        $this->actingAs($admin)->postJson("/api/labs/{$lab->id}/restore")->assertNotFound();
        $this->actingAs($owner)->postJson("/api/labs/{$lab->id}/restore")->assertOk();
        $this->getJson('/api/labs')->assertJsonCount(1, 'data');
        $this->getJson("/api/labs/{$lab->id}/molecules/{$id}")->assertOk();
    }

    public function test_a_measurement_waits_for_its_molecule(): void
    {
        $this->fakeScience();
        $lab = $this->laboratory();
        $this->actingAs($this->member($lab, LabRole::Owner));
        $id = $this->molecule($lab);
        $measurement = $this->postJson("/api/labs/{$lab->id}/molecules/{$id}/measurements", [
            'property' => 'Point de fusion', 'value' => 10, 'unit' => '°C', 'method' => 'Capillaire', 'measured_on' => '2026-01-01',
        ])->assertCreated()->json('data.id');

        $this->deleteJson("/api/labs/{$lab->id}/molecules/{$id}/measurements/{$measurement}")->assertNoContent();
        $this->deleteJson("/api/labs/{$lab->id}/molecules/{$id}")->assertNoContent();

        $this->postJson("/api/labs/{$lab->id}/archive/measurements/{$measurement}/restore")->assertUnprocessable();
        $this->postJson("/api/labs/{$lab->id}/archive/molecules/{$id}/restore")->assertNoContent();
        $this->postJson("/api/labs/{$lab->id}/archive/measurements/{$measurement}/restore")->assertNoContent();
    }
}
