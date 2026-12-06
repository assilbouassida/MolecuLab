<?php

namespace Tests;

use App\Enums\LabRole;
use App\Models\Laboratory;
use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Http;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['services.science.url' => 'http://science.test', 'services.science.key' => 'test-key']);
        // Mark requests as coming from the first-party SPA.
        $this->withHeader('Origin', 'http://localhost');
        Http::preventStrayRequests();
    }

    protected function member(Laboratory $laboratory, LabRole $role): User
    {
        $user = User::factory()->create();
        $laboratory->memberships()->create(['user_id' => $user->id, 'role' => $role]);

        return $user;
    }

    protected function laboratory(string $name = 'Lab'): Laboratory
    {
        return Laboratory::create(['name' => $name]);
    }

    /**
     * Stand-in for the RDKit service. Chemistry itself is tested in science-service/tests;
     * these tests cover what Laravel does with a response.
     */
    protected function fakeScience(): void
    {
        Http::fake([
            'science.test/v1/molecules/analyze' => function ($request) {
                $structure = $request['structure'];

                return Http::response([
                    'canonical_smiles' => trim($structure),
                    'inchi' => null,
                    'inchikey' => null,
                    'molblock_2d' => 'molblock',
                    'svg' => '<svg/>',
                    'formal_charge' => 0,
                    'aromatic_atom_count' => 0,
                    'stereochemistry' => ['stereocenters' => 0],
                    'warnings' => [],
                    'descriptors' => [
                        'molecular_formula' => 'C2H6O', 'molecular_weight' => 46.069, 'exact_molecular_weight' => 46.041865,
                        'logp' => -0.0014, 'tpsa' => 20.23, 'h_bond_donors' => 1, 'h_bond_acceptors' => 1,
                        'rotatable_bonds' => 0, 'heavy_atom_count' => 3, 'ring_count' => 0, 'fraction_csp3' => 1.0,
                    ],
                    'rdkit_version' => 'test',
                ]);
            },
            'science.test/v1/similarity/matrix' => fn ($request) => Http::response([
                'matrix' => array_fill(0, count($request['smiles']), array_fill(0, count($request['smiles']), 1.0)),
                'on_bits' => array_fill(0, count($request['smiles']), 1),
                'parameters' => ['fingerprint' => 'Morgan'],
            ]),
        ]);
    }
}
