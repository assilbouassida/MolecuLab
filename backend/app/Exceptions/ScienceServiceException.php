<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

class ScienceServiceException extends Exception
{
    /** @param list<string> $problems */
    public function __construct(string $message, public readonly int $status, public readonly array $problems = [])
    {
        parent::__construct($message);
    }

    public function render(): JsonResponse
    {
        $body = ['message' => $this->getMessage()];
        if ($this->status === 422) {
            $body['errors'] = ['structure' => [$this->getMessage(), ...$this->problems]];
        }

        return response()->json($body, $this->status);
    }

    /** Rejected structures are normal user input, not application faults. */
    public function report(): bool
    {
        return $this->status === 422;
    }
}
