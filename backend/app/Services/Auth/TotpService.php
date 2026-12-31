<?php

namespace App\Services\Auth;

class TotpService
{
    public function genererSecret(): string
    {
        return $this->base32(random_bytes(20));
    }

    public function verifier(string $secret, string $code): bool
    {
        $code = preg_replace('/\s+/', '', $code) ?? '';
        if (! preg_match('/^\d{6}$/', $code)) {
            return false;
        }

        $tranche = (int) floor(time() / 30);
        for ($decalage = -1; $decalage <= 1; $decalage++) {
            if (hash_equals($this->code($secret, $tranche + $decalage), $code)) {
                return true;
            }
        }

        return false;
    }

    public function uri(string $email, string $secret): string
    {
        $label = rawurlencode('ERP Eglise:'.$email);

        return 'otpauth://totp/'.$label.'?secret='.$secret.'&issuer='.rawurlencode('ERP Eglise').'&digits=6&period=30';
    }

    private function code(string $secret, int $tranche): string
    {
        $cle = $this->base32Decode($secret);
        $binaire = pack('N*', 0, $tranche);
        $hash = hash_hmac('sha1', $binaire, $cle, true);
        $offset = ord($hash[19]) & 0x0F;
        $valeur = (
            ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF)
        ) % 1_000_000;

        return str_pad((string) $valeur, 6, '0', STR_PAD_LEFT);
    }

    private function base32(string $bytes): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $bits = '';
        foreach (str_split($bytes) as $char) {
            $bits .= str_pad(decbin(ord($char)), 8, '0', STR_PAD_LEFT);
        }

        $sortie = '';
        foreach (str_split($bits, 5) as $bloc) {
            if (strlen($bloc) < 5) {
                $bloc = str_pad($bloc, 5, '0', STR_PAD_RIGHT);
            }
            $sortie .= $alphabet[bindec($bloc)];
        }

        return $sortie;
    }

    private function base32Decode(string $secret): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $secret = strtoupper($secret);
        $bits = '';
        foreach (str_split($secret) as $char) {
            $index = strpos($alphabet, $char);
            if ($index === false) {
                continue;
            }
            $bits .= str_pad(decbin($index), 5, '0', STR_PAD_LEFT);
        }

        $sortie = '';
        foreach (str_split($bits, 8) as $bloc) {
            if (strlen($bloc) === 8) {
                $sortie .= chr(bindec($bloc));
            }
        }

        return $sortie;
    }
}
