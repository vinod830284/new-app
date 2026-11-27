import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { a11yProblems } from './a11y';

describe('a11yProblems (self-test: the scanner must catch real problems)', () => {
  it('flags touchables without a role or a name, and passes good ones', () => {
    render(
      <View>
        <Pressable onPress={() => undefined} testID="no-role">
          <Text>Buy</Text>
        </Pressable>
        <Pressable onPress={() => undefined} accessibilityRole="button" testID="no-name">
          <View />
        </Pressable>
        <Pressable onPress={() => undefined} accessibilityRole="button" testID="ok-text">
          <Text>Save</Text>
        </Pressable>
        <Pressable
          onPress={() => undefined}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID="ok-label"
        />
      </View>,
    );
    expect(a11yProblems(screen.root).sort()).toEqual(['no-name: no name', 'no-role: no role']);
  });
});
