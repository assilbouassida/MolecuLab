<?php

namespace Tests\Feature;

use App\Enums\LabRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LaboratorySecurityTest extends TestCase
{
    use RefreshDatabase;

    private function addMolecule($laboratory, $user, string $smiles = 'CCO'): int
    {
        return $this->actingAs($user)->postJson("/api/labs/{$laboratory->id}/molecules", [
            'name' => "M {$smiles}", 'structure' => $smiles, 'format' => 'smiles',
        ])->assertCreated()->json('data.id');
    }

    public function test_outsiders_get_not_found_everywhere(): void
    {
        $this->fakeScience();
        $a = $this->laboratory('A');
        $molecule = $this->addMolecule($a, $this->member($a, LabRole::Owner));
        $outsider = $this->member($this->laboratory('B'), LabRole::Owner);

        $this->actingAs($outsider);
        foreach (['', '/dashboard', '/molecules', "/molecules/{$molecule}", '/molecules/export', '/members', '/reports', '/projects'] as $path) {
            $this->getJson("/api/labs/{$a->id}{$path}")->assertNotFound();
        }
        $this->deleteJson("/api/labs/{$a->id}/molecules/{$molecule}")->assertNotFound();
        $this->assertDatabaseHas('molecules', ['id' => $molecule]);
    }

    public function test_identifiers_from_another_laboratory_are_refused(): void
    {
        $this->fakeScience();
        $a = $this->laboratory('A');
        $b = $this->laboratory('B');
        $alice = $this->member($a, LabRole::Owner);
        $bob = $this->member($b, LabRole::Owner);
        $secret = $this->addMolecule($a, $alice, 'CCN');
        $own = $this->addMolecule($b, $bob, 'CCO');
        $project = $this->actingAs($bob)->postJson("/api/labs/{$b->id}/projects", ['name' => 'P', 'status' => 'active'])->json('data.id');

        $this->getJson("/api/labs/{$b->id}/molecules/{$secret}")->assertNotFound();
        $this->putJson("/api/labs/{$b->id}/projects/{$project}/molecules/{$secret}")->assertNotFound();
        $this->postJson("/api/labs/{$b->id}/compare", ['molecule_ids' => [$own, $secret]])->assertUnprocessable();
        $this->postJson("/api/labs/{$b->id}/reports", ['title' => 'x', 'molecule_ids' => [$secret]])->assertUnprocessable();
        $this->putJson("/api/labs/{$b->id}/projects/{$project}/molecules/{$own}")->assertNoContent();
    }

    public function test_viewers_can_read_but_not_write(): void
    {
        $this->fakeScience();
        $lab = $this->laboratory();
        $molecule = $this->addMolecule($lab, $this->member($lab, LabRole::Owner));

        $this->actingAs($this->member($lab, LabRole::Viewer));
        $this->getJson("/api/labs/{$lab->id}/molecules/{$molecule}")->assertOk()->assertJsonPath('data.permissions.update', false);
        $this->postJson("/api/labs/{$lab->id}/molecules", ['name' => 'n', 'structure' => 'C', 'format' => 'smiles'])->assertForbidden();
        $this->patchJson("/api/labs/{$lab->id}/molecules/{$molecule}", ['name' => 'n'])->assertForbidden();
        $this->deleteJson("/api/labs/{$lab->id}/molecules/{$molecule}")->assertForbidden();
        $this->postJson("/api/labs/{$lab->id}/projects", ['name' => 'P', 'status' => 'active'])->assertForbidden();
        $this->patchJson("/api/labs/{$lab->id}", ['name' => 'n'])->assertForbidden();
    }

    public function test_researchers_delete_only_their_own_records(): void
    {
        $this->fakeScience();
        $lab = $this->laboratory();
        $other = $this->addMolecule($lab, $this->member($lab, LabRole::Owner), 'CCN');
        $researcher = $this->member($lab, LabRole::Researcher);
        $own = $this->addMolecule($lab, $researcher, 'CCO');

        $this->deleteJson("/api/labs/{$lab->id}/molecules/{$other}")->assertForbidden();
        $this->deleteJson("/api/labs/{$lab->id}/molecules/{$own}")->assertNoContent();
    }

    public function test_admins_cannot_create_owners_or_remove_them(): void
    {
        $lab = $this->laboratory();
        $owner = $this->member($lab, LabRole::Owner);
        $admin = $this->member($lab, LabRole::Admin);
        $ownerMembership = $owner->memberships()->first()->id;
        $adminMembership = $admin->memberships()->first()->id;

        $this->actingAs($admin);
        $this->patchJson("/api/labs/{$lab->id}/members/{$adminMembership}", ['role' => 'owner'])->assertForbidden();
        $this->deleteJson("/api/labs/{$lab->id}/members/{$ownerMembership}")->assertForbidden();
        $this->deleteJson("/api/labs/{$lab->id}", ['confirm_name' => 'Lab'])->assertForbidden();
    }

    public function test_the_last_owner_cannot_leave(): void
    {
        $lab = $this->laboratory();
        $owner = $this->member($lab, LabRole::Owner);
        $id = $owner->memberships()->first()->id;

        $this->actingAs($owner);
        $this->deleteJson("/api/labs/{$lab->id}/members/{$id}")->assertJsonValidationErrors('role');
        $this->patchJson("/api/labs/{$lab->id}/members/{$id}", ['role' => 'viewer'])->assertJsonValidationErrors('role');
    }
}
