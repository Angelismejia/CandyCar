import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AlmacenCuentas } from '../src/cuentas.js';

let directory = '';
afterEach(() => {
  if (directory) rmSync(directory, { recursive: true, force: true });
  directory = '';
});

describe('account backend smoke', () => {
  it('registers, signs in, rejects a wrong password, and resumes the session', async () => {
    directory = mkdtempSync(join(tmpdir(), 'candy-login-'));
    const accounts = new AlmacenCuentas(join(directory, 'accounts.json'));
    const registered = await accounts.registrar('pilot_test', 'CandyPass123', 'Pilot Test', 'candy');
    expect(registered.ok).toBe(true);
    expect(registered.sesion?.perfil.usuario).toBe('pilot_test');
    const token = registered.sesion!.token;
    expect((await accounts.entrar('PILOT_TEST', 'CandyPass123')).ok).toBe(true);
    expect((await accounts.entrar('pilot_test', 'incorrecta')).ok).toBe(false);
    expect(accounts.reanudar(token)?.perfil.nombre).toBe('Pilot Test');
    await new Promise((resolve) => setTimeout(resolve, 1050));
    const restored = new AlmacenCuentas(join(directory, 'accounts.json'));
    expect((await restored.entrar('pilot_test', 'CandyPass123')).ok).toBe(true);
  });
});
