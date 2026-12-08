import { describe, expect, it } from 'vitest';
import { SELF_REPO } from '../../src/config/app';
import { SELF_PROJECT_ID } from '../../src/data/sampleProjects';
import { disconnect, getTracking, setTracking } from '../../src/github/tracking';

describe('tracking store', () => {
  it('defaults to manual tracking', () => {
    expect(getTracking('some-project')).toEqual({ source: 'manual' });
  });

  it('stays manual after disconnecting, even for a project connected by default', () => {
    setTracking('p1', {
      source: 'github',
      repo: 'octocat/hello-world',
      demo: false,
      startDate: '2026-01-01T00:00:00.000Z',
      method: 'auto',
      hoursPerWeek: 20,
      excludedLanguages: [],
      finished: false,
    });
    expect(getTracking('p1').source).toBe('github');
    disconnect('p1');
    expect(getTracking('p1')).toEqual({ source: 'manual' });

    disconnect(SELF_PROJECT_ID);
    expect(getTracking(SELF_PROJECT_ID)).toEqual({ source: 'manual' });
  });

  it.runIf(SELF_REPO)('connects the self-tracking sample to this repository by default', async () => {
    // Fresh module state: nothing saved yet.
    const { vi } = await import('vitest');
    vi.resetModules();
    const fresh = await import('../../src/github/tracking');
    const cfg = fresh.getTracking(SELF_PROJECT_ID);
    expect(cfg.source).toBe('github');
    if (cfg.source === 'github') {
      expect(cfg.repo).toBe(SELF_REPO);
      expect(cfg.startDate).toBe('');
    }
  });
});
