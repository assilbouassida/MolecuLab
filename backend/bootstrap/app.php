<?php

use App\Http\Middleware\EnsureLaboratoryMember;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Exceptions\InvalidSignatureException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->alias(['lab.member' => EnsureLaboratoryMember::class]);
        // Whitespace is significant in MDL molfiles (the first lines are often blank).
        $middleware->trimStrings(except: ['structure', 'password', 'password_confirmation']);
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Never name models, identifiers or files in a "not found" answer.
        $exceptions->render(fn (NotFoundHttpException $e, Request $request) => $request->is('api/*')
            ? response()->json(['message' => 'Introuvable.'], 404)
            : null);
        $exceptions->render(fn (InvalidSignatureException $e, Request $request) => $request->is('api/*')
            ? response()->json(['message' => 'Ce lien est invalide ou a expiré.'], 403)
            : null);
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
