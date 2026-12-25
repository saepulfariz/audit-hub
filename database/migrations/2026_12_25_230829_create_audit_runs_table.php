<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('audit_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('audit_project_id')->constrained()->cascadeOnDelete();
            $table->string('status', 24); // clean | vulnerable | failed
            $table->integer('exit_code')->nullable();
            $table->unsignedInteger('findings_count')->default(0);
            $table->timestamp('scanned_at');
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('audit_runs');
    }
};
