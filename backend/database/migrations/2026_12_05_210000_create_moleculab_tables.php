<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('laboratories', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::create('laboratory_user', function (Blueprint $table) {
            $table->id();
            $table->foreignId('laboratory_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 20);
            $table->timestamps();
            $table->unique(['laboratory_id', 'user_id']);
        });

        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('laboratory_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->string('status', 20)->default('planning');
            $table->timestamps();
        });

        Schema::create('molecules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('laboratory_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name', 150);
            $table->text('notes')->nullable();

            // Structure
            $table->string('input_format', 10);
            $table->longText('input_structure');
            $table->text('canonical_smiles');
            $table->char('structure_hash', 64);
            $table->text('inchi')->nullable();
            $table->string('inchikey', 27)->nullable()->index();
            $table->longText('molblock_2d');
            $table->longText('svg');
            $table->integer('formal_charge');
            $table->unsignedInteger('aromatic_atom_count');
            $table->json('stereochemistry');
            $table->json('warnings');

            // Descriptors calculated by RDKit
            $table->string('molecular_formula', 120);
            $table->double('molecular_weight')->index();
            $table->double('exact_molecular_weight');
            $table->double('logp');
            $table->double('tpsa');
            $table->unsignedInteger('h_bond_donors');
            $table->unsignedInteger('h_bond_acceptors');
            $table->unsignedInteger('rotatable_bonds');
            $table->unsignedInteger('heavy_atom_count');
            $table->unsignedInteger('ring_count');
            $table->double('fraction_csp3');
            $table->string('rdkit_version', 20);

            $table->json('conformer')->nullable();
            $table->timestamps();
            $table->unique(['laboratory_id', 'structure_hash']);
        });

        Schema::create('molecule_project', function (Blueprint $table) {
            $table->foreignId('molecule_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->primary(['molecule_id', 'project_id']);
        });

        Schema::create('molecule_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('molecule_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('canonical_smiles');
            $table->json('descriptors');
            $table->string('rdkit_version', 20);
            $table->timestamp('created_at');
        });

        Schema::create('measurements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('laboratory_id')->constrained()->cascadeOnDelete();
            $table->foreignId('molecule_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('property', 100);
            $table->double('value');
            $table->string('unit', 40);
            $table->string('method', 150);
            $table->string('conditions', 255)->nullable();
            $table->string('reference', 255)->nullable();
            $table->date('measured_on');
            $table->timestamps();
        });

        Schema::create('reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('laboratory_id')->constrained()->cascadeOnDelete();
            $table->foreignId('project_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 200);
            $table->text('objective')->nullable();
            $table->text('conclusions')->nullable();
            // Frozen copy of the data at the time of writing. longText keeps key order and size.
            $table->longText('snapshot');
            $table->timestamps();
        });

        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('laboratory_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action', 50);
            $table->string('subject_type', 40);
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->string('description', 255);
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        foreach ([
            'activity_logs', 'reports', 'measurements', 'molecule_revisions',
            'molecule_project', 'molecules', 'projects', 'laboratory_user', 'laboratories',
        ] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
