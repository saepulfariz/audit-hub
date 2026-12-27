<?php

use App\Http\Controllers\AgentTokenController;
use App\Http\Controllers\AuditDashboardController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/audits', [AuditDashboardController::class, 'index'])->name('audits.index');
    Route::post('/settings/agent-tokens', [AgentTokenController::class, 'store'])->name('agent-tokens.store');
    Route::delete('/settings/agent-tokens/{tokenId}', [AgentTokenController::class, 'destroy'])->name('agent-tokens.destroy');
});

require __DIR__ . '/settings.php';
