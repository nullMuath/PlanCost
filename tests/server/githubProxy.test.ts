import { describe, expect, it } from 'vitest';
import { isAllowedPath, rewriteLink, upstreamHeaders } from '../../server/src/routes/githubProxy';

describe('GitHub proxy helpers', () => {
  it('allows read-only repo endpoints only', () => {
    expect(isAllowedPath('repos/octo/hello')).toBe(true);
    expect(isAllowedPath('repos/octo/hello/stats/code_frequency')).toBe(true);
    expect(isAllowedPath('rate_limit')).toBe(true);
    expect(isAllowedPath('user')).toBe(false);
    expect(isAllowedPath('repos/octo/../../user')).toBe(false);
    expect(isAllowedPath('/repos/octo/hello')).toBe(false);
    expect(isAllowedPath('')).toBe(false);
  });
  it('rewrites pagination links to the proxy', () => {
    expect(rewriteLink('<https://api.github.com/repos/o/r/commits?page=2>; rel="next"')).toBe('</api/github/repos/o/r/commits?page=2>; rel="next"');
    expect(rewriteLink(null)).toBeNull();
  });
  it('adds the token only to upstream headers', () => {
    expect(upstreamHeaders('secret', undefined).Authorization).toBe('Bearer secret');
    expect(upstreamHeaders(undefined, '"e"')).not.toHaveProperty('Authorization');
    expect(upstreamHeaders(undefined, '"e"')['If-None-Match']).toBe('"e"');
  });
});
