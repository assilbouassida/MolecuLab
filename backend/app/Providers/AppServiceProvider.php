<?php

namespace App\Providers;

use App\Models\Measurement;
use App\Models\Molecule;
use App\Models\Project;
use App\Models\Report;
use App\Policies\LabRecordPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Model::preventLazyLoading(! $this->app->isProduction());

        foreach ([Molecule::class, Project::class, Report::class, Measurement::class] as $model) {
            Gate::policy($model, LabRecordPolicy::class);
        }

        Password::defaults(fn () => Password::min(10)->letters()->numbers());

        RateLimiter::for('auth', fn (Request $request) => [
            Limit::perMinute(10)->by($request->ip()),
            Limit::perMinute(5)->by(strtolower((string) $request->input('email')).'|'.$request->ip()),
        ]);
        RateLimiter::for('invitation', fn (Request $request) => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('mail', fn (Request $request) => Limit::perMinute(6)->by($request->user()?->id ?: $request->ip()));
        RateLimiter::for('science', fn (Request $request) => Limit::perMinute(60)->by($request->user()?->id ?: $request->ip()));
        // The editor validates while the user draws, so this allowance is larger and counted separately.
        RateLimiter::for('analyze', fn (Request $request) => Limit::perMinute(150)->by($request->user()?->id ?: $request->ip()));
    }
}
