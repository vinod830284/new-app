import type { ReactTestInstance } from 'react-test-renderer';

/**
 * Accessibility audit for a rendered tree: every element that reacts to touches must expose a ROLE and
 * a NAME to screen readers (an accessibility label, or text inside it). Returns human-readable
 * problems (testID / text) so a failing test says exactly what to fix.
 */
function textOf(node: ReactTestInstance): string {
  return node
    .findAll(n => (n.type as unknown) === 'Text', { deep: true })
    .flatMap(n => n.children.filter((c): c is string => typeof c === 'string'))
    .join(' ')
    .trim();
}

export function a11yProblems(root: ReactTestInstance): string[] {
  const touchables = root.findAll(
    n =>
      (n.type as unknown) === 'View' &&
      typeof n.props.onStartShouldSetResponder === 'function' &&
      n.props.accessible !== false,
  );
  const problems: string[] = [];
  for (const node of touchables) {
    const role = node.props.accessibilityRole ?? node.props.role;
    const name = node.props.accessibilityLabel ?? node.props['aria-label'] ?? textOf(node);
    if (!role || !name) {
      const id = node.props.testID ?? (textOf(node).slice(0, 40) || '(no testID/text)');
      problems.push(
        `${id}: ${!role ? 'no role' : ''}${!role && !name ? ', ' : ''}${!name ? 'no name' : ''}`,
      );
    }
  }
  return [...new Set(problems)];
}
