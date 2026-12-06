<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureLaboratoryMember
{
    public function handle(Request $request, Closure $next): Response
    {
        $laboratory = $request->route('laboratory');

        // 404 rather than 403: outsiders must not learn which laboratories exist.
        abort_if($request->user()->roleIn($laboratory->id) === null, 404, 'Introuvable.');

        return $next($request);
    }
}
