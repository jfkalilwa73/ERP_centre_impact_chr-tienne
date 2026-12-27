<?php

namespace App\Exceptions;

use Symfony\Component\HttpKernel\Exception\HttpException;

class CompteInaccessibleException extends HttpException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
        int $status = 403,
        public readonly ?int $retryAfter = null,
    ) {
        parent::__construct($status, $message);
    }
}
