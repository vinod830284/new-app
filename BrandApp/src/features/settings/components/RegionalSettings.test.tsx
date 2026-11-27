import { act, fireEvent, screen } from '@testing-library/react-native';
import React from 'react';

import { usePreferencesStore } from '@/core/preferences/preferencesStore';
import { renderWithProviders } from '@/test/renderWithProviders';

import { RegionalSettings } from './RegionalSettings';

const preview = () => screen.getByTestId('pref-preview').props.children as string;

describe('RegionalSettings', () => {
  beforeEach(() => act(() => usePreferencesStore.getState().resetToDeviceDefaults()));

  it('previews every format from the device defaults (India)', () => {
    renderWithProviders(<RegionalSettings />);
    // 16:45 UTC on 9 Mar = 22:15 in India
    expect(preview()).toMatch(/^₹1,23,456\.50 · 09\/03\/2026 · 10:15\s?pm · Size 10 · 96 cm$/i);
  });

  it('updates the preview immediately when preferences change', () => {
    renderWithProviders(<RegionalSettings />);
    fireEvent.press(screen.getByTestId('pref-date-format-YYYY-MM-DD'));
    fireEvent.press(screen.getByTestId('pref-time-format-24h'));
    fireEvent.press(screen.getByTestId('pref-size-system-US'));
    fireEvent.press(screen.getByTestId('pref-units-in'));
    fireEvent.press(screen.getByTestId('pref-timezone-Europe/London'));
    expect(preview()).toBe('₹1,23,456.50 · 2026-03-09 · 16:45 · Size 6 · 37.8 in');
  });

  it('marks the selected option for screen readers and resets to device settings', () => {
    renderWithProviders(<RegionalSettings />);
    fireEvent.press(screen.getByTestId('pref-week-start-monday'));
    expect(screen.getByTestId('pref-week-start-monday')).toBeChecked();
    fireEvent.press(screen.getByTestId('pref-reset'));
    expect(usePreferencesStore.getState().preferences.firstDayOfWeek).toBe('sunday');
  });
});
