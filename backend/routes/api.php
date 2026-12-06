<?php

use App\Http\Controllers\Api\ArchiveController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\EmailVerificationController;
use App\Http\Controllers\Api\InvitationController;
use App\Http\Controllers\Api\LaboratoryController;
use App\Http\Controllers\Api\MeasurementController;
use App\Http\Controllers\Api\MemberController;
use App\Http\Controllers\Api\MoleculeController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\StructureController;
use Illuminate\Support\Facades\Route;

Route::middleware('throttle:auth')->group(function () {
    Route::get('auth/captcha', [AuthController::class, 'captcha']);
    Route::post('auth/register', [AuthController::class, 'register']);
    Route::post('auth/login', [AuthController::class, 'login']);
    Route::post('auth/forgot-password', [PasswordResetController::class, 'forgot']);
    Route::post('auth/reset-password', [PasswordResetController::class, 'reset']);
});

// Someone invited by e-mail may look at the offer before having an account.
Route::get('invitations/{token}', [InvitationController::class, 'show'])->middleware('throttle:invitation');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('auth/user', [AuthController::class, 'user']);
    Route::post('auth/logout', [AuthController::class, 'logout']);
    Route::patch('auth/profile', [AuthController::class, 'updateProfile']);
    Route::put('auth/password', [AuthController::class, 'updatePassword'])->middleware('throttle:auth');
    Route::post('auth/email/verification-notification', [EmailVerificationController::class, 'resend'])->middleware('throttle:mail');
    Route::post('auth/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verify'])
        ->middleware(['signed:relative', 'throttle:mail'])->name('verification.verify');
    Route::post('invitations/{token}/accept', [InvitationController::class, 'accept'])->middleware('throttle:invitation');

    Route::get('labs', [LaboratoryController::class, 'index']);
    Route::get('labs/archived', [LaboratoryController::class, 'archived']);
    Route::post('labs/{id}/restore', [LaboratoryController::class, 'restore'])->whereNumber('id');
    Route::post('labs', [LaboratoryController::class, 'store']);

    Route::prefix('labs/{laboratory}')->middleware('lab.member')->scopeBindings()->group(function () {
        Route::get('/', [LaboratoryController::class, 'show']);
        Route::patch('/', [LaboratoryController::class, 'update']);
        Route::delete('/', [LaboratoryController::class, 'destroy']);
        Route::get('dashboard', [LaboratoryController::class, 'dashboard']);

        Route::get('members', [MemberController::class, 'index']);
        Route::post('members', [MemberController::class, 'store']);
        Route::patch('members/{membership}', [MemberController::class, 'update']);
        Route::delete('members/{membership}', [MemberController::class, 'destroy']);

        Route::get('invitations', [InvitationController::class, 'index']);
        Route::post('invitations', [InvitationController::class, 'store'])->middleware('throttle:mail');
        Route::delete('invitations/{invitation}', [InvitationController::class, 'destroy']);

        Route::get('projects', [ProjectController::class, 'index']);
        Route::post('projects', [ProjectController::class, 'store']);
        Route::get('projects/{project}', [ProjectController::class, 'show']);
        Route::patch('projects/{project}', [ProjectController::class, 'update']);
        Route::delete('projects/{project}', [ProjectController::class, 'destroy']);
        Route::put('projects/{project}/molecules/{molecule}', [ProjectController::class, 'attach'])->withoutScopedBindings();
        Route::delete('projects/{project}/molecules/{molecule}', [ProjectController::class, 'detach'])->withoutScopedBindings();

        Route::get('molecules', [MoleculeController::class, 'index']);
        Route::get('molecules/export', [MoleculeController::class, 'export']);
        Route::get('molecules/{molecule}', [MoleculeController::class, 'show']);
        Route::patch('molecules/{molecule}', [MoleculeController::class, 'update']);
        Route::delete('molecules/{molecule}', [MoleculeController::class, 'destroy']);
        Route::post('molecules/{molecule}/measurements', [MeasurementController::class, 'store']);
        Route::delete('molecules/{molecule}/measurements/{measurement}', [MeasurementController::class, 'destroy']);

        Route::post('structures/analyze', [StructureController::class, 'analyze'])->middleware('throttle:analyze');

        // Routes that call the science service.
        Route::middleware('throttle:science')->group(function () {
            Route::post('molecules', [MoleculeController::class, 'store']);
            Route::post('molecules/{molecule}/conformer', [MoleculeController::class, 'conformer']);
            Route::post('molecules/{molecule}/predictions/solubility', [MoleculeController::class, 'solubility']);
            Route::post('structures/search', [StructureController::class, 'search']);
            Route::post('compare', [StructureController::class, 'compare']);
            Route::post('clustering', [StructureController::class, 'cluster']);
            Route::post('reports', [ReportController::class, 'store']);
        });

        Route::get('archive', [ArchiveController::class, 'index']);
        Route::post('archive/{type}/{id}/restore', [ArchiveController::class, 'restore'])->whereNumber('id');

        Route::get('reports', [ReportController::class, 'index']);
        Route::get('reports/{report}', [ReportController::class, 'show']);
        Route::delete('reports/{report}', [ReportController::class, 'destroy']);
    });
});
