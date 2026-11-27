import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo } from 'react-native';

import { a11yProblems } from '@/test/a11y';

import { SortSheet, type SortOption } from './SortSheet';

const options: SortOption[] = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'popular', label: 'Popularity' },
  { id: 'newest', label: 'Newest' },
  { id: 'price_asc', label: 'Price: low to high' },
  { id: 'price_desc', label: 'Price: high to low' },
  { id: 'discount', label: 'Discount' },
];

beforeAll(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});

describe('SortSheet', () => {
  it('lists every option as a radio with its name, the current one checked', async () => {
    render(
      <SortSheet
        visible
        onClose={jest.fn()}
        options={options}
        value="popular"
        onChange={jest.fn()}
      />,
    );
    await act(async () => undefined); // lets the "reduce motion" lookup settle
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    expect(screen.getByTestId('shop-sort-popular').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByTestId('shop-sort-newest').props.accessibilityState).toMatchObject({
      checked: false,
    });
    expect(screen.getByLabelText('Price: low to high')).toBeOnTheScreen();
    expect(a11yProblems(screen.root)).toEqual([]);
  });

  it('applies the choice and closes', async () => {
    const onChange = jest.fn();
    const onClose = jest.fn();
    render(
      <SortSheet visible onClose={onClose} options={options} value="newest" onChange={onChange} />,
    );
    await act(async () => undefined);
    fireEvent.press(screen.getByTestId('shop-sort-discount'));
    expect(onChange).toHaveBeenCalledWith('discount');
    expect(onClose).toHaveBeenCalled();
  });

  it('renders nothing while closed', () => {
    render(
      <SortSheet
        visible={false}
        onClose={jest.fn()}
        options={options}
        value="newest"
        onChange={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('shop-sort-sheet')).toBeNull();
  });
});
