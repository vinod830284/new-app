import { blockScreenCapture } from 'freerasp-react-native';
import { NativeModules, Platform } from 'react-native';

import { acquireScreenProtection, protectedScreenCount } from './screenProtection';

const flush = () => new Promise<void>(resolve => setImmediate(() => resolve()));

describe('screen capture protection', () => {
  beforeEach(() => jest.mocked(blockScreenCapture).mockClear());

  afterAll(() => {
    Platform.OS = 'ios';
  });

  it('Android: blocks while any protected screen is mounted and unblocks after the last one', async () => {
    Platform.OS = 'android';
    const releaseA = acquireScreenProtection();
    const releaseB = acquireScreenProtection();
    await flush();
    expect(blockScreenCapture).toHaveBeenCalledTimes(1);
    expect(blockScreenCapture).toHaveBeenLastCalledWith(true);

    releaseA();
    await flush();
    expect(blockScreenCapture).toHaveBeenCalledTimes(1); // still protected by B

    releaseB();
    releaseB(); // double release is harmless
    await flush();
    expect(blockScreenCapture).toHaveBeenLastCalledWith(false);
    expect(protectedScreenCount()).toBe(0);
  });

  it('iOS: never calls freeRASP blocking; drives the native recording cover instead', async () => {
    Platform.OS = 'ios';
    const setSensitive = jest.fn();
    (NativeModules as Record<string, unknown>).BrandPrivacyCover = { setSensitive };
    const a = acquireScreenProtection();
    const b = acquireScreenProtection();
    a();
    expect(setSensitive.mock.calls).toEqual([[true]]); // still protected by b
    b();
    await flush();
    expect(setSensitive.mock.calls).toEqual([[true], [false]]);
    expect(blockScreenCapture).not.toHaveBeenCalled();
    delete (NativeModules as Record<string, unknown>).BrandPrivacyCover;
  });

  it('iOS without the native module (old build) is a safe no-op', () => {
    Platform.OS = 'ios';
    expect(() => acquireScreenProtection()()).not.toThrow();
  });
});
