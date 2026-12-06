<?php

namespace Tests\Feature;

use App\Enums\LabRole;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Factory;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ClusteringTest extends TestCase
{
    use RefreshDatabase;

    private function library(int $count)
    {
        $lab = $this->laboratory();
        $this->actingAs($this->member($lab, LabRole::Viewer));
        $owner = $this->member($lab, LabRole::Owner);
        $this->fakeScience();
        foreach (range(1, $count) as $i) {
            $this->actingAs($owner)->postJson("/api/labs/{$lab->id}/molecules", ['name' => "M{$i}", 'structure' => str_repeat('C', $i), 'format' => 'smiles'])->assertCreated();
        }

        return $lab;
    }

    public function test_molecules_are_grouped_and_a_viewer_may_run_it(): void
    {
        $lab = $this->library(5);
        $viewer = $this->member($lab, LabRole::Viewer);
        Http::swap(new Factory);
        Http::fake(['*/v1/clustering/kmeans' => Http::response([
            'labels' => [0, 0, 1, 1, 1], 'representatives' => ['0' => 0, '1' => 3], 'silhouette' => 0.41, 'parameters' => ['algorithm' => 'K-Means'],
        ])]);

        $response = $this->actingAs($viewer)->postJson("/api/labs/{$lab->id}/clustering", ['k' => 2])->assertOk();

        $response->assertJsonPath('data.silhouette', 0.41)->assertJsonCount(2, 'data.groups');
        $this->assertSame(3, $response->json('data.groups.0.size'));
        $this->assertSame(2, $response->json('data.groups.1.size'));
        $this->assertSame(array_sum(array_column($response->json('data.groups'), 'size')), 5);
    }

    public function test_requests_are_validated_and_closed_to_outsiders(): void
    {
        $lab = $this->library(3);
        $owner = $this->member($lab, LabRole::Owner);

        $this->actingAs($owner)->postJson("/api/labs/{$lab->id}/clustering", ['k' => 2])->assertUnprocessable();
        $this->postJson("/api/labs/{$lab->id}/clustering", ['k' => 1])->assertUnprocessable();
        $outsider = $this->member($this->laboratory('Autre'), LabRole::Owner);
        $this->actingAs($outsider)->postJson("/api/labs/{$lab->id}/clustering", ['k' => 2])->assertNotFound();
    }
}
