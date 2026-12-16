import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config';

describe('DB_SSL', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('defaults to verify', () => {
    vi.stubEnv('DB_SSL', '');
    expect(loadConfig().db.ssl).toBe('verify');
  });

  it('accepts verify and off, ignoring case', () => {
    vi.stubEnv('DB_SSL', 'Verify');
    expect(loadConfig().db.ssl).toBe('verify');
    vi.stubEnv('DB_SSL', 'REQUIRED');
    expect(loadConfig().db.ssl).toBe('required');
    vi.stubEnv('DB_SSL', 'off');
    expect(loadConfig().db.ssl).toBe('off');
  });

  it('rejects anything else', () => {
    vi.stubEnv('DB_SSL', 'true');
    expect(() => loadConfig()).toThrow('DB_SSL must be required, verify or off');
  });

  it('reads DB_SSL_SERVERNAME, treating blank as unset', () => {
    vi.stubEnv('DB_SSL_SERVERNAME', ' db.example.com ');
    expect(loadConfig().db.sslServername).toBe('db.example.com');
    vi.stubEnv('DB_SSL_SERVERNAME', '  ');
    expect(loadConfig().db.sslServername).toBeUndefined();
  });

  it('rejects an IP address in DB_SSL_SERVERNAME', () => {
    vi.stubEnv('DB_SSL_SERVERNAME', '10.0.0.5');
    expect(() => loadConfig()).toThrow('DB_SSL_SERVERNAME must be a host name');
  });

  it('reads literal \\n in DB_SSL_CA as newlines', () => {
    vi.stubEnv('DB_SSL_CA', '-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----');
    expect(loadConfig().db.sslCa).toBe('-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----');
  });
});
